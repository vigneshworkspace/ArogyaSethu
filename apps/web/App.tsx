import React, { useState, useEffect } from 'react';
import { Show, useAuth as useClerkAuth, useUser } from '@clerk/react';
import { User, View, UserRole, VideoCallNotification, Doctor } from './types';
// FIX: Corrected import path for translations and added languages. This resolves the module error.
import { translations, languages } from './data/translations';
import { Login } from './components/Login';
import { PublicWebsite } from './components/public/PublicWebsite';
import { Splash } from './components/Splash';

// Auth + provider-verification flow. Identity/session is Clerk; role + verification
// status come from Django GET /api/auth/me/ (via AuthContext).
import { AuthProvider, useAuth } from './components/auth/AuthContext';
import { Signup } from './components/auth/Signup';
import { RolePicker } from './components/auth/RolePicker';
import {
    needsRoleChoice,
    clearRoleChoice,
    maybeFlagRoleChoiceForNewUser,
} from './components/auth/roleChoice';
import { shouldOfferOnboarding, markOnboardingSeen } from './components/onboarding/onboardingState';
import { Onboarding } from './components/onboarding/Onboarding';
import { ProviderApply } from './components/auth/ProviderApply';
import { PendingReview } from './components/auth/PendingReview';
import { RejectedReview } from './components/auth/RejectedReview';
import { CompleteProfile } from './components/patient/CompleteProfile';

// Admin — provider verification portal
import { VerificationQueue } from './components/admin/VerificationQueue';
import { VerificationDetail } from './components/admin/VerificationDetail';

// Workspace shell (premium light system)
import { Sidebar } from './components/shell/Sidebar';
import { Topbar } from './components/shell/Topbar';
import { ToastProvider, useToast } from './components/ui/primitives';

// Doctor Views
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { Consultations } from './components/Consultations';
import { Search } from './components/Search';

// Patient Views
import { PatientDashboard } from './components/PatientDashboard';
import { CallCheckout } from './components/patient/CallCheckout';
import { MedChat } from './components/patient/MedChat';
import { SymptomChecker } from './components/patient/SymptomChecker';
import { RiskScreener } from './components/patient/RiskScreener';
import { FindDoctor } from './components/patient/FindDoctor';
import { HealthRecords } from './components/patient/HealthRecords';
import { PainLocator } from './components/patient/PainLocator';
import { PainReports } from './components/PainReports';
import { Prescribe } from './components/Prescribe';

// Pharmacy Views
import { PharmacyDashboard } from './components/PharmacyDashboard';
import { Inventory } from './components/pharmacy/Inventory';
import { PrescriptionQueue } from './components/pharmacy/PrescriptionQueue';
import { Billing } from './components/pharmacy/Billing';

// Common Views
import { Profile } from './components/Profile';
import { Settings } from './components/Settings';
import { VideoCall } from './components/VideoCall';
import { VideoCallTest } from './components/VideoCallTest';
import { NotificationProvider, useNotifications } from './components/NotificationContext';

// Call signaling (Agora RTM) + channel helpers
import {
    connectSignaling,
    disconnectSignaling,
    sendInvite,
    sendAccept,
    sendDecline,
    sendCancel,
    sendEnd,
    signalingAvailable,
    CallSignal,
} from './services/signaling';
import { roomChannel } from './services/agora';

const dashboardFor = (role: UserRole): View => {
    switch (role) {
        case UserRole.Doctor: return View.Dashboard;
        case UserRole.Patient: return View.PatientDashboard;
        case UserRole.Pharmacy: return View.PharmacyDashboard;
        case UserRole.Admin: return View.AdminVerifications;
        default: return View.Dashboard;
    }
};

// Which unauthenticated screen to show (public marketing site / Clerk sign-in /
// Clerk sign-up).
type AuthView = 'public' | 'login' | 'signup';

const newCallId = (fromId: string, toId: string) =>
    `${fromId}-${toId}-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;

// Profile-hydration gate. The boot splash must never spin forever: if
// GET /api/auth/me/ fails outright (`failed`) or hangs past the watchdog,
// the splash swaps for a plain retry / sign-out screen.
const HYDRATE_WATCHDOG_MS = 12000;

const ProfileGate: React.FC<{
    failed: boolean;
    onRetry: () => Promise<unknown>;
    onSignOut: () => void;
}> = ({ failed, onRetry, onSignOut }) => {
    const [timedOut, setTimedOut] = useState(false);
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        const id = setTimeout(() => setTimedOut(true), HYDRATE_WATCHDOG_MS);
        return () => clearTimeout(id);
    }, []);

    if (!failed && !timedOut) return <Splash />;

    const retry = () => {
        setRetrying(true);
        // Success sets the profile in AuthContext and unmounts this gate;
        // failure just re-enables the button.
        onRetry().catch(() => { /* stay on this screen */ }).finally(() => setRetrying(false));
    };

    return (
        <div className="mai-splash" role="alert">
            <div className="mai-splash-inner">
                <div className="mai-splash-mark" aria-hidden="true" />
                <div className="mai-wordmark" style={{ fontSize: 28 }}>Can't reach the server</div>
                <p className="mai-tagline" style={{ maxWidth: 320, lineHeight: 1.5 }}>
                    Your sign-in is fine, but your profile didn't load. Check that the
                    backend is running, then try again.
                </p>
                <div style={{ display: 'flex', gap: 9, marginTop: 22 }}>
                    <button className="fr-btn fr-btn-ink" onClick={retry} disabled={retrying}>
                        {retrying ? 'Retrying…' : 'Try again'}
                    </button>
                    <button className="fr-btn fr-btn-ghost" onClick={onSignOut} disabled={retrying}>
                        Sign out
                    </button>
                </div>
            </div>
        </div>
    );
};

const AppContent: React.FC = () => {
    // Django profile (role + verificationStatus + clerkId), hydrated from
    // GET /api/auth/me/ once Clerk reports a signed-in session.
    const { user, loading, refreshMe, updateUser } = useAuth();
    // Clerk session control (sign-out) + the Clerk user (for the brand-new
    // sign-up signal that drives the role-choice / complete-profile prompts).
    const { signOut } = useClerkAuth();
    const { user: clerkUser } = useUser();

    const [authView, setAuthView] = useState<AuthView>('public');
    // Language persists per browser and follows the user into the workspace;
    // it is also sent to the LLM so replies come back in the same language.
    const [language, setLanguage] = useState(() => {
        try { return localStorage.getItem('medicai.lang') ?? 'en'; } catch { return 'en'; }
    });
    const [activeView, setActiveView] = useState<View>(View.Dashboard);

    useEffect(() => {
        try { localStorage.setItem('medicai.lang', language); } catch { /* private mode */ }
    }, [language]);

    // Role-choice prompt state (reactive mirror of the localStorage flag, set
    // only for a genuinely fresh Clerk sign-up) + the one-time post-signup
    // profile-capture prompt for new patients.
    const [needsRole, setNeedsRole] = useState(false);
    // Welcome onboarding (carousel + patient setup), shown once per identity.
    const [needsOnboarding, setNeedsOnboarding] = useState(false);

    // Branded splash: shown briefly on every app boot, then fades out.
    const [booting, setBooting] = useState(true);
    const [bootFading, setBootFading] = useState(false);

    // A rejected provider tapping "Resubmit" switches the gate to the apply form.
    const [resubmitting, setResubmitting] = useState(false);
    // Which application the admin has opened from the verification queue.
    const [adminDetail, setAdminDetail] = useState<{ kind: 'doctor' | 'pharmacy'; id: string | number } | null>(null);

    // Active call: which RTC channel to join, who's on the other end, and the
    // signal needed to cancel/end it.
    const [callChannel, setCallChannel] = useState<string | null>(null);
    const [callPeerName, setCallPeerName] = useState<string>('');
    const [activeOutgoing, setActiveOutgoing] = useState<CallSignal | null>(null);
    // Patient-initiated calls pass through the payment + queue gate first.
    const [checkoutDoc, setCheckoutDoc] = useState<Pick<Doctor, 'id' | 'name'> | null>(null);

    const { notifications, addNotification, removeNotification } = useNotifications();
    const toast = useToast();

    const t = translations[language as keyof typeof translations] || translations.en;
    // FIX: Correctly get language name from languages array.
    const languageName = languages.find(l => l.code === language)?.name || 'English';

    useEffect(() => {
        if (user) {
            setActiveView(dashboardFor(user.role));
        }
    }, [user]);

    // Brief branded splash on every boot: fade at ~0.9s, unmount at ~1.3s.
    useEffect(() => {
        const fadeAt = setTimeout(() => setBootFading(true), 900);
        const doneAt = setTimeout(() => setBooting(false), 1300);
        return () => {
            clearTimeout(fadeAt);
            clearTimeout(doneAt);
        };
    }, []);

    // Onboarding prompts, driven by the Clerk "brand-new account" signal.
    // - Role choice: raised once per fresh sign-up (a returning patient never
    //   sets the flag); mirrored into `needsRole` so the gate re-renders.
    // - Complete profile: offered once to a fresh patient AFTER role choice has
    //   resolved (needsRoleChoice() cleared), and never again for that identity.
    useEffect(() => {
        if (user && clerkUser) {
            // Fresh patient sign-ups may still need to declare a provider role.
            if (user.role === UserRole.Patient) {
                maybeFlagRoleChoiceForNewUser(clerkUser.id, clerkUser.createdAt?.getTime() ?? 0);
            }
            // Welcome onboarding is offered once per identity to patients and
            // doctors (pharmacy goes straight to its verification flow).
            const roleGetsOnboarding =
                user.role === UserRole.Patient || user.role === UserRole.Doctor;
            setNeedsOnboarding(roleGetsOnboarding && shouldOfferOnboarding(clerkUser.id));
        }
        setNeedsRole(needsRoleChoice());
    }, [user, clerkUser]);

    // Connect to RTM signaling whenever a user logs in. Incoming invites become
    // notifications on the bell; responses to our outgoing call drive the UI.
    useEffect(() => {
        if (!user) return;
        let cancelled = false;

        connectSignaling(user.id, {
            onInvite: (s) => {
                const notification: VideoCallNotification = {
                    id: s.callId,
                    type: 'incoming-call',
                    fromUser: {
                        name: s.from.name,
                        role: s.from.role as 'doctor' | 'patient',
                    },
                    callerId: s.from.id,
                    timestamp: Date.now(),
                    channelName: s.channelName,
                };
                addNotification(notification);
            },
            onAccept: (s) => {
                // The doctor accepted our outgoing call — they're joining the
                // same channel now, so RTC will connect automatically.
                toast(`${s.from.name} accepted. Connecting…`);
            },
            onDecline: (s) => {
                toast(`${s.from.name} declined the call.`);
                setActiveOutgoing(null);
                setCallChannel(null);
                setCallPeerName('');
                if (user) setActiveView(dashboardFor(user.role));
            },
            onCancel: (s) => {
                // Caller hung up before we answered — clear their notification.
                removeNotification(s.callId);
            },
            onEnd: () => {
                setActiveOutgoing(null);
                setCallChannel(null);
                setCallPeerName('');
                if (user) setActiveView(dashboardFor(user.role));
            },
        }).then((ok) => {
            if (!cancelled && !ok) {
                console.info('[App] Signaling offline — calls use the shared room without live ringing.');
            }
        });

        return () => {
            cancelled = true;
            void disconnectSignaling();
        };
    }, [user]);

    const handleLogout = () => {
        void disconnectSignaling();
        setAuthView('public');
        setResubmitting(false);
        setAdminDetail(null);
        setCallChannel(null);
        setActiveOutgoing(null);
        setCheckoutDoc(null);
        // Clear onboarding prompt state so an aborted/prior session never leaks
        // a stale role-choice flag into the next sign-in on this browser.
        clearRoleChoice();
        setNeedsRole(false);
        setNeedsOnboarding(false);
        // Clerk clears the session; ClerkProvider's afterSignOutUrl handles the
        // redirect. AuthContext drops the user when the session flips.
        void signOut();
    };

    const handleUpdateUser = (updatedUser: User) => {
        // updateUser re-derives initials so avatars never disagree.
        updateUser(updatedUser);
    };

    // Entry point for placing a call. Patients go through payment + queue
    // (CallCheckout) first; other roles connect directly.
    const startCall = (doc: Pick<Doctor, 'id' | 'name'>) => {
        if (!user) return;
        if (user.role === UserRole.Patient) setCheckoutDoc(doc);
        else void connectCall(doc);
    };

    // Actually rings the doctor and joins the room (post-gate).
    const connectCall = async (doc: Pick<Doctor, 'id' | 'name'>) => {
        if (!user) return;
        const channelName = roomChannel(doc.id);
        const signal: CallSignal = {
            type: 'invite',
            callId: newCallId(user.id, doc.id),
            channelName,
            from: { id: user.id, name: user.name, role: user.role },
            to: doc.id,
        };

        setCallChannel(channelName);
        setCallPeerName(doc.name);
        setActiveOutgoing(signal);
        setActiveView(View.VideoCall);

        const delivered = await sendInvite(signal);
        if (!delivered) {
            toast(
                signalingAvailable()
                    ? `Couldn't ring ${doc.name}. Waiting in the room…`
                    : `Ringing unavailable — opening the room for ${doc.name}.`,
            );
        }
    };

    // Doctor accepts an incoming call from the bell.
    const acceptCall = (notification: VideoCallNotification) => {
        if (!user) return;
        setCallChannel(notification.channelName);
        setCallPeerName(notification.fromUser.name);
        setActiveOutgoing(null);
        void sendAccept({
            type: 'accept',
            callId: notification.id,
            channelName: notification.channelName,
            from: { id: user.id, name: user.name, role: user.role },
            to: notification.callerId,
        });
        setActiveView(View.VideoCall);
    };

    // Doctor declines an incoming call. NotificationBell only hands back the id,
    // so we look the pending invite up to notify the original caller.
    const declineCall = (notificationId: string) => {
        if (!user) return;
        const n = notifications.find(
            (x): x is VideoCallNotification => x.id === notificationId && x.type === 'incoming-call',
        );
        if (!n) return;
        void sendDecline({
            type: 'decline',
            callId: n.id,
            channelName: n.channelName,
            from: { id: user.id, name: user.name, role: user.role },
            to: n.callerId,
        });
    };

    // Leaving the call screen: tell the other side, then return to the dashboard.
    const leaveCall = () => {
        if (user && activeOutgoing) {
            // We were the caller. If the peer hasn't picked up this acts as a
            // cancel; if they have, as a hang-up. Send both intents cheaply.
            void sendCancel(activeOutgoing);
            void sendEnd(activeOutgoing);
        }
        setCallChannel(null);
        setCallPeerName('');
        setActiveOutgoing(null);
        if (user) setActiveView(dashboardFor(user.role));
    };

    // Navigate + reset scroll, used by the top command bar and screens.
    const go = (view: View) => {
        setActiveView(view);
        const c = document.querySelector('.content');
        if (c) c.scrollTop = 0;
    };

    const openVerification = (kind: 'doctor' | 'pharmacy', id: string | number) => {
        setAdminDetail({ kind, id });
        go(View.AdminVerificationDetail);
    };

    const renderView = () => {
        switch (activeView) {
            // Admin — provider verification
            case View.AdminVerifications:
                return <VerificationQueue onOpen={openVerification} />;
            case View.AdminVerificationDetail:
                return adminDetail ? (
                    <VerificationDetail
                        kind={adminDetail.kind}
                        id={adminDetail.id}
                        onBack={() => go(View.AdminVerifications)}
                    />
                ) : (
                    <VerificationQueue onOpen={openVerification} />
                );

            // Doctor
            case View.Dashboard:
                return <Dashboard t={t} setActiveView={setActiveView} />;
            case View.Patients:
                return <Patients t={t} />;
            case View.Consultations:
                return <Consultations t={t} setActiveView={setActiveView} />;
            case View.Search:
                return <Search t={t} />;

            // Patient
            case View.PatientDashboard:
                return <PatientDashboard t={t} setActiveView={setActiveView} user={user} />;
            case View.MedChat:
                return <MedChat t={t} language={language} languageName={languageName} onStartCall={startCall} setActiveView={setActiveView} />;
            case View.SymptomChecker:
                return <SymptomChecker t={t} language={language} languageName={languageName} setActiveView={setActiveView} />;
            case View.RiskScreener:
                return <RiskScreener t={t} setActiveView={setActiveView} />;
            case View.FindDoctor:
                return <FindDoctor t={t} setActiveView={setActiveView} user={user} onStartCall={startCall} />;
            case View.HealthRecords:
                return <HealthRecords t={t} />;
            case View.PainLocator:
                return <PainLocator t={t} />;
            case View.PainReports:
                return <PainReports t={t} />;
            case View.Prescribe:
                return <Prescribe t={t} user={user} />;
            case View.CompleteProfile:
                return (
                    <CompleteProfile
                        onDone={() => go(View.PatientDashboard)}
                    />
                );

            // Pharmacy
            case View.PharmacyDashboard:
                return <PharmacyDashboard t={t} setActiveView={setActiveView} />;
            case View.Inventory:
                return <Inventory t={t} />;
            case View.PrescriptionQueue:
                return <PrescriptionQueue t={t} />;
            case View.Billing:
                return <Billing t={t} />;

            // Video Calling — patient↔doctor over Agora RTC, signaled via RTM.
            // Both sides join the per-doctor room (roomChannel); VideoCall
            // defaults a doctor opening this view to their own room.
            case View.VideoCall:
                return user ? (
                    <VideoCall
                        user={user}
                        onLeaveCall={leaveCall}
                        t={t}
                        channelName={callChannel ?? undefined}
                        peerName={callPeerName}
                    />
                ) : null;

            // Test Video Call (dev harness — reachable via View.VideoCallTest)
            case View.VideoCallTest:
                return <VideoCallTest />;

            // Common
            case View.Profile:
                return user ? <Profile user={user} onUpdateUser={handleUpdateUser} t={t} /> : null;
            case View.Settings:
                return <Settings t={t} />;
            default:
                return <Dashboard t={t} />;
        }
    };

    // Signed-in workspace + all gating (role choice → verification → console).
    const renderAuthed = () => {
        // Still hydrating the Django profile from /api/auth/me/ — or the fetch
        // failed (loading done, no user). Either way the gate guarantees an
        // exit: retry or sign out, never an endless splash.
        if (loading || !user) {
            return <ProfileGate failed={!loading && !user} onRetry={refreshMe} onSignOut={handleLogout} />;
        }

        // Role-choice gate: a freshly signed-UP Clerk user defaults to `patient`
        // in Django. If they flagged intent on the sign-up screen, let them pick
        // patient/doctor/pharmacy before anything else. Returning patients (plain
        // sign-in) never carry the flag, so they are not re-prompted.
        if (user.role === UserRole.Patient && needsRole) {
            return (
                <RolePicker
                    onChosen={async () => {
                        await refreshMe();
                    }}
                    onSignOut={handleLogout}
                />
            );
        }

        // Welcome onboarding: a role-based carousel shown once per identity.
        // Patients finish on a light profile setup step (name/place/etc, saved to
        // the shared patient-profile store and editable later in Profile);
        // doctors finish on a CTA that hands off to the verification gate below.
        if (needsOnboarding && (user.role === UserRole.Patient || user.role === UserRole.Doctor)) {
            return (
                <Onboarding
                    role={user.role === UserRole.Doctor ? 'doctor' : 'patient'}
                    userId={user.id}
                    userName={user.name}
                    onDone={() => {
                        if (clerkUser) markOnboardingSeen(clerkUser.id);
                        setNeedsOnboarding(false);
                    }}
                />
            );
        }

        // Provider verification gate (base spec §3.6): a doctor/pharmacy that is
        // not approved never reaches their console — the client mirrors the
        // server-side capability gate. `approved` is the only status that falls
        // through.
        if (user.role === UserRole.Doctor || user.role === UserRole.Pharmacy) {
            const vs = user.verificationStatus;
            if (vs !== 'approved') {
                const providerRole = user.role;
                const onSubmitted = async () => {
                    setResubmitting(false);
                    await refreshMe();
                };
                if (vs === 'pending') return <PendingReview onSignOut={handleLogout} />;
                if (vs === 'suspended') return <PendingReview suspended onSignOut={handleLogout} />;
                if (vs === 'rejected' && !resubmitting) {
                    return <RejectedReview onResubmit={() => setResubmitting(true)} onSignOut={handleLogout} />;
                }
                // 'unsubmitted', or a rejected provider who chose to resubmit.
                return <ProviderApply role={providerRole} onSubmitted={onSubmitted} onSignOut={handleLogout} />;
            }
        }

        return (
            <div className="workspace">
                {checkoutDoc && (
                    <CallCheckout
                        doctor={checkoutDoc}
                        onReady={() => {
                            const doc = checkoutDoc;
                            setCheckoutDoc(null);
                            if (doc) void connectCall(doc);
                        }}
                        onCancel={() => setCheckoutDoc(null)}
                    />
                )}
                <Sidebar user={user} activeView={activeView} go={go} onLogout={handleLogout} />
                <div className="main-col">
                    {/* Doctor incoming-call alerts live in the topbar bell (Agora RTM invites → VideoCall route). */}
                    <Topbar
                        user={user}
                        activeView={activeView}
                        go={go}
                        language={language}
                        setLanguage={setLanguage}
                        onAcceptCall={acceptCall}
                        onDeclineCall={declineCall}
                    />
                    <main className="content" key={activeView}>
                        {renderView()}
                    </main>
                </div>
            </div>
        );
    };

    // Unauthenticated: public marketing site → Clerk sign-in → Clerk sign-up.
    const renderUnauth = () => {
        if (authView === 'login') {
            return (
                <Login
                    t={t}
                    onBackToHome={() => setAuthView('public')}
                    onGoSignup={() => setAuthView('signup')}
                />
            );
        }
        if (authView === 'signup') {
            return <Signup t={t} onBackToLogin={() => setAuthView('login')} />;
        }
        return <PublicWebsite onProceedToLogin={() => setAuthView('login')} t={t} language={language} setLanguage={setLanguage} />;
    };

    // <Show> gates on the Clerk session ("signed-in"/"signed-out"), rendering
    // null while Clerk is still loading (avoids flashing the public site).
    return (
        <>
            <Show when="signed-out">{renderUnauth()}</Show>
            <Show when="signed-in">{renderAuthed()}</Show>
            {/* Brief Medic AI splash overlay on every boot (fixed, high z-index). */}
            {booting && <Splash fading={bootFading} />}
        </>
    );
};

const App: React.FC = () => {
    return (
        <AuthProvider>
            <NotificationProvider>
                <ToastProvider>
                    <AppContent />
                </ToastProvider>
            </NotificationProvider>
        </AuthProvider>
    );
};

export default App;
