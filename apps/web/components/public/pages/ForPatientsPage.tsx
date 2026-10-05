import React from 'react';
import { ShieldCheck, CalendarCheck, Clock, ArrowRight } from 'lucide-react';
import '../public.css';

interface ForPatientsPageProps {
    t: any;
    onProceedToLogin?: () => void;
}

export const ForPatientsPage: React.FC<ForPatientsPageProps> = ({ t, onProceedToLogin }) => {
    const steps = [
        { icon: <ShieldCheck size={20} />, title: t.publicWebsite.patientBenefit1Title, description: t.publicWebsite.patientBenefit1Desc },
        { icon: <CalendarCheck size={20} />, title: t.publicWebsite.patientBenefit2Title, description: t.publicWebsite.patientBenefit2Desc },
        { icon: <Clock size={20} />, title: t.publicWebsite.patientBenefit3Title, description: t.publicWebsite.patientBenefit3Desc },
    ];

    return (
        <section className="cd-section">
            <div className="cd-wrap">
                <div className="cd-section-head center">
                    <span className="cd-eyebrow center">For patients</span>
                    <h1 className="cd-h2">{t.publicWebsite.forPatientsTitle}</h1>
                    <p className="cd-sub">{t.publicWebsite.forPatientsSubtitle}</p>
                </div>

                <div className="cd-steps">
                    {steps.map((s, i) => (
                        <div className="cd-panel cd-step" key={s.title}>
                            <div className="cd-step-no">0{i + 1}</div>
                            <h3>{s.title}</h3>
                            <p>{s.description}</p>
                        </div>
                    ))}
                </div>

                {onProceedToLogin && (
                    <div className="cd-center" style={{ marginTop: 52 }}>
                        <button onClick={onProceedToLogin} className="cd-btn cd-btn-primary cd-btn-lg">
                            {t.publicWebsite.homeHeroCta} <ArrowRight size={18} />
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
};
