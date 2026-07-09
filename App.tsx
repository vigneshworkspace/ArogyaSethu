import React, { useState, useEffect } from 'react';
import { User, View, UserRole, VideoCallNotification, Doctor } from './types';
// FIX: Corrected import path for translations and added languages. This resolves the module error.
import { translations, languages } from './data/translations';
import { Login } from './components/Login';
import { PublicWebsite } from './components/public/PublicWebsite';

// Workspace shell (premium light system)
import { Sidebar } from './components/shell/Sidebar';
import { Topbar } from './components/shell/Topbar';
import { ToastProvider, useToast, initials } from './components/ui/primitives';

// Doctor Views
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { Consultations } from './components/Consultations';
import { Search } from './components/Search';

// Patient Views
import { PatientDashboard } from './components/PatientDashboard';
import { MedChat } from './components/patient/MedChat';
import { SymptomChecker } from './components/patient/SymptomChecker';
import { RiskScreener } from './components/patient/RiskScreener';
import { FindDoctor } from './components/patient/FindDoctor';
import { HealthRecords } from './components/patient/HealthRecords';

// Pharmacy Views
import { PharmacyDashboard } from './components/PharmacyDashboard';
import { Inventory } from './components/pharmacy/Inventory';
import { PrescriptionQueue } from './components/pharmacy/PrescriptionQueue';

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
        default: return View.Dashboard;
    }
};

const newCallId = (fromId: string, toId: string) =>
    `${fromId}-${toId}-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;

const AppContent: React.FC = () => {
    const [user, setUser] = useState<User | null>(null);
    const [showLogin, setShowLogin] = useState(false);
    const [language, setLanguage] = useState('en');
    const [activeView, setActiveView] = useState<View>(View.Dashboard);

    // Active call: which RTC channel to join, who's on the other end, and the
    // signal needed to cancel/end it.
    const [callChannel, setCallChannel] = useState<string | null>(null);
    const [callPeerName, setCallPeerName] = useState<string>('');
    const [activeOutgoing, setActiveOutgoing] = useState<CallSignal | null>(null);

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

    const handleLogin = (loggedInUser: User) => setUser(loggedInUser);

    const handleLogout = () => {
        void disconnectSignaling();
        setUser(null);
        setShowLogin(false);
        setCallChannel(null);
        setActiveOutgoing(null);
    };

    const handleUpdateUser = (updatedUser: User) => {
        // Reuse the one initials() algorithm so avatars never disagree.
        setUser({ ...updatedUser, initials: initials(updatedUser.name) });
    };

    // Patient places a video call to a doctor.
    const startCall = async (doc: Doctor) => {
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

    const renderView = () => {
        switch (activeView) {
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
                return <PatientDashboard t={t} setActiveView={setActiveView} />;
            case View.MedChat:
                return <MedChat t={t} languageName={languageName} />;
            case View.SymptomChecker:
                return <SymptomChecker t={t} languageName={languageName} setActiveView={setActiveView} />;
            case View.RiskScreener:
                return <RiskScreener t={t} setActiveView={setActiveView} />;
            case View.FindDoctor:
                return <FindDoctor t={t} setActiveView={setActiveView} user={user} onStartCall={startCall} />;
            case View.HealthRecords:
                return <HealthRecords t={t} />;

            // Pharmacy
            case View.PharmacyDashboard:
                return <PharmacyDashboard t={t} setActiveView={setActiveView} />;
            case View.Inventory:
                return <Inventory t={t} />;
            case View.PrescriptionQueue:
                return <PrescriptionQueue t={t} />;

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

    if (!user) {
        return showLogin
            ? <Login onLogin={handleLogin} t={t} onBackToHome={() => setShowLogin(false)} />
            : <PublicWebsite onProceedToLogin={() => setShowLogin(true)} t={t} language={language} setLanguage={setLanguage} />;
    }

    return (
        <div className="workspace">
            <Sidebar user={user} activeView={activeView} go={go} onLogout={handleLogout} />
            <div className="main-col">
                {/* Doctor incoming-call alerts live in the topbar bell (Agora RTM invites → VideoCall route). */}
                <Topbar
                    user={user}
                    activeView={activeView}
                    go={go}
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
