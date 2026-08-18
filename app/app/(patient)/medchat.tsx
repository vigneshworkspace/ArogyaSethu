// MedChat — a typed AI health chat for GENERAL health questions (distinct from
// the structured symptom triage at (patient)/triage). It reuses the gateway
// chat client's token streaming when a gateway/key is available; in demo mode
// (or on any gateway failure) it falls back to a friendly canned assistant reply.
// A persistent "guidance, not diagnosis" disclaimer is always visible.
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@clerk/clerk-expo';
import * as Crypto from 'expo-crypto';

import Svg, { Path } from 'react-native-svg';

import { ScreenHeader } from '@/components/ScreenHeader';
import { chatStream } from '@/api/gateway';
import { ENV } from '@/config/env';
import { colors, font, sizes } from '@/theme/tokens';
import {
  AiBubble,
  AssistantBubble,
  FrostedCanvas,
  Glass,
  Orb,
  SafetyNote,
  Suggest,
  UserBubble,
} from '@/components/frosted';

interface Message {
  role: 'patient' | 'assistant';
  text: string;
}

const GREETING =
  "Hi! I'm your Arogya health assistant. Ask me a general health question — nutrition, sleep, everyday symptoms, medicines — and I'll share simple guidance.";

const SUGGESTIONS = [
  'How can I lower my blood pressure?',
  'What foods help with iron deficiency?',
  'Tips for better sleep?',
];

// Friendly, keyword-based canned answers for demo / offline use. General
// wellbeing guidance only — always defers to a clinician for anything serious.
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

export default function MedChatScreen() {
  const insets = useSafeAreaInsets();
  // DEMO_BYPASS runs with no ClerkProvider mounted, so useAuth() would throw.
  // The flag is constant for the session → stable hook order (see triage.tsx).
  const { getToken } = ENV.DEMO_BYPASS
    ? { getToken: async (_opts?: { template?: string }): Promise<string | null> => null }
    : useAuth();

  const sessionIdRef = useRef<string>(Crypto.randomUUID());
  const listRef = useRef<FlatList<Message>>(null);

  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', text: GREETING }]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const ask = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;

      const history: Message[] = [...messages, { role: 'patient', text }];
      setMessages(history);
      setInput('');
      setBusy(true);
      scrollToEnd();

      // Demo / no gateway: answer locally so the screen works fully offline.
      if (ENV.DEMO_BYPASS) {
        setMessages([...history, { role: 'assistant', text: cannedReply(text) }]);
        setBusy(false);
        scrollToEnd();
        return;
      }

      // Live path: reuse the gateway SSE client purely for its token stream and
      // build the assistant reply from the streamed text. Any failure (no token,
      // gateway down) falls back to the canned reply so there is never a dead end.
      let streamed = '';
      setStreaming('');
      try {
        const jwt = await getToken({ template: 'backend' });
        if (!jwt) throw new Error('no auth token');
        await chatStream(
          {
            sessionId: sessionIdRef.current,
            messages: history,
            features: {},
            levelFloor: null,
          },
          jwt,
          {
            onToken: (chunk) => {
              streamed += chunk;
              setStreaming(streamed);
            },
          },
        );
        const reply = streamed.trim() || cannedReply(text);
        setMessages([...history, { role: 'assistant', text: reply }]);
      } catch {
        setMessages([...history, { role: 'assistant', text: cannedReply(text) }]);
      } finally {
        setStreaming(null);
        setBusy(false);
        scrollToEnd();
      }
    },
    [busy, messages, getToken, scrollToEnd],
  );

  const sendDisabled = !input.trim() || busy;

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Care Assistant" />

      {/* Identity row — the orb is the only saturated object on screen (§3). */}
      <View style={styles.identity}>
        <Orb size={34} />
        <Text style={styles.identitySub}>Not a diagnosis · reviewed by clinicians</Text>
      </View>

      <FlatList
        ref={listRef}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={messages}
        keyExtractor={(_, i) => String(i)}
        onContentSizeChange={scrollToEnd}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) =>
          item.role === 'patient' ? (
            <UserBubble>{item.text}</UserBubble>
          ) : (
            <AssistantBubble>
              <AiBubble>{item.text}</AiBubble>
            </AssistantBubble>
          )
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {streaming !== null ? (
              <AssistantBubble>
                <AiBubble>
                  {streaming === '' ? (
                    <ActivityIndicator testID="typing-indicator" size="small" color={colors.ink} />
                  ) : (
                    streaming
                  )}
                </AiBubble>
              </AssistantBubble>
            ) : null}

            {messages.length <= 1 ? (
              <View style={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <Suggest key={s} label={s} onPress={() => ask(s)} />
                ))}
              </View>
            ) : null}

            {/* Safety note: never a red or amber panel (§6). */}
            <SafetyNote style={styles.safety}>
              Guidance only, not a diagnosis. For emergencies call {ENV.EMERGENCY_NUMBER}.
            </SafetyNote>
          </View>
        }
      />

      {/* Composer — floating glass, the brightest layer (§6). */}
      <View style={[styles.composerWrap, { paddingBottom: insets.bottom + 12 }]}>
        <Glass level="float" radius={30} style={styles.composer}>
          <View style={styles.composerInner}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Ask about your health…"
              placeholderTextColor={colors.muted}
              editable={!busy}
              multiline
              onSubmitEditing={() => ask(input)}
            />
            <Pressable
              testID="send-btn"
              style={[styles.sendBtn, sendDisabled && styles.sendBtnDisabled]}
              disabled={sendDisabled}
              onPress={() => ask(input)}
              accessibilityRole="button"
              accessibilityLabel="Send message">
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={sendDisabled ? colors.faint : '#fff'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M12 19V5M6 11l6-6 6 6" />
              </Svg>
            </Pressable>
          </View>
        </Glass>
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingBottom: 14 },
  identitySub: { fontFamily: font.body, fontSize: 12, color: colors.muted, flex: 1 },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 22, paddingTop: 6, paddingBottom: 12, gap: 16 },
  footer: { gap: 16, paddingTop: 16 },

  suggestions: { gap: 9, alignItems: 'flex-start', paddingLeft: 36 },
  safety: { marginTop: 8 },

  composerWrap: { paddingHorizontal: 20, paddingTop: 8 },
  composer: { alignSelf: 'stretch' },
  composerInner: {
    minHeight: sizes.composerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 18,
    paddingRight: 9,
    paddingVertical: 9,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 42,
    fontFamily: font.body,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 10,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.5)' },
});
