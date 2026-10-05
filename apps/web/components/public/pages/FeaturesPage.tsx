import React from 'react';
import { Sparkles, Stethoscope, Search, FileText, ArrowRight } from 'lucide-react';
import '../public.css';

interface FeaturesPageProps {
    t: any;
    onProceedToLogin?: () => void;
}

export const FeaturesPage: React.FC<FeaturesPageProps> = ({ t, onProceedToLogin }) => {
    const details = [
        { icon: <Sparkles size={26} />, title: t.publicWebsite.feature1Title, description: t.publicWebsite.feature1Desc },
        { icon: <Stethoscope size={26} />, title: t.publicWebsite.feature2Title, description: t.publicWebsite.feature2Desc },
        { icon: <Search size={26} />, title: t.publicWebsite.feature3Title, description: t.publicWebsite.feature3Desc },
        { icon: <FileText size={26} />, title: t.publicWebsite.feature4Title, description: t.publicWebsite.feature4Desc },
    ];

    return (
        <section className="cd-section">
            <div className="cd-wrap-narrow">
                <div className="cd-section-head center">
                    <span className="cd-eyebrow center">Platform capabilities</span>
                    <h1 className="cd-h2">{t.publicWebsite.featuresTitle}</h1>
                    <p className="cd-sub">{t.publicWebsite.featuresSubtitle}</p>
                </div>

                <div className="cd-detail-stack">
                    {details.map((d) => (
                        <div className="cd-panel cd-detail" key={d.title}>
                            <div className="cd-detail-ic">{d.icon}</div>
                            <div className="cd-detail-body">
                                <h3>{d.title}</h3>
                                <p>{d.description}</p>
                            </div>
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
