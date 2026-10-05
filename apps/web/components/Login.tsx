import React, { useEffect } from 'react';
import {
  ShieldCheck,
  ArrowLeft,
  Video,
  MessageSquare,
} from 'lucide-react';
import { SignIn } from '@clerk/react';
import { Brand } from './public/Brand';
import { clearRoleChoice } from './auth/roleChoice';
import './public/public.css';

interface LoginProps {
  t: any;
  onBackToHome: () => void;
  onGoSignup: () => void;
}

// Sign-in is handled entirely by Clerk (identity provider). We keep the
// command-deck page shell/branding and embed Clerk's <SignIn/> in place of the
// old email+password form. Role/verification still come from Django /auth/me/.
export const Login: React.FC<LoginProps> = ({ t, onBackToHome, onGoSignup }) => {
  // Reaching the sign-in screen means this is not a fresh sign-up flow: clear
  // any stale role-choice flag so a returning patient is never re-prompted.
  useEffect(() => {
    clearRoleChoice();
  }, []);

  return (
    <div className="cd-root cd-bg cd-login">
      {/* Mission rail */}
      <aside className="cd-login-aside">
        <Brand onClick={onBackToHome} />
        <div>
          <span className="cd-eyebrow cd-aside-eyebrow">Rural telehealth network</span>
          <h2>Care that reaches the <span className="cd-script">last mile.</span></h2>
          <p className="cd-aside-lead">
            Sign in to connect rural patients with qualified doctors over secure video,
            get AI-guided health answers, and keep every record in one place.
          </p>
          <div className="cd-aside-points">
            <div className="cd-aside-point"><span className="cd-ap-ic"><Video size={17} /></span> Video consultations with specialists</div>
            <div className="cd-aside-point"><span className="cd-ap-ic"><MessageSquare size={17} /></span> 24/7 AI health guidance in your language</div>
            <div className="cd-aside-point"><span className="cd-ap-ic"><ShieldCheck size={17} /></span> Unified, secure health records</div>
          </div>
        </div>
        <span className="cd-status"><span className="dot" /> Systems operational</span>
      </aside>

      {/* Clerk sign-in embedded in the command-deck card */}
      <main className="cd-login-main">
        <div className="cd-login-card cd-fade-up" style={{ display: 'grid', justifyItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'center' }} className="cd-brand-mobile-wrap">
            <Brand onClick={onBackToHome} />
          </div>

          <h1 style={{ marginTop: 20 }}>Sign in to {t.login.title}</h1>
          <p className="cd-form-sub" style={{ textAlign: 'center' }}>
            Authenticate securely with Clerk to reach your console.
          </p>

          <SignIn routing="hash" appearance={{ elements: { rootBox: { width: '100%' }, card: { boxShadow: 'none', width: '100%' } } }} />

          <p className="cd-form-sub" style={{ marginTop: 8, textAlign: 'center' }}>
            New here?{' '}
            <button
              type="button"
              onClick={onGoSignup}
              style={{ background: 'none', border: 'none', color: 'var(--cd-primary)', fontWeight: 700, cursor: 'pointer', padding: 0 }}
            >
              Create account
            </button>
          </p>

          <button onClick={onBackToHome} className="cd-back">
            <ArrowLeft size={16} /> Back to Home
          </button>
        </div>
      </main>
    </div>
  );
};
