import React, { useState, useEffect, useCallback } from 'react';
import { useUser, useAuth } from '@clerk/clerk-react';
import { User, View, UserRole, VideoCallNotification, Doctor, BillingPrefill } from './types';
// FIX: Corrected import path for translations and added languages. This resolves the module error.
import { translations, languages } from './data/translations';
import { Login } from './components/Login';
import { PublicWebsite } from './components/public/PublicWebsite';

// Command Deck shell
import { TopNav } from './components/shell/TopNav';
import { ToastProvider, useToast, initials as toInitials } from './components/ui/primitives';
import { NotificationBell } from './components/NotificationBell';

// Doctor Views
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { Consultations } from './components/Consultations';
import { Search } from './components/Search';

// Patient Views
import { PatientDashboard } from './components/PatientDashboard';
import { MedChat } from './components/patient/MedChat';
import { VoiceTriage } from './components/patient/VoiceTriage';
import { SymptomChecker } from './components/patient/SymptomChecker';
import { FindDoctor } from './components/patient/FindDoctor';
import { HealthRecords } from './components/patient/HealthRecords';

// Pharmacy Views
import { PharmacyDashboard } from './components/PharmacyDashboard';
import { Inventory } from './components/pharmacy/Inventory';
import { PrescriptionQueue } from './components/pharmacy/PrescriptionQueue';
import { Billing } from './components/pharmacy/Billing';
import { SalesHistory } from './components/pharmacy/SalesHistory';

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
import { apptChannel } from './services/agora';

// Auth / API (Job 8)
import { setTokenGetter, getMe, createInstantAppointment, cancelAppointment, NotSignedInError, ApiError } from './services/api';
import { roleFromClerk, isViewAllowed, dashboardForRole } from './services/role';

const dashboardFor = dashboardForRole;

const newCallId = (fromId: string, toId: string) =>
    `${fromId}-${toId}-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;

// Admin has no web portal (§22) — a dedicated screen instead of a wrong-portal fallback.
const NoWebPortal: React.FC<{ onSignOut: () => void }> = ({ onSignOut }) => (
    <div
        style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            background: '#0f172a',
            color: '#e2e8f0',
        }}
    >
        <div style={{ maxWidth: 440 }}>
            <h1 style={{ fontSize: 22, marginBottom: 10 }}>No web portal for admins</h1>
            <p style={{ opacity: 0.8, lineHeight: 1.5, marginBottom: 20 }}>
                The admin portal is available in the mobile app. This web console serves patients,
                doctors, and pharmacies.
            </p>
            <button className="cd-btn cd-btn-primary" onClick={onSignOut}>Sign out</button>
        </div>
    </div>
);

// Full-screen states shown while resolving the signed-in identity.
const CenteredNotice: React.FC<{ title: string; sub?: string; children?: React.ReactNode }> = ({ title, sub, children }) => (
    <div
        style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            background: '#0f172a',
            color: '#e2e8f0',
        }}
    >
        <div style={{ maxWidth: 440 }}>
            <h1 style={{ fontSize: 20, marginBottom: 10 }}>{title}</h1>
            {sub && <p style={{ opacity: 0.8, lineHeight: 1.5, marginBottom: 18 }}>{sub}</p>}
            {children}
        </div>
    </div>
);

const AppContent: React.FC = () => {
    const { isLoaded, isSignedIn, user: clerkUser } = useUser();
    const { getToken, signOut } = useAuth();

    const [user, setUser] = useState<User | null>(null);
    const [authError, setAuthError] = useState<string | null>(null);
    const [meLoading, setMeLoading] = useState(false);
    const [retryTick, setRetryTick] = useState(0);

    const [showLogin, setShowLogin] = useState(false);
    const [language, setLanguage] = useState('en');
    const [activeView, setActiveView] = useState<View>(View.Dashboard);

    // Active call: which RTC channel to join, who's on the other end, the signal
    // needed to cancel/end it, and the instant appointment to cancel if abandoned.
    const [callChannel, setCallChannel] = useState<string | null>(null);
    const [callPeerName, setCallPeerName] = useState<string>('');
    const [activeOutgoing, setActiveOutgoing] = useState<CallSignal | null>(null);
    const [activeApptId, setActiveApptId] = useState<number | null>(null);

    // Handoff from a triage result card → Find a Doctor pre-filtered by specialty.
    const [specialtyHint, setSpecialtyHint] = useState<string | null>(null);

    // Handoff from the prescription queue "Fill & Bill" into the Billing view.
    const [billingPrefill, setBillingPrefill] = useState<BillingPrefill | null>(null);

    const { notifications, addNotification, removeNotification } = useNotifications();
    const toast = useToast();

    const t = translations[language as keyof typeof translations] || translations.en;
    const languageName = languages.find(l => l.code === language)?.name || 'English';

    // Register the Clerk token source for the API client (Clerk getToken is
    // hook-scoped; the API module is framework-agnostic and reads it via this).
    useEffect(() => {
        setTokenGetter(
            isSignedIn
                ? (o) => getToken({ template: 'backend', skipCache: o?.skipCache })
                : null,
        );
        return () => setTokenGetter(null);
    }, [isSignedIn, getToken]);

    // Build the app User once Clerk is signed in AND GET /api/auth/me/ resolves.
    // Role comes from Clerk publicMetadata (§5.2) so an admin flipping the role
    // mid-session rebuilds the user and the guard below snaps the view.
    useEffect(() => {
        if (!isLoaded) return;
        if (!isSignedIn || !clerkUser) {
            setUser(null);
            setAuthError(null);
            return;
        }
        let cancelled = false;
        setMeLoading(true);
        setAuthError(null);
        (async () => {
            try {
                const me = await getMe();
                if (cancelled) return;
                const role = roleFromClerk(clerkUser.publicMetadata);
                const name = me.name || clerkUser.fullName || me.email || 'User';
                setUser({
                    id: String(me.id),
                    name,
                    role,
                    initials: me.initials || toInitials(name),
                });
            } catch (e) {
                if (cancelled) return;
                setUser(null);
                setAuthError(
                    'We couldn’t load your account. The server may be unavailable.',
                );
            } finally {
                if (!cancelled) setMeLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [isLoaded, isSignedIn, clerkUser, retryTick]);

    // Role-mismatch guard (required edge case): whenever the current view is
    // illegal for the (possibly newly-changed) role, snap to the role dashboard.
    useEffect(() => {
        if (user && !isViewAllowed(user.role, activeView)) {
            setActiveView(dashboardFor(user.role));
        }
    }, [user?.role, user?.id, activeView]);

    // Connect to RTM signaling whenever a user logs in.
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
                toast(`${s.from.name} accepted. Connecting…`);
            },
            onDecline: (s) => {
                toast(`${s.from.name} declined the call.`);
                void endOutgoing();
            },
            onCancel: (s) => {
                removeNotification(s.callId);
            },
            onEnd: () => {
                setActiveOutgoing(null);
                setActiveApptId(null);
                setCallChannel(null);
                setCallPeerName('');
                if (user) setActiveView(dashboardFor(user.role));
            },
        }).then((ok) => {
            if (!cancelled && !ok) {
                console.info('[App] Signaling offline — calls use the appointment channel without live ringing.');
            }
        });

        return () => {
            cancelled = true;
            void disconnectSignaling();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    const handleLogout = useCallback(async () => {
        void disconnectSignaling();
        setCallChannel(null);
        setActiveOutgoing(null);
        setActiveApptId(null);
        setUser(null);
        setShowLogin(false);
        try {
            await signOut();
        } catch {
            /* signOut best-effort */
        }
    }, [signOut]);

    const handleUpdateUser = (updatedUser: User) => {
        // Identity is Clerk-managed now; only refresh display state locally.
        setUser({ ...updatedUser, initials: toInitials(updatedUser.name) });
    };

    // Clear the caller-side call state and return to the dashboard.
    const endOutgoing = async () => {
        if (activeApptId != null) {
            // Abandoned/ended instant call → cancel so it doesn't linger as booked.
            void cancelAppointment(activeApptId).catch(() => {});
        }
        setActiveOutgoing(null);
        setActiveApptId(null);
        setCallChannel(null);
        setCallPeerName('');
        if (user) setActiveView(dashboardFor(user.role));
    };

    // Patient places a video call to a doctor. Job 8 (Task 11): create an
    // instant_video appointment first, then ring over the arogya-appt-{id}
    // channel — the video/token endpoint requires appointment membership.
    const startCall = async (doc: Doctor) => {
        if (!user) return;
        let appt;
        try {
            appt = await createInstantAppointment(doc.id);
        } catch (e) {
            toast('Could not start the call. Please try again.');
            return;
        }

        const channelName = appt.channelName || apptChannel(appt.id);
        const doctorUserId = doc.userId != null ? String(doc.userId) : '';
        const signal: CallSignal = {
            type: 'invite',
            callId: newCallId(user.id, doc.id),
            channelName,
            from: { id: user.id, name: user.name, role: user.role },
            to: doctorUserId || doc.id,
        };

        setCallChannel(channelName);
        setCallPeerName(doc.name);
        setActiveOutgoing(signal);
        setActiveApptId(appt.id);
        setActiveView(View.VideoCall);

        if (!doctorUserId) {
            // Unlinked seed doctor — no RTM identity to ring; rely on the dashboard poll.
            toast('Doctor will see your call in their dashboard.');
            return;
        }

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
        setActiveApptId(null);
        void sendAccept({
            type: 'accept',
            callId: notification.id,
            channelName: notification.channelName,
            from: { id: user.id, name: user.name, role: user.role },
            to: notification.callerId,
        });
        setActiveView(View.VideoCall);
    };

    // Doctor joins a waiting instant call surfaced by the dashboard poll.
    const joinAppointmentCall = (channelName: string, peerName: string) => {
        setCallChannel(channelName);
        setCallPeerName(peerName);
        setActiveOutgoing(null);
        setActiveApptId(null);
        setActiveView(View.VideoCall);
    };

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

    const leaveCall = () => {
        if (user && activeOutgoing) {
            void sendCancel(activeOutgoing);
            void sendEnd(activeOutgoing);
        }
        void endOutgoing();
    };

    const go = (view: View) => {
        setActiveView(view);
        const c = document.querySelector('.content');
        if (c) c.scrollTop = 0;
    };

    // Triage result → Find a Doctor pre-filtered by the specialty hint.
    const goFindDoctor = (hint: string | null) => {
        setSpecialtyHint(hint);
        go(View.FindDoctor);
    };

    const renderView = () => {
        switch (activeView) {
            // Doctor
            case View.Dashboard:
                return <Dashboard t={t} setActiveView={setActiveView} onJoinCall={joinAppointmentCall} />;
            case View.Patients:
                return <Patients t={t} />;
            case View.Consultations:
                return <Consultations t={t} setActiveView={setActiveView} onJoinCall={joinAppointmentCall} />;
            case View.Search:
                return <Search t={t} />;

            // Patient
            case View.PatientDashboard:
                return <PatientDashboard t={t} setActiveView={setActiveView} user={user} onJoinCall={joinAppointmentCall} />;
            case View.MedChat:
                return <MedChat t={t} languageName={languageName} onFindDoctor={goFindDoctor} />;
            case View.VoiceTriage:
                return <VoiceTriage t={t} setActiveView={setActiveView} onFindDoctor={goFindDoctor} />;
            case View.SymptomChecker:
                return <SymptomChecker t={t} languageName={languageName} setActiveView={setActiveView} />;
            case View.FindDoctor:
                return (
                    <FindDoctor
                        t={t}
                        setActiveView={setActiveView}
                        user={user}
                        onStartCall={startCall}
                        initialSpeciality={specialtyHint}
                        onHintConsumed={() => setSpecialtyHint(null)}
                    />
                );
            case View.HealthRecords:
                return <HealthRecords t={t} />;

            // Pharmacy
            case View.PharmacyDashboard:
                return <PharmacyDashboard t={t} setActiveView={setActiveView} />;
            case View.Inventory:
                return <Inventory t={t} />;
            case View.PrescriptionQueue:
                return <PrescriptionQueue t={t} onFill={(p) => { setBillingPrefill(p); go(View.Billing); }} />;
            case View.Billing:
                return <Billing t={t} prefill={billingPrefill} onPrefillConsumed={() => setBillingPrefill(null)} />;
            case View.SalesHistory:
                return <SalesHistory t={t} />;

            // Video Calling — patient↔doctor over Agora RTC, signaled via RTM.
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

            // Test Video Call
            case 'test-video' as any:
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

    // --- Auth gating -------------------------------------------------------
    if (!isLoaded) {
        return <CenteredNotice title="Loading…" />;
    }

    if (!isSignedIn) {
        return showLogin
            ? <Login t={t} onBackToHome={() => setShowLogin(false)} />
            : <PublicWebsite onProceedToLogin={() => setShowLogin(true)} t={t} language={language} setLanguage={setLanguage} />;
    }

    if (authError) {
        return (
            <CenteredNotice title="Couldn’t load your account" sub={authError}>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                    <button className="cd-btn cd-btn-primary" onClick={() => setRetryTick((n) => n + 1)}>Retry</button>
                    <button className="cd-btn cd-btn-ghost" onClick={handleLogout}>Sign out</button>
                </div>
            </CenteredNotice>
        );
    }

    if (!user || meLoading) {
        return <CenteredNotice title="Signing you in…" />;
    }

    if (user.role === UserRole.Admin) {
        return <NoWebPortal onSignOut={handleLogout} />;
    }

    return (
        <div className="shell">
            <TopNav user={user} activeView={activeView} go={go} onLogout={handleLogout} language={language} setLanguage={setLanguage} />
            {/* Incoming call alerts for the doctor — driven by RTM invites. */}
            {user.role === UserRole.Doctor && (
                <div style={{ position: 'fixed', top: 14, right: 280, zIndex: 70 }}>
                    <NotificationBell
                        onAcceptCall={acceptCall}
                        onDeclineCall={declineCall}
                    />
                </div>
            )}
            <main className="content">
                {renderView()}
            </main>
        </div>
    );
};

const App: React.FC = () => {
    return (
        <NotificationProvider>
            <ToastProvider>
                <AppContent />
            </ToastProvider>
        </NotificationProvider>
    );
};

export default App;
