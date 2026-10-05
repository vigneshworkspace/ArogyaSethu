import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Icons } from '../ui/Icons';
import { initials, now } from '../ui/primitives';
import { API_BASE, apiFetch, getAuthToken } from '../../services/api';
import { View } from '../../types';

// MedChat talks to Django's AI endpoint (SSE): POST /api/ai/chat/stream/.
// The server owns the Gemini key, the tool-calling loop (search doctors /
// request location / start video call) and the mock ML analyzers for X-ray
// and cough uploads (TODO(user): real models drop into backend/ai/ml_mocks.py).

interface ChatDoctor {
    id: string;
    name: string;
    speciality?: string;
    hospitalName?: string;
    city?: string;
    status?: string;
}

interface Analysis {
    kind: string;
    filename?: string;
    findings?: string[];
    impression?: string;
    confidence?: number;
    note?: string;
}

interface MedChatProps {
    t?: any;
    language?: string;      // i18n code, e.g. 'hi'
    languageName?: string;  // human name sent nowhere — display only
    onStartCall?: (doctor: { id: string; name: string }) => void;
    setActiveView?: (view: View) => void;
}

interface Message {
    role: 'user' | 'ai';
    text: string;
    time: string;
    doctors?: ChatDoctor[];
    analyses?: Analysis[];
}

const SUGGESTIONS = ['What are the symptoms of the flu?', 'Find me a doctor', 'Tips for a healthy diet.'];

const FALLBACK_REPLY =
    "I couldn't reach the assistant service just now. Please try again in a moment — for urgent symptoms, visit the nearest clinic.";

const PROMPT_ICONS: Record<string, keyof typeof Icons> = {
    'What are the symptoms of the flu?': 'thermometer',
    'Find me a doctor': 'stethoscope',
    'Tips for a healthy diet.': 'shield',
};

export const MedChat: React.FC<MedChatProps> = ({ language = 'en', onStartCall, setActiveView }) => {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [typing, setTyping] = useState(false);
    const [streaming, setStreaming] = useState(false);
    const [attachment, setAttachment] = useState<File | null>(null);
    const winRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    // Last granted geolocation — attached to every request once shared.
    const locationRef = useRef<{ lat: number; lng: number } | null>(null);

    useEffect(() => {
        if (winRef.current) winRef.current.scrollTop = winRef.current.scrollHeight;
    }, [messages, typing]);

    useEffect(() => () => { abortRef.current?.abort(); }, []);

    // Merge streamed data into the trailing AI message.
    const patchLastAi = (patch: (m: Message) => Message) => {
        setMessages(m => {
            const copy = [...m];
            copy[copy.length - 1] = patch(copy[copy.length - 1]);
            return copy;
        });
    };

    const handleActions = (actions: any[], askedText: string) => {
        for (const action of actions) {
            if (action.type === 'doctors' && Array.isArray(action.doctors)) {
                patchLastAi(msg => ({ ...msg, doctors: action.doctors }));
            } else if (action.type === 'analysis' && action.analysis) {
                patchLastAi(msg => ({ ...msg, analyses: [...(msg.analyses ?? []), action.analysis] }));
            } else if (action.type === 'startCall' && action.doctor) {
                onStartCall?.(action.doctor);
            } else if (action.type === 'requestLocation') {
                requestLocation(askedText);
            }
        }
    };

    const requestLocation = (askedText: string) => {
        if (!('geolocation' in navigator)) return;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                locationRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                // Re-ask the original question now that the location is known.
                void send(`${askedText} (location shared)`);
            },
            () => {
                setMessages(m => [...m, {
                    role: 'ai',
                    text: 'Location access was denied — no problem. Tell me your city or town and I can search there instead.',
                    time: now(),
                }]);
            },
        );
    };

    // History the model sees: plain role/text pairs, most recent last.
    const historyFor = (msgs: Message[]) =>
        msgs.slice(-12).map(({ role, text }) => ({ role, text }));

    const streamFromBackend = async (question: string, file: File | null): Promise<boolean> => {
        const token = await getAuthToken();
        if (!token) return false;
        try {
            abortRef.current = new AbortController();
            const history = JSON.stringify(historyFor(messages));
            const location = locationRef.current ? JSON.stringify(locationRef.current) : '';

            let body: BodyInit;
            const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
            if (file) {
                const form = new FormData();
                form.append('message', question);
                form.append('language', language);
                form.append('history', history);
                if (location) form.append('location', location);
                form.append(file.type.startsWith('audio') ? 'audio' : 'image', file);
                body = form;
            } else {
                headers['Content-Type'] = 'application/json';
                body = JSON.stringify({
                    message: question,
                    language,
                    history: historyFor(messages),
                    location: locationRef.current ?? undefined,
                });
            }

            const res = await fetch(`${API_BASE}/ai/chat/stream/`, {
                method: 'POST',
                headers,
                body,
                signal: abortRef.current.signal,
            });
            if (!res.ok || !res.body) return false;

            setMessages(m => [...m, { role: 'ai', text: '', time: now() }]);
            setStreaming(true);
            setTyping(false);

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const line of lines) {
                    if (!line.startsWith('data:')) continue;
                    const raw = line.slice(5).trim();
                    if (raw === '[DONE]') continue;
                    try {
                        const parsed = JSON.parse(raw);
                        if (parsed.text) {
                            patchLastAi(msg => ({ ...msg, text: msg.text + parsed.text }));
                        }
                        if (Array.isArray(parsed.actions)) {
                            handleActions(parsed.actions, question);
                        }
                    } catch {
                        // non-JSON SSE line — skip
                    }
                }
            }
            setStreaming(false);
            return true;
        } catch (e: any) {
            if (e?.name === 'AbortError') return true; // user cancelled
            setStreaming(false);
            return false;
        }
    };

    const send = async (text?: string) => {
        const q = (text ?? input).trim();
        const file = attachment;
        if ((!q && !file) || typing || streaming) return;
        const shown = q || `Uploaded ${file?.type.startsWith('audio') ? 'a cough recording' : 'an X-ray image'}`;
        setMessages(m => [...m, { role: 'user', text: shown, time: now() }]);
        setInput('');
        setAttachment(null);
        setTyping(true);

        const streamed = await streamFromBackend(q || 'Please analyze my upload.', file);
        if (streamed) return;

        // Non-streaming fallback: plain Django chat endpoint, then canned text.
        try {
            const data = await apiFetch<{ reply: string }>('/ai/chat/', {
                method: 'POST',
                body: { prompt: q || 'Please analyze my upload.', language },
            });
            setTyping(false);
            setMessages(m => [...m, { role: 'ai', text: data.reply, time: now() }]);
        } catch {
            setTyping(false);
            setMessages(m => [...m, { role: 'ai', text: FALLBACK_REPLY, time: now() }]);
        }
    };

    const stopStream = useCallback(() => {
        abortRef.current?.abort();
        setStreaming(false);
    }, []);

    const clear = () => {
        abortRef.current?.abort();
        setMessages([]);
        setInput('');
        setAttachment(null);
        setTyping(false);
        setStreaming(false);
    };

    const used = messages.filter((m) => m.role === 'user').map((m) => m.text);
    const remaining = SUGGESTIONS.filter((s) => !used.includes(s));
    const started = messages.length > 0;
    const busy = typing || streaming;

    const lastAsk = [...messages].reverse().find((m) => m.role === 'user')?.text;

    return (
        <div className="content-inner fade-up" style={{ display: 'flex', flexDirection: 'column', height: '100%', maxWidth: 1280 }}>
            {/* ── header: the orb is the only saturated object here ────── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, paddingBottom: 16, borderBottom: '1px solid var(--hairline-2)' }}>
                <span className="fr-orb" style={{ width: 34, height: 34 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="fr-name fr-name-sm">Care Assistant</p>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ink-3)' }}>
                        Not a diagnosis · reviewed by clinicians
                    </p>
                </div>
                <button
                    className="fr-btn fr-btn-ghost"
                    onClick={clear}
                    disabled={!started}
                    style={{ flexShrink: 0, height: 38, opacity: started ? 1 : 0.5 }}
                >
                    <Icons.plus size={15} /> New
                </button>
            </div>

            <div className="chat-web">
                <div className="chat-col">
                    {/* ── transcript ───────────────────────────────────── */}
                    <div
                        ref={winRef}
                        className="scr"
                        style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '24px 2px 150px' }}
                    >
                        <div style={{ maxWidth: 720, margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
                {!started && (
                    <>
                        <span className="fr-stamp">Today, {now()}</span>
                        <div style={{ display: 'flex', gap: 10, maxWidth: 640 }}>
                            <span className="fr-orb fr-orb-sm" style={{ width: 26, height: 26, marginTop: 3 }} />
                            <div className="fr-bubble-ai">
                                <p>
                                    Hi. Ask me about symptoms or wellness, upload an X-ray or cough recording for
                                    screening, or ask me to find a doctor and connect a call.
                                </p>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', paddingLeft: 36 }}>
                            {SUGGESTIONS.map((s) => {
                                const I = Icons[PROMPT_ICONS[s]] || Icons.chat;
                                return (
                                    <button key={s} className="fr-suggest" onClick={() => send(s)}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                        <I size={15} /> {s}
                                    </button>
                                );
                            })}
                        </div>
                    </>
                )}

                {messages.map((m, i) => (
                    m.role === 'user' ? (
                        <div key={i} className="fr-bubble-me">
                            <p>{m.text}</p>
                        </div>
                    ) : (
                        <div key={i} style={{ display: 'flex', gap: 10, maxWidth: 680 }}>
                            <span className="fr-orb fr-orb-sm" style={{ width: 26, height: 26, marginTop: 3 }} />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, minWidth: 0 }}>
                                {m.text && (
                                    <div className="fr-bubble-ai">
                                        <p style={{ whiteSpace: 'pre-wrap' }}>{m.text}</p>
                                    </div>
                                )}

                                {m.analyses?.map((a, j) => (
                                    <div className="fr-glass-2" key={j} style={{ borderRadius: 22 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 }}>
                                            {a.kind === 'cough' ? <Icons.lungs size={16} /> : <Icons.activity size={16} />}
                                            <span className="fr-label" style={{ margin: 0 }}>
                                                {a.kind === 'cough' ? 'Cough screening' : 'X-ray screening'}
                                            </span>
                                            {typeof a.confidence === 'number' && (
                                                <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--ink-3)' }}>
                                                    {a.confidence}% confidence
                                                </span>
                                            )}
                                        </div>
                                        {a.findings?.map((f, k) => (
                                            <p key={k} style={{ margin: '0 0 6px', fontSize: 14.5, color: 'var(--ink)', lineHeight: 1.5 }}>{f}</p>
                                        ))}
                                        {a.note && (
                                            <p style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>{a.note}</p>
                                        )}
                                    </div>
                                ))}

                                {m.doctors && m.doctors.length > 0 && (
                                    <div className="fr-glass" style={{ borderRadius: 22, background: 'rgba(255,255,255,.6)' }}>
                                        <p className="fr-label" style={{ marginBottom: 14 }}>Suggested next step</p>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                                            {m.doctors.map((d) => (
                                                <div key={d.id}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                                        <span className="fr-avatar" style={{ width: 44, height: 44, fontSize: 15 }}>
                                                            {initials(d.name)}
                                                        </span>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <p className="fr-name fr-name-sm">{d.name}</p>
                                                            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>
                                                                {[d.speciality, d.hospitalName, d.city].filter(Boolean).join(' · ')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="fr-btn-row" style={{ marginTop: 16 }}>
                                                        <button className="fr-btn fr-btn-ink" onClick={() => onStartCall?.(d)}>
                                                            <Icons.video size={15} /> Start video call
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                ))}

                {typing && (
                    <div style={{ display: 'flex', gap: 10 }}>
                        <span className="fr-orb fr-orb-sm" style={{ width: 26, height: 26, marginTop: 3 }} />
                        <div className="fr-bubble-ai">
                            <div className="typing"><span /><span /><span /></div>
                        </div>
                    </div>
                )}

                {started && remaining.length > 0 && !busy && (
                    <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', paddingLeft: 36 }}>
                        {remaining.map((s) => (
                            <button key={s} className="fr-suggest" onClick={() => send(s)}>{s}</button>
                        ))}
                    </div>
                )}

                {/* Safety note: never a red panel (§6). */}
                <div className="fr-safety" style={{ marginTop: 8, maxWidth: 680 }}>
                    <span className="bar" />
                    <p>
                        General information only — not a substitute for medical advice. For chest pain, breathlessness
                        or any symptom that is getting worse quickly, call emergency services instead of waiting.
                    </p>
                </div>
                        </div>
                    </div>

                    {/* ── composer (floating glass, anchored to the chat column) ── */}
                    <div className="fr-scrim" />
                    <div className="fr-composer">
                <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,audio/*"
                    style={{ display: 'none' }}
                    onChange={(e) => { setAttachment(e.target.files?.[0] ?? null); e.target.value = ''; }}
                />
                <button
                    title="Attach an X-ray image or cough recording"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy}
                    style={{
                        width: 30, height: 30, border: 'none', background: 'none', padding: 0,
                        color: 'var(--ink-3)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        flexShrink: 0, cursor: busy ? 'default' : 'pointer',
                    }}
                >
                    {attachment ? <Icons.clip size={20} /> : <Icons.plus size={20} />}
                </button>
                <input
                    placeholder={attachment ? attachment.name : 'Ask about your health…'}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !busy && send()}
                    disabled={busy}
                />
                {attachment && (
                    <button
                        onClick={() => setAttachment(null)}
                        title="Remove attachment"
                        style={{
                            border: 'none', background: 'none', padding: 0, color: 'var(--ink-3)',
                            display: 'flex', flexShrink: 0, cursor: 'pointer',
                        }}
                    >
                        <Icons.trash size={16} />
                    </button>
                )}
                {streaming
                    ? <button className="fr-send" onClick={stopStream} title="Stop generating"><Icons.alert size={17} /></button>
                    : (
                        <button
                            className="fr-send"
                            disabled={(!input.trim() && !attachment) || busy}
                            onClick={() => send()}
                            title="Send"
                        >
                            <Icons.send size={17} />
                        </button>
                    )
                }
                    </div>
                </div>

                {/* ── context rail (hidden under 1200px) ─────────────────── */}
                <aside className="chat-rail scr">
                    <div>
                        <p className="fr-label">In this conversation</p>
                        <div className="fr-glass-2" style={{ borderRadius: 22, padding: 18 }}>
                            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--ink)' }}>
                                {lastAsk
                                    ? <>Latest question: “{lastAsk}”</>
                                    : 'Nothing yet — ask a question and this conversation will be summarised here.'}
                            </p>
                        </div>
                    </div>
                    <div>
                        <p className="fr-label">From this chat</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                            <button
                                className="fr-suggest"
                                style={{ display: 'flex', alignItems: 'center', gap: 11, height: 46, borderRadius: 14, color: 'var(--ink)' }}
                                onClick={() => setActiveView?.(View.SymptomChecker)}
                            >
                                <Icons.activity size={16} /> Check my symptoms
                            </button>
                            <button
                                className="fr-suggest"
                                style={{ display: 'flex', alignItems: 'center', gap: 11, height: 46, borderRadius: 14, color: 'var(--ink)' }}
                                onClick={() => setActiveView?.(View.HealthRecords)}
                            >
                                <Icons.records size={16} /> Open my health records
                            </button>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
};
