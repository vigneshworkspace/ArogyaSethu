import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { consultQueue, QueueTicket } from '../../services/queue';

// Pre-call gate: consultation payment (mock Stripe checkout, test mode) →
// consult queue (mock adapter; the real queue is an external API — see
// services/queue.ts) → hands off to the actual Agora call via onReady.
// TODO(user): swap the pay step for a real stripe.js confirmPayment once
// Stripe keys + a backend PaymentIntent endpoint exist.

const CONSULT_FEE_INR = 499;

interface CallCheckoutProps {
    doctor: { id: string; name: string };
    onReady: () => void;   // paid + reached front of queue → connect the call
    onCancel: () => void;
}

type Step = 'pay' | 'queue';

// Frosted Care: heavy glass on an ink scrim. The fee is the one oversized
// numeral on the pay step; the queue step shows no price, so it carries no
// oversized element (design.md §1 rule 2).
const HAIRLINE = '1px solid rgba(29, 26, 40, .09)';

export const CallCheckout: React.FC<CallCheckoutProps> = ({ doctor, onReady, onCancel }) => {
    const [step, setStep] = useState<Step>('pay');
    const [paying, setPaying] = useState(false);
    const [card, setCard] = useState('4242 4242 4242 4242');
    const [ticket, setTicket] = useState<QueueTicket | null>(null);

    // Mock payment: brief spinner, always succeeds in test mode.
    const pay = () => {
        setPaying(true);
        setTimeout(() => {
            setPaying(false);
            setStep('queue');
        }, 1200);
    };

    // Queue: join on entering the step, poll until we're #1, then connect.
    useEffect(() => {
        if (step !== 'queue') return;
        let cancelled = false;
        let ticketId: string | null = null;
        let timer: ReturnType<typeof setInterval> | null = null;

        void consultQueue.join(doctor.id).then((t) => {
            if (cancelled) return;
            ticketId = t.ticketId;
            setTicket(t);
            timer = setInterval(async () => {
                if (!ticketId) return;
                const s = await consultQueue.status(ticketId);
                if (cancelled) return;
                setTicket(s);
                if (s.position <= 1) {
                    if (timer) clearInterval(timer);
                    onReady();
                }
            }, 2000);
        });

        return () => {
            cancelled = true;
            if (timer) clearInterval(timer);
            if (ticketId) void consultQueue.leave(ticketId);
        };
    }, [step, doctor.id]);

    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center',
            justifyContent: 'center', padding: 16,
            background: 'rgba(29, 26, 40, 0.34)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
        }}>
            <div style={{
                width: 'min(420px, calc(100vw - 32px))',
                borderRadius: 28,
                padding: 20,
                background: 'rgba(255, 255, 255, .52)',
                border: '1px solid rgba(255, 255, 255, .8)',
                backdropFilter: 'blur(28px) saturate(190%)',
                WebkitBackdropFilter: 'blur(28px) saturate(190%)',
                boxShadow: '0 22px 44px -32px rgba(40, 30, 80, .7), inset 0 1px 0 rgba(255, 255, 255, .85)',
            }}>
                <p className="fr-label" style={{ marginBottom: 6 }}>Video consultation</p>
                <p className="fr-name">{doctor.name}</p>

                {step === 'pay' && (
                    <>
                        <div style={{ marginTop: 34 }}>
                            <p className="fr-label">Consultation fee</p>
                            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
                                <p className="fr-metric">₹{CONSULT_FEE_INR}</p>
                                <p style={{ margin: '0 0 5px', fontSize: 12.5, lineHeight: 1.4, color: 'var(--ink-2)' }}>
                                    One video<br />consultation
                                </p>
                            </div>
                        </div>

                        <hr className="fr-rule" style={{ margin: '20px 0 0' }} />

                        <div style={{ marginTop: 34 }}>
                            <label className="fr-label" htmlFor="cc-card" style={{ display: 'block' }}>Card number</label>
                            <input
                                id="cc-card"
                                className="fr-field"
                                value={card}
                                onChange={(e) => setCard(e.target.value)}
                            />
                        </div>

                        <div className="fr-safety" style={{ marginTop: 16 }}>
                            <span className="bar" />
                            <p>Test mode — this is a mock payment step, no real charge is made. A Stripe test card is pre-filled.</p>
                        </div>

                        <div className="fr-btn-row" style={{ marginTop: 18 }}>
                            <button className="fr-btn fr-btn-ink" onClick={pay} disabled={paying}>
                                {paying ? 'Processing…' : `Pay ₹${CONSULT_FEE_INR}`}
                            </button>
                            <button className="fr-btn fr-btn-ghost" onClick={onCancel}>
                                Cancel
                            </button>
                        </div>
                    </>
                )}

                {step === 'queue' && (
                    <>
                        <div style={{ marginTop: 34 }}>
                            <p className="fr-label">Consultation queue</p>
                            <p className="fr-name">
                                {ticket ? `You are #${ticket.position} in line` : 'Joining the queue…'}
                            </p>
                            <p className="fr-meta">
                                {ticket && ticket.position > 1 ? `Estimated wait ~${ticket.etaMinutes} min` : 'Connecting you to the doctor…'}
                            </p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 20, paddingTop: 16, borderTop: HAIRLINE }}>
                            <Icons.check size={14} />
                            <span style={{ fontSize: 13, color: 'var(--ink-2)', flex: 1 }}>Payment received</span>
                            <span className="fr-chip fr-chip-ok">Test mode</span>
                        </div>

                        <div className="fr-btn-row" style={{ marginTop: 18 }}>
                            <button className="fr-btn fr-btn-ghost" onClick={onCancel}>
                                Leave queue
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};
