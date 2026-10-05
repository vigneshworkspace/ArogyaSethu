import React, { useState } from 'react';
import { PublicView } from '../../types';
import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';
import { HomePage } from './pages/HomePage';
import { FeaturesPage } from './pages/FeaturesPage';
import { AboutPage } from './pages/AboutPage';
import { ForPatientsPage } from './pages/ForPatientsPage';
import { ContactPage } from './pages/ContactPage';
import './public.css';

interface PublicWebsiteProps {
    onProceedToLogin: () => void;
    t: any;
    language: string;
    setLanguage: (lang: string) => void;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({ onProceedToLogin, t, language, setLanguage }) => {
    const [activeView, setActiveView] = useState<PublicView>(PublicView.Home);

    const renderContent = () => {
        switch (activeView) {
            case PublicView.Home:
                return <HomePage t={t} onProceedToLogin={onProceedToLogin} />;
            case PublicView.Features:
                return <FeaturesPage t={t} onProceedToLogin={onProceedToLogin} />;
            case PublicView.About:
                return <AboutPage t={t} onProceedToLogin={onProceedToLogin} />;
            case PublicView.ForPatients:
                return <ForPatientsPage t={t} onProceedToLogin={onProceedToLogin} />;
            case PublicView.Contact:
                return <ContactPage t={t} onProceedToLogin={onProceedToLogin} />;
            default:
                return <HomePage t={t} onProceedToLogin={onProceedToLogin} />;
        }
    };

    return (
        <div className="cd-root cd-bg" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <PublicHeader
                activeView={activeView}
                setActiveView={setActiveView}
                onLoginClick={onProceedToLogin}
                t={t}
                language={language}
                setLanguage={setLanguage}
            />
            <main style={{ flexGrow: 1 }} key={activeView} className="cd-fade-up">
                {renderContent()}
            </main>
            <PublicFooter t={t} />
        </div>
    );
};
