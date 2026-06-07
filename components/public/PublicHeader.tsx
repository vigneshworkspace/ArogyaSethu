import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, Menu, X } from 'lucide-react';
import { PublicView } from '../../types';
import { languages } from '../../data/translations';
import { Brand } from './Brand';
import './public.css';

interface PublicHeaderProps {
    activeView: PublicView;
    setActiveView: (view: PublicView) => void;
    onLoginClick: () => void;
    t: any;
    language: string;
    setLanguage: (lang: string) => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({ activeView, setActiveView, onLoginClick, t, language, setLanguage }) => {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [langDropdownOpen, setLangDropdownOpen] = useState(false);
    const langDropdownRef = useRef<HTMLDivElement>(null);

    const navItems = [
        { view: PublicView.Home, label: t.publicWebsite.navHome },
        { view: PublicView.Features, label: t.publicWebsite.navFeatures },
        { view: PublicView.About, label: t.publicWebsite.navAbout },
        { view: PublicView.ForPatients, label: t.publicWebsite.navForPatients },
        { view: PublicView.Contact, label: t.publicWebsite.navContact },
    ];

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (langDropdownRef.current && !langDropdownRef.current.contains(event.target as Node)) {
                setLangDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleNavClick = (view: PublicView) => {
        setActiveView(view);
        setMobileMenuOpen(false);
    };

    return (
        <header className="cd-header">
            <div className="cd-header-inner">
                <Brand onClick={() => handleNavClick(PublicView.Home)} />

                <nav className="cd-nav">
                    {navItems.map(item => (
                        <button
                            key={item.view}
                            onClick={() => handleNavClick(item.view)}
                            className={`cd-nav-link ${activeView === item.view ? 'active' : ''}`}
                        >
                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="cd-header-right">
                    <div className="cd-lang" ref={langDropdownRef}>
                        <button
                            onClick={() => setLangDropdownOpen(!langDropdownOpen)}
                            className="cd-icon-btn"
                            aria-label="Select language"
                        >
                            <Globe size={20} />
                        </button>
                        {langDropdownOpen && (
                            <div className="cd-lang-pop cd-fade-up">
                                {languages.map((lang) => (
                                    <button
                                        key={lang.code}
                                        onClick={() => { setLanguage(lang.code); setLangDropdownOpen(false); }}
                                        className={`cd-lang-item ${language === lang.code ? 'active' : ''}`}
                                    >
                                        <span>{lang.nativeName}</span>
                                        {language === lang.code && <Check size={17} />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <button onClick={onLoginClick} className="cd-btn cd-btn-primary cd-btn-sm">
                        {t.publicWebsite.loginButton}
                    </button>

                    <button
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        className="cd-icon-btn cd-menu-toggle"
                        aria-controls="cd-mobile-menu"
                        aria-expanded={mobileMenuOpen}
                        aria-label="Toggle menu"
                    >
                        {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                    </button>
                </div>
            </div>

            {mobileMenuOpen && (
                <div className="cd-mobile" id="cd-mobile-menu">
                    {navItems.map(item => (
                        <button
                            key={item.view}
                            onClick={() => handleNavClick(item.view)}
                            className={`cd-mobile-link ${activeView === item.view ? 'active' : ''}`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            )}
        </header>
    );
};
