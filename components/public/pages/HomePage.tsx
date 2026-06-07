import React from 'react';
import { Sparkles, Stethoscope, Search, FileText, Video, ArrowRight, Activity, HeartPulse } from 'lucide-react';
import '../public.css';

interface HomePageProps {
    t: any;
    onProceedToLogin: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ t, onProceedToLogin }) => {
    const features = [
        { icon: <Sparkles size={22} />, title: t.publicWebsite.medchatTitle, description: t.publicWebsite.medchatDesc },
        { icon: <Stethoscope size={22} />, title: t.publicWebsite.symptomCheckerTitle, description: t.publicWebsite.symptomCheckerDesc },
        { icon: <Search size={22} />, title: t.publicWebsite.findDoctorTitle, description: t.publicWebsite.findDoctorDesc },
        { icon: <FileText size={22} />, title: t.publicWebsite.healthRecordsTitle, description: t.publicWebsite.healthRecordsDesc },
    ];

    return (
        <>
            {/* Hero */}
            <section className="cd-hero">
                <div className="cd-hero-inner">
                    <div className="cd-hero-copy">
                        <span className="cd-eyebrow">Rural telehealth network</span>
                        <h1 className="cd-title">{t.publicWebsite.homeHeroTitle}</h1>
                        <p className="cd-lead">{t.publicWebsite.homeHeroSubtitle}</p>
                        <div className="cd-hero-actions">
                            <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-lg">
                                {t.publicWebsite.homeHeroCta} <ArrowRight size={18} />
                            </button>
                            <span className="cd-status"><span className="dot" /> Live · 24 / 7 access</span>
                        </div>
                        <div className="cd-hero-trust">
                            <div className="cd-trust-item"><div className="k">600+</div><div className="v">Villages connected</div></div>
                            <div className="cd-trust-item"><div className="k">150+</div><div className="v">Specialist doctors</div></div>
                            <div className="cd-trust-item"><div className="k">13</div><div className="v">Indian languages</div></div>
                        </div>
                    </div>

                    {/* clinical console visual */}
                    <div className="cd-console" aria-hidden="true">
                        <div className="cd-console-bar">
                            <span className="cd-dots"><i /><i /><i /></span>
                            <span className="cd-bar-tag">Care console</span>
                        </div>
                        <div className="cd-console-body">
                            <div className="cd-console-row">
                                <span className="cd-ci"><Video size={19} /></span>
                                <div className="cd-cmeta">
                                    <div className="cd-cn">Dr. Emily Carter</div>
                                    <div className="cd-cd">VIDEO CONSULT · CONNECTING</div>
                                </div>
                                <span className="cd-status"><span className="dot" /> Online</span>
                            </div>
                            <div className="cd-console-row">
                                <span className="cd-ci"><HeartPulse size={19} /></span>
                                <div className="cd-cmeta">
                                    <div className="cd-cn">Blood Pressure</div>
                                    <div className="cd-cd">REF · 90–120 / 60–80</div>
                                </div>
                                <span className="cd-cval">118<span>/76</span></span>
                            </div>
                            <div className="cd-console-row">
                                <span className="cd-ci teal"><Activity size={19} /></span>
                                <div className="cd-cmeta">
                                    <div className="cd-cn">AI Symptom Check</div>
                                    <div className="cd-cd">3 GUIDED QUESTIONS · 40 SEC</div>
                                </div>
                                <span className="cd-cval">OK</span>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Features */}
            <section className="cd-section tight">
                <div className="cd-wrap">
                    <div className="cd-section-head center">
                        <span className="cd-eyebrow center">{t.publicWebsite.homeFeaturesTitle}</span>
                        <h2 className="cd-h2">{t.publicWebsite.homeFeaturesSubtitle}</h2>
                    </div>
                    <div className="cd-feature-grid">
                        {features.map((f, i) => (
                            <div className="cd-panel cd-feature-card" key={f.title}>
                                <div className="cd-fnum">0{i + 1}</div>
                                <div className="cd-ficon">{f.icon}</div>
                                <h3>{f.title}</h3>
                                <p>{f.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA */}
            <div className="cd-cta-band">
                <div className="cd-cta">
                    <span className="cd-eyebrow center">Start today</span>
                    <h2 className="cd-h2">Quality care, no matter how far the road.</h2>
                    <p>Sign in to reach a doctor, run an AI symptom check, or open your health records — all in your language.</p>
                    <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-lg">
                        {t.publicWebsite.homeHeroCta} <ArrowRight size={18} />
                    </button>
                </div>
            </div>
        </>
    );
};
