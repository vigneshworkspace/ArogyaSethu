import '../styles/splash.css';

interface SplashProps {
  fading?: boolean;
}

export function Splash({ fading = false }: SplashProps) {
  return (
    <div className={`mai-splash${fading ? ' mai-fading' : ''}`} role="status" aria-live="polite">
      <div className="mai-splash-inner">
        {/* The assistant orb is the single saturated element on the boot
            screen (design.md §3) — no glyph competes with it. */}
        <div className="mai-splash-mark" aria-hidden="true" />
        <div className="mai-wordmark">
          Medic<span className="mai-ai"> AI</span>
        </div>
        <p className="mai-tagline">Rural telehealth, reimagined</p>
      </div>
    </div>
  );
}
