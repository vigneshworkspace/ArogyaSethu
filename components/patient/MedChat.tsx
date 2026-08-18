import React, { useState, useRef, useEffect } from 'react';
import { Icons } from '../ui/Icons';
import { now } from '../ui/primitives';
import { streamChatTurn, ChatMessage } from '../../services/gatewayChat';
import { persistTriageSession, TriageResult, DISCLAIMER } from '../../services/triage';
import { TriageResultCard } from './TriageResultCard';

interface MedChatProps {
    t?: any;
    // UI-copy language only — the §12 contract has no language field; utterances
    // arrive in the user's own language.
    languageName?: string;
    onFindDoctor: (hint: string | null) => void;
}

// UI bubble. `patient`/`assistant` are the §8.1 wire roles; mapped to bubbles.
interface Bubble {
    role: 'patient' | 'assistant';
    text: string;
    time: string;
    // A streaming assistant bubble is mutated in place as tokens arrive.
    streaming?: boolean;
}

// Symptom-shaped openers — the gateway is a triage orchestrator, not a Q&A bot.
const SUGGESTIONS = [
    'I have a fever and sore throat since yesterday',
    'I have had a mild cough for two days',
    'I have a headache and feel dizzy',
];

const PROMPT_ICONS: Array<keyof typeof Icons> = ['thermometer', 'shield', 'heart'];

const newSessionId = () =>
    (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const MedChat: React.FC<MedChatProps> = ({ onFindDoctor }) => {
    const [sessionId, setSessionId] = useState<string>(newSessionId);
    const [bubbles, setBubbles] = useState<Bubble[]>([]);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [concluded, setConcluded] = useState(false);
    const [result, setResult] = useState<TriageResult | null>(null);
    const [transportError, setTransportError] = useState(false);
    const winRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);
    // Full wire history (both roles) — the gateway is stateless, so every turn
    // replays it.
    const historyRef = useRef<ChatMessage[]>([]);

    useEffect(() => {
        if (winRef.current) winRef.current.scrollTop = winRef.current.scrollHeight;
    }, [bubbles, busy, result]);

    useEffect(() => () => abortRef.current?.abort(), []);

    const persist = (r: TriageResult) => {
        persistTriageSession(r).catch(() => {
            // Retry once, then a non-blocking toast is out of scope here — the
            // card still renders (web has no outbox by design).
            persistTriageSession(r).catch(() => {
                /* swallowed — endpoint is an idempotent upsert by sessionUuid */
            });
        });
    };

    const runTurn = (history: ChatMessage[], lastPatientText: string) => {
        setBusy(true);
        setTransportError(false);
        const ctrl = new AbortController();
        abortRef.current = ctrl;

        // Streaming assistant bubble placeholder.
        let assistantText = '';
        setBubbles((b) => [...b, { role: 'assistant', text: '', time: now(), streaming: true }]);

        const finalizeAssistant = (text: string) => {
            setBubbles((b) => {
                const copy = [...b];
                for (let i = copy.length - 1; i >= 0; i--) {
                    if (copy[i].role === 'assistant' && copy[i].streaming) {
                        copy[i] = { ...copy[i], text, streaming: false };
                        break;
                    }
                }
                return copy;
            });
        };

        streamChatTurn(
            { sessionId, messages: history },
            {
                onToken: (tok) => {
                    assistantText += tok;
                    setBubbles((b) => {
                        const copy = [...b];
                        for (let i = copy.length - 1; i >= 0; i--) {
                            if (copy[i].role === 'assistant' && copy[i].streaming) {
                                copy[i] = { ...copy[i], text: assistantText };
                                break;
                            }
                        }
                        return copy;
                    });
                },
                onFollowUp: (q) => {
                    // The structured question is authoritative (avoids token drift).
                    finalizeAssistant(q);
                    historyRef.current = [
                        ...history,
                        { role: 'assistant', text: q },
                    ];
                    setBusy(false);
                },
                onResult: (r) => {
                    finalizeAssistant(r.rationale || '');
                    historyRef.current = [
                        ...history,
                        { role: 'assistant', text: r.rationale || '' },
                    ];
                    setResult(r);
                    setConcluded(true);
                    setBusy(false);
                    persist(r);
                },
                onError: () => {
                    // Drop the empty streaming bubble; surface a retry affordance.
                    setBubbles((b) => b.filter((x) => !(x.role === 'assistant' && x.streaming)));
                    setTransportError(true);
                    setBusy(false);
                },
            },
            ctrl.signal,
        );

        void lastPatientText;
    };

    const send = (text?: string) => {
        const q = (text ?? input).trim();
        if (!q || busy || concluded) return;
        const history: ChatMessage[] = [...historyRef.current, { role: 'patient', text: q }];
        historyRef.current = history;
        setBubbles((b) => [...b, { role: 'patient', text: q, time: now() }]);
        setInput('');
        runTurn(history, q);
    };

    const retry = () => {
        if (busy) return;
        runTurn(historyRef.current, historyRef.current[historyRef.current.length - 1]?.text ?? '');
    };

    const stop = () => {
        abortRef.current?.abort();
        setBusy(false);
    };

    const startNew = () => {
        abortRef.current?.abort();
        setSessionId(newSessionId());
        setBubbles([]);
        historyRef.current = [];
        setInput('');
        setBusy(false);
        setConcluded(false);
        setResult(null);
        setTransportError(false);
    };

    const started = bubbles.length > 0;

    return (
        <div className="content-inner fade-up" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="page-head">
                <div className="eyebrow">AI triage</div>
                <h1 className="page-title">MedChat AI</h1>
                <p className="page-sub">Describe your symptoms — get guidance on how urgently to seek care.</p>
            </div>

            <div className="chat">
                <div className="chat-scroll" ref={winRef}>
                    <div className="chat-col">
                        {!started && (
                            <div className="chat-intro">
                                <div className="ci-badge"><Icons.chat size={30} /></div>
                                <h2>What’s bothering you today?</h2>
                                <p>Tell MedChat about your symptoms. This is guidance, not a diagnosis.</p>
                                <div className="prompt-cards">
                                    {SUGGESTIONS.map((s, i) => {
                                        const I = Icons[PROMPT_ICONS[i]] || Icons.chat;
                                        return (
                                            <button key={s} className="prompt-card" onClick={() => send(s)}>
                                                <div className="pc-icon"><I size={17} /></div>
                                                <div className="pc-q">{s}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                        {bubbles.map((m, i) => (
                            <div key={i} className={`turn ${m.role === 'assistant' ? 'ai' : 'me'}`}>
                                <div className="turn-head">
                                    <div className={`turn-av ${m.role === 'assistant' ? 'ai' : 'me'}`}>{m.role === 'assistant' ? <Icons.chat size={16} /> : 'You'}</div>
                                    <span className="turn-name">{m.role === 'assistant' ? 'MedChat' : 'You'}</span>
                                    <span className="turn-time">{m.time}</span>
                                </div>
                                <div className="turn-body">
                                    {m.text}
                                    {m.streaming && !m.text && <div className="typing"><span /><span /><span /></div>}
                                </div>
                            </div>
                        ))}
                        {result && (
                            <TriageResultCard
                                result={result}
                                onFindDoctor={onFindDoctor}
                                onDismissEmergency={result.level === 'RED' ? startNew : undefined}
                            />
                        )}
                        {transportError && (
                            <div className="turn ai">
                                <div className="turn-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <span>Connection lost. Your message wasn’t answered.</span>
                                    <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={retry}>Retry</button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="chat-composer">
                    <div className="composer-inner">
                        {concluded ? (
                            <div className="composer-box" style={{ justifyContent: 'center' }}>
                                <button className="btn btn-primary" onClick={startNew}>
                                    <Icons.chat size={16} /> Start a new check
                                </button>
                            </div>
                        ) : (
                            <div className="composer-box">
                                <input
                                    placeholder="Describe your symptoms…"
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && send()}
                                    disabled={busy}
                                />
                                {busy ? (
                                    <button className="composer-send" onClick={stop} title="Stop" style={{ fontSize: 12, fontWeight: 700 }}>Stop</button>
                                ) : (
                                    <button className="composer-send" disabled={!input.trim()} onClick={() => send()}><Icons.send size={18} /></button>
                                )}
                            </div>
                        )}
                        <div className="composer-hint">
                            <button className="hint-clear" onClick={startNew} disabled={!started && !concluded}><Icons.trash size={14} /> Start new check</button>
                            <span className="hint-disc">{DISCLAIMER}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
