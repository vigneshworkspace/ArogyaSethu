import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { SignUp } from '@clerk/react';
import { Brand } from '../public/Brand';
import '../public/public.css';

interface SignupProps {
  t?: any;
  onBackToLogin: () => void;
}

// Account creation is handled by Clerk. Everyone signs up as a Clerk identity;
// the Django backend provisions them as a `patient` by default. A freshly
// signed-UP user is then offered the RolePicker (patient/doctor/pharmacy). The
// "fresh sign-up" signal is NOT set here (merely visiting this screen — e.g. a
// returning patient tapping "Create account" then signing in — must not
// re-prompt); App raises it only for a brand-new Clerk identity. Role and
// verification remain Django's responsibility.
export const Signup: React.FC<SignupProps> = ({ onBackToLogin }) => {
  return (
    <div className="cd-root cd-bg cd-login">
      <aside className="cd-login-aside">
        <Brand onClick={onBackToLogin} />
        <div>
          <span className="cd-eyebrow cd-aside-eyebrow">Join the network</span>
          <h2>Create your <span className="cd-script">account.</span></h2>
          <p className="cd-aside-lead">
            Patients get instant access. Doctors and pharmacies choose their role next, then
            submit credentials for a quick verification review before going live.
          </p>
        </div>
        <span className="cd-status"><span className="dot" /> Secure onboarding</span>
      </aside>

      <main className="cd-login-main">
        <div className="cd-login-card cd-fade-up" style={{ display: 'grid', justifyItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'center' }} className="cd-brand-mobile-wrap">
            <Brand onClick={onBackToLogin} />
          </div>

          <h1 style={{ marginTop: 20 }}>Create account</h1>
          <p className="cd-form-sub" style={{ textAlign: 'center' }}>
            Sign up securely with Clerk. You will choose your role right after.
          </p>

          <SignUp routing="hash" appearance={{ elements: { rootBox: { width: '100%' }, card: { boxShadow: 'none', width: '100%' } } }} />

          <button onClick={onBackToLogin} className="cd-back">
            <ArrowLeft size={16} /> Back to sign in
          </button>
        </div>
      </main>
    </div>
  );
};
