import React from 'react';
import { Sparkles, Stethoscope, Search, FileText, ArrowRight } from 'lucide-react';
import { Brand } from './public/Brand';
import './public/public.css';

interface LandingPageProps {
    onProceedToLogin: () => void;
    t: any;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onProceedToLogin, t }) => {
    // `t.landingPage` is not present in every locale bundle, so fall back to the
    // public-website strings (always defined) to keep this screen drop-in safe.
    const lp = t.landingPage ?? {
        loginButton: t.publicWebsite.loginButton,
        title: t.publicWebsite.homeHeroTitle,
        subtitle: t.publicWebsite.homeHeroSubtitle,
        ctaButton: t.publicWebsite.homeHeroCta,
        featuresTitle: t.publicWebsite.homeFeaturesTitle,
        medchatTitle: t.publicWebsite.medchatTitle,
        medchatDesc: t.publicWebsite.medchatDesc,
        symptomCheckerTitle: t.publicWebsite.symptomCheckerTitle,
        symptomCheckerDesc: t.publicWebsite.symptomCheckerDesc,
        findDoctorTitle: t.publicWebsite.findDoctorTitle,
        findDoctorDesc: t.publicWebsite.findDoctorDesc,
        healthRecordsTitle: t.publicWebsite.healthRecordsTitle,
        healthRecordsDesc: t.publicWebsite.healthRecordsDesc,
    };
    const features = [
        { icon: <Sparkles size={22} />, title: lp.medchatTitle, description: lp.medchatDesc },
        { icon: <Stethoscope size={22} />, title: lp.symptomCheckerTitle, description: lp.symptomCheckerDesc },
        { icon: <Search size={22} />, title: lp.findDoctorTitle, description: lp.findDoctorDesc },
        { icon: <FileText size={22} />, title: lp.healthRecordsTitle, description: lp.healthRecordsDesc },
    ];

    return (
        <div className="cd-root cd-bg" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            {/* Header */}
            <header className="cd-header">
                <div className="cd-header-inner">
                    <Brand />
                    <div className="cd-header-right">
                        <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-sm">
                            {lp.loginButton}
                        </button>
                    </div>
                </div>
            </header>

            <main style={{ flexGrow: 1 }}>
                {/* Hero */}
                <section className="cd-hero">
                    <div className="cd-wrap-narrow cd-center">
                        <span className="cd-eyebrow center">Rural telehealth network</span>
                        <h1 className="cd-title">{lp.title}</h1>
                        <p className="cd-lead" style={{ maxWidth: 640, margin: '18px auto 0' }}>
                            {lp.subtitle}
                        </p>
                        <div style={{ marginTop: 34, display: 'flex', justifyContent: 'center' }}>
                            <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-lg">
                                {lp.ctaButton} <ArrowRight size={18} />
                            </button>
                        </div>
                    </div>
                </section>

                {/* Features */}
                <section className="cd-section tight">
                    <div className="cd-wrap">
                        <div className="cd-section-head center">
                            <span className="cd-eyebrow center">Capabilities</span>
                            <h2 className="cd-h2">{lp.featuresTitle}</h2>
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
            </main>

            {/* Footer */}
            <footer className="cd-footer">
                <div className="cd-footer-inner">
                    <div className="cd-footer-bottom" style={{ borderTop: 'none', paddingTop: 0 }}>
                        <p>&copy; {new Date().getFullYear()} AROGYA SETHU · All rights reserved.</p>
                        <span className="cd-footer-disc">General health information — not a substitute for professional medical advice.</span>
                    </div>
                </div>
            </footer>
        </div>
    );
};
