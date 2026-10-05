import React from 'react';
import {
    Sparkles, Stethoscope, Search, FileText, ArrowRight,
    Smartphone, Video, ChevronRight,
} from 'lucide-react';
import '../public.css';

interface HomePageProps {
    t: any;
    onProceedToLogin: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ t, onProceedToLogin }) => {
    const pw = t.publicWebsite;

    // Feature tiles. The first is the "lead" tile (wide, image-backed); the
    // rest are quieter cards. Order drives the bento rhythm in CSS.
    const features = [
        { icon: <Sparkles size={20} />, title: pw.medchatTitle, description: pw.medchatDesc, lead: true },
        { icon: <Stethoscope size={20} />, title: pw.symptomCheckerTitle, description: pw.symptomCheckerDesc },
        { icon: <Search size={20} />, title: pw.findDoctorTitle, description: pw.findDoctorDesc },
        { icon: <FileText size={20} />, title: pw.healthRecordsTitle, description: pw.healthRecordsDesc, wide: true },
    ];

    const stats = [
        { k: '600+', v: 'Villages connected' },
        { k: '150+', v: 'Specialist doctors' },
        { k: '13', v: 'Indian languages' },
        { k: '24/7', v: 'Always-on access' },
    ];

    const steps = [
        { icon: <Smartphone size={22} />, title: 'Open in your language', body: 'Sign in on any phone. The whole app speaks Hindi, English, and more.' },
        { icon: <Stethoscope size={22} />, title: 'Describe how you feel', body: 'A guided AI check asks a few plain questions and points you the right way.' },
        { icon: <Video size={22} />, title: 'Meet a doctor on video', body: 'Connect face to face with a specialist, then get records and a plan.' },
    ];

    return (
        <>
            {/* Hero — asymmetric split, real duotone visual */}
            <section className="cd-hero">
                <div className="cd-hero-inner">
                    <div className="cd-hero-copy cd-fade-up">
                        <span className="cd-eyebrow">Rural telehealth, in your language</span>
                        <h1 className="cd-title">{pw.homeHeroTitle}</h1>
                        <p className="cd-lead">{pw.homeHeroSubtitle}</p>
                        <div className="cd-hero-actions">
                            <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-lg">
                                {pw.homeHeroCta} <ArrowRight size={18} />
                            </button>
                        </div>
                    </div>

                    <figure className="cd-hero-figure cd-fade-up">
                        <div className="cd-hero-photo" role="img"
                            aria-label="A health worker connecting a patient to a specialist by video." />
                        <figcaption className="cd-hero-cap">
                            A specialist consult, reachable from any village phone.
                        </figcaption>
                    </figure>
                </div>
            </section>

            {/* Reach band — stats live here, not in the hero */}
            <section className="cd-stats">
                <div className="cd-wrap cd-stats-row">
                    {stats.map((s) => (
                        <div className="cd-stat" key={s.v}>
                            <div className="k">{s.k}</div>
                            <div className="v">{s.v}</div>
                        </div>
                    ))}
                </div>
            </section>

            {/* What you get — bento with rhythm */}
            <section className="cd-section">
                <div className="cd-wrap">
                    <div className="cd-section-head">
                        <span className="cd-eyebrow">{pw.homeFeaturesTitle}</span>
                        <h2 className="cd-h2">{pw.homeFeaturesSubtitle}</h2>
                    </div>
                    <div className="cd-bento">
                        {features.map((f) => (
                            <article
                                key={f.title}
                                className={`cd-bento-card ${f.lead ? 'lead' : ''} ${f.wide ? 'wide' : ''}`}
                            >
                                <div className="cd-bento-ic">{f.icon}</div>
                                <h3>{f.title}</h3>
                                <p>{f.description}</p>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* How it works — three steps on a connecting rail */}
            <section className="cd-section tight">
                <div className="cd-wrap">
                    <div className="cd-section-head">
                        <h2 className="cd-h2">From a symptom to a specialist, in three steps.</h2>
                    </div>
                    <ol className="cd-flow">
                        {steps.map((s) => (
                            <li className="cd-flow-step" key={s.title}>
                                <div className="cd-flow-ic">{s.icon}</div>
                                <h3>{s.title}</h3>
                                <p>{s.body}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            {/* CTA */}
            <div className="cd-cta-band">
                <div className="cd-cta">
                    <h2 className="cd-h2">Quality care, no matter how far the road.</h2>
                    <p>Reach a doctor, run an AI symptom check, or open your health records, all in your own language.</p>
                    <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-lg">
                        {pw.homeHeroCta} <ChevronRight size={18} />
                    </button>
                </div>
            </div>
        </>
    );
};
