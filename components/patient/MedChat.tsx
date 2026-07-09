import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Icons } from '../ui/Icons';
import { now } from '../ui/primitives';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/v1';

interface MedChatProps {
    t?: any;
    languageName?: string;
}

interface Message {
    role: 'user' | 'ai';
    text: string;
    time: string;
}

const SUGGESTIONS = ['What are the symptoms of the flu?', 'Explain what hypertension is.', 'Tips for a healthy diet.'];

const AI_REPLIES: Record<string, string> = {
    'What are the symptoms of the flu?': "Common flu symptoms include fever or chills, body aches, fatigue, a dry cough, sore throat, and a runny or stuffy nose. Symptoms usually come on quickly. Most people recover within a week, but seek care if you have trouble breathing, persistent chest pain, or a fever that won't break.",
    'Explain what hypertension is.': "Hypertension, or high blood pressure, means the force of blood against your artery walls is consistently too high — generally a reading at or above 130/80 mmHg. It often has no symptoms but raises the risk of heart disease and stroke over time. It's managed through diet, exercise, stress reduction, and sometimes medication.",
    'Tips for a healthy diet.': "A balanced diet centers on vegetables, fruits, whole grains, lean proteins, and healthy fats. Try to limit added sugar, sodium, and ultra-processed foods, stay hydrated, and keep portions reasonable. Small, consistent changes tend to last longer than drastic ones.",
    _default: "Thanks for your question. I can share general health information to help you understand your symptoms and options. For anything specific to your situation, I'd recommend confirming with one of our doctors — you can book a video consultation from the Find a Doctor page.",
};

const PROMPT_ICONS: Record<string, keyof typeof Icons> = {
    'What are the symptoms of the flu?': 'thermometer',
    'Explain what hypertension is.': 'heart',
    'Tips for a healthy diet.': 'shield',
};

export const MedChat: React.FC<MedChatProps> = ({ languageName = 'English' }) => {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [typing, setTyping] = useState(false);
    const [streaming, setStreaming] = useState(false);
    const winRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        if (winRef.current) winRef.current.scrollTop = winRef.current.scrollHeight;
    }, [messages, typing]);

    useEffect(() => () => { abortRef.current?.abort(); }, []);

    // Primary: FastAPI SSE /v1/chat/stream — streams tokens into the last AI message.
    // Falls back to Gemini direct call, then to canned replies.
    const streamFromBackend = async (question: string): Promise<boolean> => {
        const token = localStorage.getItem('access_token');
        if (!token) return false;
        try {
            abortRef.current = new AbortController();
            const res = await fetch(`${API_BASE}/chat/stream`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ message: question, language: languageName }),
                signal: abortRef.current.signal,
            });
            if (!res.ok || !res.body) return false;

            // Inject empty AI message to stream into
            const aiTime = now();
            setMessages(m => [...m, { role: 'ai', text: '', time: aiTime }]);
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
                    if (raw === '[DONE]' || raw === '[HEARTBEAT]') continue;
                    try {
                        const parsed = JSON.parse(raw);
                        const chunk: string = parsed.reply ?? parsed.content ?? parsed.token ?? parsed.text ?? '';
                        if (chunk) {
                            setMessages(m => {
                                const copy = [...m];
                                copy[copy.length - 1] = { ...copy[copy.length - 1], text: copy[copy.length - 1].text + chunk };
                                return copy;
                            });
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

    const fetchFromGemini = async (question: string): Promise<string> => {
        const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
        if (!apiKey) return AI_REPLIES[question] || AI_REPLIES._default;
        try {
            const ai = new GoogleGenAI({ apiKey });
            const prompt = `You are "MedChat", a helpful and empathetic AI health assistant from Arogya Sethu. Provide clear, general health information.

User's question: "${question}"

INSTRUCTIONS:
1. Be supportive, clear, and easy to understand. Avoid heavy jargon.
2. Respond in ${languageName}.
3. Answer general health questions and explain medical terms, but DO NOT provide diagnoses, prescribe treatments, or interpret lab results. If asked for a diagnosis, gently advise seeing a doctor.
4. Keep the answer to a concise paragraph or two.`;
            const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
            return (response.text || '').trim() || AI_REPLIES[question] || AI_REPLIES._default;
        } catch {
            return AI_REPLIES[question] || AI_REPLIES._default;
        }
    };

    const send = async (text?: string) => {
        const q = (text ?? input).trim();
        if (!q || typing || streaming) return;
        setMessages(m => [...m, { role: 'user', text: q, time: now() }]);
        setInput('');
        setTyping(true);

        // Try FastAPI SSE first
        const streamed = await streamFromBackend(q);
        if (streamed) return;

        // Fallback: Gemini or canned
        const answer = await fetchFromGemini(q);
        setTyping(false);
        setMessages(m => [...m, { role: 'ai', text: answer, time: now() }]);
    };

    const stopStream = useCallback(() => {
        abortRef.current?.abort();
        setStreaming(false);
    }, []);

    const clear = () => {
        abortRef.current?.abort();
        setMessages([]);
        setInput('');
        setTyping(false);
        setStreaming(false);
    };

    const used = messages.filter((m) => m.role === 'user').map((m) => m.text);
    const remaining = SUGGESTIONS.filter((s) => !used.includes(s));
    const started = messages.length > 0;
    const busy = typing || streaming;

    return (
        <div className="content-inner fade-up" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="page-head">
                <div className="eyebrow">AI assistant</div>
                <h1 className="page-title">MedChat AI</h1>
                <p className="page-sub">Clear, general health information — on demand.</p>
            </div>

            <div className="chat">
                <div className="chat-scroll" ref={winRef}>
                    <div className="chat-col">
                        {!started && (
                            <div className="chat-intro">
                                <div className="ci-badge"><Icons.chat size={30} /></div>
                                <h2>How can I help you today?</h2>
                                <p>Ask MedChat about symptoms, conditions, or general wellness. Answers are general guidance — not a diagnosis.</p>
                                <div className="prompt-cards">
                                    {SUGGESTIONS.map((s) => {
                                        const I = Icons[PROMPT_ICONS[s]] || Icons.chat;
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
                        {messages.map((m, i) => (
                            <div key={i} className={`turn ${m.role === 'ai' ? 'ai' : 'me'}`}>
                                <div className="turn-head">
                                    <div className={`turn-av ${m.role === 'ai' ? 'ai' : 'me'}`}>{m.role === 'ai' ? <Icons.chat size={16} /> : 'JD'}</div>
                                    <span className="turn-name">{m.role === 'ai' ? 'MedChat' : 'You'}</span>
                                    <span className="turn-time">{m.time}</span>
                                </div>
                                <div className="turn-body">{m.text}</div>
                            </div>
                        ))}
                        {typing && (
                            <div className="turn ai">
                                <div className="turn-head"><div className="turn-av ai"><Icons.chat size={16} /></div><span className="turn-name">MedChat</span></div>
                                <div className="turn-body"><div className="typing"><span /><span /><span /></div></div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="chat-composer">
                    <div className="composer-inner">
                        {started && remaining.length > 0 && !typing && (
                            <div className="quick-row">{remaining.map((s) => <button key={s} className="quick-chip" onClick={() => send(s)}>{s}</button>)}</div>
                        )}
                        <div className="composer-box">
                            <input
                                placeholder="Ask a health question…"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && !busy && send()}
                                disabled={busy}
                            />
                            {streaming
                                ? <button className="composer-send" onClick={stopStream} title="Stop generation" style={{ background: 'var(--rose)', color: '#fff' }}><Icons.alert size={18} /></button>
                                : <button className="composer-send" disabled={!input.trim() || busy} onClick={() => send()}><Icons.send size={18} /></button>
                            }
                        </div>
                        <div className="composer-hint">
                            <button className="hint-clear" onClick={clear} disabled={!started}><Icons.trash size={14} /> Clear conversation</button>
                            <span className="hint-disc">{streaming ? 'Streaming from FastAPI · click ■ to stop' : 'General information · not a substitute for medical advice'}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
