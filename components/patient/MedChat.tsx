import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Icons } from '../ui/Icons';
import { now } from '../ui/primitives';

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
    const winRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (winRef.current) winRef.current.scrollTop = winRef.current.scrollHeight;
    }, [messages, typing]);

    // Answer source: live Google GenAI. Falls back to the canned AI_REPLIES below
    // if no key is configured or the call fails.
    // NOTE: a backend AI proxy (POST /api/ai/chat) can replace this direct call later.
    const fetchAnswer = async (question: string): Promise<string> => {
        const apiKey = process.env.API_KEY as string | undefined;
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
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: prompt,
            });
            const text = (response.text || '').trim();
            return text || AI_REPLIES[question] || AI_REPLIES._default;
        } catch (e) {
            console.error(e);
            return AI_REPLIES[question] || AI_REPLIES._default;
        }
    };

    const send = async (text?: string) => {
        const q = (text ?? input).trim();
        if (!q || typing) return;
        setMessages((m) => [...m, { role: 'user', text: q, time: now() }]);
        setInput('');
        setTyping(true);
        const answer = await fetchAnswer(q);
        setTyping(false);
        setMessages((m) => [...m, { role: 'ai', text: answer, time: now() }]);
    };

    const clear = () => { setMessages([]); setInput(''); setTyping(false); };

    const used = messages.filter((m) => m.role === 'user').map((m) => m.text);
    const remaining = SUGGESTIONS.filter((s) => !used.includes(s));
    const started = messages.length > 0;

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
                                onKeyDown={(e) => e.key === 'Enter' && send()}
                            />
                            <button className="composer-send" disabled={!input.trim() || typing} onClick={() => send()}><Icons.send size={18} /></button>
                        </div>
                        <div className="composer-hint">
                            <button className="hint-clear" onClick={clear} disabled={!started}><Icons.trash size={14} /> Clear conversation</button>
                            <span className="hint-disc">General information · not a substitute for medical advice</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
