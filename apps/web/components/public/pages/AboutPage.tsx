import React from 'react';
import { Target, Compass } from 'lucide-react';
import '../public.css';

interface AboutPageProps {
    t: any;
    onProceedToLogin?: () => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ t }) => {
    return (
        <section className="cd-section">
            <div className="cd-wrap-narrow">
                <div className="cd-section-head center">
                    <span className="cd-eyebrow center">Who we are</span>
                    <h1 className="cd-h2">{t.publicWebsite.aboutTitle}</h1>
                    <p className="cd-sub">{t.publicWebsite.aboutSubtitle}</p>
                </div>

                <div className="cd-split">
                    <div className="cd-panel cd-split-card">
                        <div className="cd-mono-tag"><Target size={15} /> Mission</div>
                        <h3>{t.publicWebsite.ourMissionTitle}</h3>
                        <p>{t.publicWebsite.ourMissionDesc}</p>
                    </div>
                    <div className="cd-panel cd-split-card">
                        <div className="cd-mono-tag"><Compass size={15} /> Vision</div>
                        <h3>{t.publicWebsite.ourVisionTitle}</h3>
                        <p>{t.publicWebsite.ourVisionDesc}</p>
                    </div>
                </div>
            </div>
        </section>
    );
};
