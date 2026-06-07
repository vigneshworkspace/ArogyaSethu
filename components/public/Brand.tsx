import React from 'react';

/**
 * The two-font "Arogya Sethu" logo treatment for the Command Deck system.
 * "Arogya" in Space Grotesk, "Sethu" in Instrument Serif italic (crimson).
 */
interface BrandProps {
    onClick?: () => void;
    className?: string;
}

export const Brand: React.FC<BrandProps> = ({ onClick, className }) => (
    <div
        className={`cd-brand ${className || ''}`}
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
    >
        <span className="cd-brand-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                    d="M9 3.5h6a1 1 0 0 1 1 1V8h3.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H16v3.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V16H4.5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1H8V4.5a1 1 0 0 1 1-1z"
                    fill="currentColor"
                />
            </svg>
        </span>
        <span className="cd-logo">
            Arogya<span className="cd-script"> Sethu</span>
        </span>
    </div>
);
