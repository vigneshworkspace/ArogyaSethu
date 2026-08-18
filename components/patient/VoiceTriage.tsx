import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../ui/Icons';
import { View } from '../../types';
import { startVoice, VoiceSession, VoiceState } from '../../services/voice';
import { TriageResult, DISCLAIMER } from '../../services/triage';
import { TriageResultCard } from './TriageResultCard';
import { useToast } from '../ui/primitives';

interface VoiceTriageProps {
    t?: any;
    setActiveView?: (view: View) => void;
    onFindDoctor: (hint: string | null) => void;
}

interface TranscriptRow {
    role: 'patient' | 'assistant';
    text: string;
}

const STATE_LABEL: Record<VoiceState, string> = {
    idle: 'Ready',
    connecting: 'Connecting…',
    listening: 'Listening — speak now',
    'assistant-speaking': 'Assistant is speaking…',
    concluded: 'Assessment complete',
    error: 'Connection error',
    'mic-denied': 'Microphone blocked',
    unsupported: 'Voice not supported',
};

export const VoiceTriage: React.FC<VoiceTriageProps> = ({ setActiveView, onFindDoctor }) => {
    const toast = useToast();
    const [state, setState] = useState<VoiceState>('idle');
    const [transcript, setTranscript] = useState<TranscriptRow[]>([]);
    const [result, setResult] = useState<TriageResult | null>(null);
    const [online, setOnline] = useState<boolean>(typeof navigator === 'undefined' ? true : navigator.onLine);
    const sessionRef = useRef<VoiceSession | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        const on = () => setOnline(true);
        const off = () => setOnline(false);
        window.addEventListener('online', on);
        window.addEventListener('offline', off);
        return () => {
            window.removeEventListener('online', on);
            window.removeEventListener('offline', off);
        };
    }, []);

    // Release the mic / peer connection on unmount.
    useEffect(() => () => sessionRef.current?.stop(), []);

    const start = async () => {
        if (!audioRef.current) return;
        setTranscript([]);
        setResult(null);
        setState('connecting');
        try {
            sessionRef.current = await startVoice(
                {
                    onState: (s) => {
                        setState(s);
                        if (s === 'error') toast('Voice didn’t connect — use chat instead.');
                    },
                    onTranscript: (role, text) =>
                        setTranscript((rows) => [...rows, { role, text }]),
                    onResult: (r) => setResult(r),
                },
                audioRef.current,
            );
        } catch {
            setState('error');
        }
    };

    const end = () => {
        sessionRef.current?.stop();
        sessionRef.current = null;
        setState('idle');
    };

    const active = state === 'connecting' || state === 'listening' || state === 'assistant-speaking';
    const failed = state === 'error' || state === 'mic-denied' || state === 'unsupported';

    const failCopy =
        state === 'mic-denied'
            ? 'Microphone access is blocked. Allow it in your browser settings, or use chat instead.'
            : state === 'unsupported'
                ? 'Voice needs a secure (https) connection and a supported browser — use chat instead.'
                : 'Voice didn’t connect. Please use chat instead.';

    return (
        <div className="content-inner fade-up" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="page-head">
                <div className="eyebrow">AI triage</div>
                <h1 className="page-title">Voice Check</h1>
                <p className="page-sub">Speak your symptoms — MedChat listens and guides you on how urgently to seek care.</p>
            </div>

            {/* Hidden audio element for the assistant's reply stream. */}
            <audio ref={audioRef} style={{ display: 'none' }} />

            <div className="card panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 24 }}>
                <div
                    style={{
                        width: 96,
                        height: 96,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: active ? 'var(--primary-soft, #e0e7ff)' : 'var(--bg-2, #f1f5f9)',
                        color: 'var(--primary, #4f46e5)',
                        transition: 'all .2s',
                    }}
                >
                    <Icons.activity size={40} />
                </div>
                <div style={{ fontWeight: 600 }}>{STATE_LABEL[state]}</div>

                {!active && !failed && (
                    <button
                        className="btn btn-primary"
                        onClick={start}
                        disabled={!online}
                        title={!online ? 'Voice needs internet — use chat instead' : undefined}
                    >
                        <Icons.activity size={17} /> Start voice check
                    </button>
                )}
                {!online && !active && (
                    <p className="empty" style={{ margin: 0 }}>Voice needs internet — use chat instead.</p>
                )}
                {active && (
                    <button className="btn btn-soft" onClick={end}>End</button>
                )}
                {failed && (
                    <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
                        <p className="empty" style={{ margin: 0 }}><Icons.alert size={16} /> {failCopy}</p>
                        <button className="btn btn-primary" onClick={() => setActiveView?.(View.MedChat)}>Use chat instead</button>
                    </div>
                )}
            </div>

            {transcript.length > 0 && (
                <div className="chat" style={{ marginTop: 16 }}>
                    <div className="chat-col">
                        {transcript.map((m, i) => (
                            <div key={i} className={`turn ${m.role === 'assistant' ? 'ai' : 'me'}`}>
                                <div className="turn-head">
                                    <div className={`turn-av ${m.role === 'assistant' ? 'ai' : 'me'}`}>{m.role === 'assistant' ? <Icons.chat size={16} /> : 'You'}</div>
                                    <span className="turn-name">{m.role === 'assistant' ? 'MedChat' : 'You'}</span>
                                </div>
                                <div className="turn-body">{m.text}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {result && (
                <TriageResultCard
                    result={result}
                    onFindDoctor={onFindDoctor}
                    onDismissEmergency={result.level === 'RED' ? end : undefined}
                />
            )}

            <p style={{ margin: '14px 0 0', fontSize: 12, opacity: 0.7, textAlign: 'center' }}>{DISCLAIMER}</p>
        </div>
    );
};
