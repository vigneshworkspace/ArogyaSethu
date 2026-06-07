import React, { useState } from 'react';
import { Stethoscope, User as UserIcon, Pill, AtSign, Lock, Eye, EyeOff, AlertCircle, Info, ArrowLeft, Video, MessageSquare, ShieldCheck } from 'lucide-react';
import { User, UserRole } from '../types';
import { Brand } from './public/Brand';
import './public/public.css';

interface LoginProps {
    onLogin: (user: User) => void;
    t: any;
    onBackToHome: () => void;
}

// NOTE: the doctor demo identity matches mockDoctors[d1] (Dr. Sarah Chen) so a
// patient can pick that doctor in "Find a Doctor" and have the call ring the
// account they're logged in as. Keep `id` in sync with data/mockData.ts.
const mockUsersData = {
    doctor: { id: 'd1', name: 'Dr. Sarah Chen', role: UserRole.Doctor, initials: 'SC' },
    patient: { id: 'p1', name: 'John Doe', role: UserRole.Patient, initials: 'JD' },
    pharmacy: { id: 'pharm1', name: 'City Pharmacy', role: UserRole.Pharmacy, initials: 'CP' },
};

type RoleKey = 'doctor' | 'patient' | 'pharmacy';

const ROLES: { key: RoleKey; label: string; icon: React.ReactNode }[] = [
    { key: 'doctor', label: 'Doctor', icon: <Stethoscope size={18} /> },
    { key: 'patient', label: 'Patient', icon: <UserIcon size={18} /> },
    { key: 'pharmacy', label: 'Pharmacy', icon: <Pill size={18} /> },
];

export const Login: React.FC<LoginProps> = ({ onLogin, t, onBackToHome }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [selectedRole, setSelectedRole] = useState<RoleKey | null>(null);

    // Selecting a role prefills the demo credentials so the existing
    // username/password login flow stays intact and one-click for the demo.
    const handleRoleSelect = (role: RoleKey) => {
        setSelectedRole(role);
        setUsername(role);
        setPassword(role);
        setError('');
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        const lowerCaseUsername = username.toLowerCase();

        if (lowerCaseUsername === 'doctor' && password === 'doctor') {
            onLogin(mockUsersData.doctor);
        } else if (lowerCaseUsername === 'patient' && password === 'patient') {
            onLogin(mockUsersData.patient);
        } else if (lowerCaseUsername === 'pharmacy' && password === 'pharmacy') {
            onLogin(mockUsersData.pharmacy);
        } else {
            setError('Invalid username or password.');
        }
    };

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

            {/* Form */}
            <main className="cd-login-main">
                <div className="cd-login-card cd-fade-up">
                    <div style={{ display: 'flex', justifyContent: 'center' }} className="cd-brand-mobile-wrap">
                        <Brand onClick={onBackToHome} />
                    </div>

                    <h1 style={{ marginTop: 26 }}>Sign in to {t.login.title}</h1>
                    <p className="cd-form-sub">Choose your role, then continue to your console.</p>

                    <div className="cd-roles" role="group" aria-label="Select role">
                        {ROLES.map((r) => (
                            <button
                                type="button"
                                key={r.key}
                                className={`cd-role ${selectedRole === r.key ? 'active' : ''}`}
                                aria-pressed={selectedRole === r.key}
                                onClick={() => handleRoleSelect(r.key)}
                            >
                                <span className="cd-role-ic">{r.icon}</span>
                                <span className="cd-role-label">{r.label}</span>
                            </button>
                        ))}
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="cd-field">
                            <label htmlFor="username" className="cd-label">Username</label>
                            <div className="cd-input-wrap">
                                <AtSign size={17} />
                                <input
                                    id="username"
                                    name="username"
                                    type="text"
                                    autoComplete="username"
                                    required
                                    placeholder="doctor / patient / pharmacy"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="cd-input"
                                />
                            </div>
                        </div>

                        <div className="cd-field">
                            <label htmlFor="password" className="cd-label">Password</label>
                            <div className="cd-input-wrap">
                                <Lock size={17} />
                                <input
                                    id="password"
                                    name="password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    required
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="cd-input"
                                />
                                <button
                                    type="button"
                                    className="cd-reveal"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    onClick={() => setShowPassword((s) => !s)}
                                >
                                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div className="cd-error" role="alert">
                                <AlertCircle size={16} /> {error}
                            </div>
                        )}

                        <button type="submit" className="cd-btn cd-btn-primary cd-btn-block cd-btn-lg">
                            Sign in
                        </button>
                    </form>

                    <div className="cd-hint">
                        <Info size={15} className="cd-hint-ic" />
                        <p>
                            {t.login.disclaimer} Use <code>doctor</code>, <code>patient</code>, or{' '}
                            <code>pharmacy</code> as both username and password — or tap a role above.
                        </p>
                    </div>

                    <button onClick={onBackToHome} className="cd-back">
                        <ArrowLeft size={16} /> Back to Home
                    </button>
                </div>
            </main>
        </div>
    );
};
