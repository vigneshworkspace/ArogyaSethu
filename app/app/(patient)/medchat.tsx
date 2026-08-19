// MedChat — the Care Assistant, for GENERAL health questions (distinct from the
// structured symptom triage at (patient)/triage). Chat UI is entirely
// @/components/chat; this screen only owns the transport and the honesty rules.
//
// HONESTY (§17.4) — the three states are visually distinct and can never be
// confused:
//   1. a real gateway answer   → a plain assistant bubble;
//   2. a canned/stub answer    → the same bubble WITH <DemoBadge/>. That covers
//      both DEMO_BYPASS's offline reply and the gateway answering from its own
//      keyless fallback (`usedStub` on the terminal result frame);
//   3. a failure               → NO bubble at all: a visible error note with
//      Retry. The old code answered every failure from cannedReply() in an
//      unbadged bubble, so a dead backend looked exactly like a working
//      assistant.
//
// TRANSPORT NOTES. The gateway has one endpoint and its system prompt is a
// TRIAGE URGENCY prompt (gateway/triage/prompts.py), so a general-wellness
// question is reframed for it with a leading patient-voiced line — the same
// "fold context into the transcript" path triage uses for attachments. The
// screen's greeting is NOT sent: the gateway budgets follow-up questions by
// counting assistant turns, so a seeded greeting used to spend one of its three
// before the patient had typed anything.
import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@clerk/clerk-expo';
import * as Crypto from 'expo-crypto';

import { ScreenHeader } from '@/components/ScreenHeader';
import { DemoBadge } from '@/components/DemoBadge';
import { ChatBubble, ChatComposer, ChatThread, type ChatTurn } from '@/components/chat';
import { chatStream, type ChatResultPayload } from '@/api/gateway';
import { ENV } from '@/config/env';
import { FrostedCanvas, GhostButton, SafetyNote, Suggest } from '@/components/frosted';

interface Message {
  role: 'patient' | 'assistant';
  text: string;
  /** A canned or gateway-stubbed answer — rendered with <DemoBadge/>. */
  stub?: boolean;
}

const GREETING =
  "Hi! I'm your Arogya health assistant. Ask me a general health question — nutrition, sleep, everyday symptoms, medicines — and I'll share simple guidance.";

// Framing line prepended to the transcript sent to the gateway. Patient-voiced
// because an assistant turn would consume one of the gateway's three follow-ups.
const WELLNESS_FRAMING =
  'This is a general health question, not an emergency. Please answer with brief, ' +
  'practical everyday guidance rather than an urgency assessment.';

const SUGGESTIONS = [
  'How can I lower my blood pressure?',
  'What foods help with iron deficiency?',
  'Tips for better sleep?',
];

// One message covering both failure causes (unreachable gateway, no session), so
// it is never wrong about which one happened. It says plainly that there is no
// answer — the whole point of the fix.
const ERROR_TEXT =
  'The health assistant could not be reached, so there is no answer to show. Check your connection — and that you are signed in — then try again.';

// Friendly, keyword-based canned answers for DEMO mode only. General wellbeing
// guidance, always deferring to a clinician. Every reply built here is rendered
// with <DemoBadge/> — it is never presented as the assistant's real answer.
function cannedReply(question: string): string {
  const q = question.toLowerCase();
  if (/blood pressure|hypertension|\bbp\b/.test(q))
    return 'To help keep blood pressure healthy: cut back on salt and processed food, stay active most days, limit alcohol, manage stress, and take any prescribed medicine regularly. If readings stay high, please see a doctor.';
  if (/sleep|insomnia|can'?t sleep/.test(q))
    return 'For better sleep, keep a steady sleep-wake schedule, avoid screens and caffeine late in the day, keep the room cool and dark, and wind down with something calm. If poor sleep lasts for weeks, it is worth discussing with a doctor.';
  if (/iron|anemia|anaemia|deficien/.test(q))
    return 'Iron-rich foods include leafy greens, lentils, beans, eggs, and lean meat. Pairing them with vitamin C (like citrus) helps absorption, while tea/coffee with meals reduces it. A blood test can confirm iron levels.';
  if (/diet|nutrition|eat|weight|healthy food/.test(q))
    return 'A balanced plate is roughly half vegetables and fruit, a quarter whole grains, and a quarter protein, with plenty of water. Small, consistent changes beat strict diets. A dietitian can tailor this to your needs.';
  if (/fever|temperature/.test(q))
    return 'For a mild fever, rest, drink fluids, and you may use paracetamol as directed. Seek care urgently if the fever is very high, lasts more than 3 days, or comes with a stiff neck, rash, breathing trouble, or confusion.';
  if (/cough|cold|flu|sore throat/.test(q))
    return 'Most coughs and colds ease within a week or two with rest, warm fluids, and steam. See a doctor if you have a high fever, breathlessness, chest pain, or symptoms that keep getting worse.';
  if (/headache|migraine/.test(q))
    return 'Occasional headaches often respond to water, rest, reduced screen time, and a simple pain reliever. Seek prompt care for a sudden severe headache, or one with vision changes, weakness, or confusion.';
  if (/exercise|workout|active|fitness/.test(q))
    return 'Aim for about 150 minutes of moderate activity a week — brisk walking counts. Build up gradually and mix in some strength work twice a week. Check with a doctor first if you have heart or joint concerns.';
  return "Thanks for your question. In general, healthy habits — balanced meals, regular activity, good sleep, and staying hydrated — support most everyday concerns. For anything persistent, severe, or worrying, please consult a doctor. Would you like to run a symptom check?";
}

/** The user-facing sentence carried by the terminal result frame (§12). */
function frameText(payload: ChatResultPayload): string {
  if ('level' in payload) return (payload.rationale ?? '').trim();
  return (payload.followUpQuestion ?? '').trim();
}

/** True when the gateway answered from its own canned fallback, not a model. */
function frameUsedStub(payload: ChatResultPayload): boolean {
  return 'level' in payload && payload.usedStub === true;
}

export default function MedChatScreen() {
  const insets = useSafeAreaInsets();
  // DEMO_BYPASS runs with no ClerkProvider mounted, so useAuth() would throw.
  // The flag is constant for the session → stable hook order (see triage.tsx).
  const { getToken } = ENV.DEMO_BYPASS
    ? { getToken: async (_opts?: { template?: string }): Promise<string | null> => null }
    : useAuth();

  const sessionIdRef = useRef<string>(Crypto.randomUUID());

  // The greeting is deliberately NOT a member of `messages`: this array is both
  // what is rendered as the conversation and what is sent, and the greeting must
  // not be sent.
  const [messages, setMessages] = useState<Message[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  // The question whose answer failed, so Retry can resend exactly that one.
  const [failed, setFailed] = useState<string | null>(null);

  /**
   * Run one turn against a transcript that ALREADY ends with the patient's
   * question. Retry re-runs this with the same transcript rather than going
   * through `ask` — appending the question a second time would show the patient
   * their own message twice.
   */
  const runTurn = useCallback(
    async (history: Message[], text: string) => {
      setFailed(null);
      setBusy(true);
      setStreaming('');

      let streamed = '';
      try {
        const jwt = await getToken({ template: 'backend' });
        // Same rule as triage: DEMO_BYPASS may call anonymously (the gateway's
        // ALLOW_ANONYMOUS dev flag); a real build never silently drops auth.
        if (!jwt && !ENV.DEMO_BYPASS) throw new Error('not signed in');

        const payload = await chatStream(
          {
            sessionId: sessionIdRef.current,
            messages: [
              { role: 'patient', text: WELLNESS_FRAMING },
              ...history.map((m) => ({ role: m.role, text: m.text })),
            ],
            features: {},
            levelFloor: null,
          },
          jwt ?? '',
          {
            onToken: (chunk) => {
              streamed += chunk;
              setStreaming(streamed);
            },
          },
        );

        // The prose is what the patient should read; the frame is the fallback
        // source for it AND the sole authority on whether a model really answered.
        const reply = streamed.trim() || frameText(payload);
        if (!reply) throw new Error('empty answer');
        setMessages([
          ...history,
          { role: 'assistant', text: reply, stub: frameUsedStub(payload) },
        ]);
      } catch {
        if (ENV.DEMO_BYPASS) {
          // Declared demo mode: a local answer is legitimate, but it is BADGED.
          setMessages([...history, { role: 'assistant', text: cannedReply(text), stub: true }]);
        } else {
          // No bubble: a failure must look like a failure (see header comment).
          setFailed(text);
        }
      } finally {
        setStreaming(null);
        setBusy(false);
      }
    },
    [getToken],
  );

  const ask = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      const history: Message[] = [...messages, { role: 'patient', text }];
      setMessages(history);
      setInput('');
      void runTurn(history, text);
    },
    [busy, messages, runTurn],
  );

  const turns: ChatTurn[] = messages.map((m) => ({
    role: m.role,
    text: m.text,
    badge: m.stub ? <DemoBadge /> : undefined,
  }));

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Care Assistant" />

      <ChatThread
        turns={turns}
        streaming={streaming}
        header={<ChatBubble role="assistant" text={GREETING} />}
        footer={
          <>
            {messages.length === 0 ? (
              <View style={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <Suggest key={s} label={s} onPress={() => ask(s)} />
                ))}
              </View>
            ) : null}

            {failed ? (
              <View style={styles.errorBlock}>
                <SafetyNote testID="chat-error">{ERROR_TEXT}</SafetyNote>
                <GhostButton
                  testID="retry-btn"
                  label="Retry"
                  disabled={busy}
                  onPress={() => void runTurn(messages, failed)}
                />
              </View>
            ) : null}

            {/* Safety note: never a red or amber panel (§6). */}
            <SafetyNote>
              Guidance only, not a diagnosis. For emergencies call {ENV.EMERGENCY_NUMBER}.
            </SafetyNote>
          </>
        }
      />

      <ChatComposer
        value={input}
        onChangeText={setInput}
        onSend={() => ask(input)}
        placeholder="Ask about your health…"
        busy={busy}
        style={{ paddingBottom: insets.bottom + 12 }}
      />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  // Suggestion pills line up under the assistant bubble's 26px orb + 10px gap.
  suggestions: { gap: 9, alignItems: 'flex-start', paddingLeft: 36 },
  errorBlock: { gap: 11 },
});
