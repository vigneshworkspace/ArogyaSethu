import React from 'react';
import { MapPin, Mail, Phone } from 'lucide-react';
import '../public.css';

interface ContactPageProps {
    t: any;
    onProceedToLogin?: () => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ t }) => {
    return (
        <section className="cd-section">
            <div className="cd-wrap-narrow">
                <div className="cd-section-head center">
                    <span className="cd-eyebrow center">Get in touch</span>
                    <h1 className="cd-h2">{t.publicWebsite.contactTitle}</h1>
                    <p className="cd-sub">{t.publicWebsite.contactSubtitle}</p>
                </div>

                <div className="cd-contact-grid">
                    <div className="cd-panel cd-contact-card">
                        <div className="cd-cc-ic"><MapPin size={22} /></div>
                        <h3>{t.publicWebsite.contactAddressTitle}</h3>
                        <p>{t.publicWebsite.contactAddress}</p>
                    </div>
                    <div className="cd-panel cd-contact-card">
                        <div className="cd-cc-ic"><Mail size={22} /></div>
                        <h3>{t.publicWebsite.contactEmailTitle}</h3>
                        <a href={`mailto:${t.publicWebsite.contactEmail}`}>{t.publicWebsite.contactEmail}</a>
                    </div>
                    <div className="cd-panel cd-contact-card">
                        <div className="cd-cc-ic"><Phone size={22} /></div>
                        <h3>{t.publicWebsite.contactPhoneTitle}</h3>
                        <a href={`tel:${t.publicWebsite.contactPhone}`}>{t.publicWebsite.contactPhone}</a>
                    </div>
                </div>
            </div>
        </section>
    );
};
