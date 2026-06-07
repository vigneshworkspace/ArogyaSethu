import React, { useState, useEffect, useRef } from 'react';
import { Video, VideoOff, Mic, MicOff, PhoneOff, Users, Clock, User } from 'lucide-react';
import AgoraRTC, { IAgoraRTCClient, IAgoraRTCRemoteUser, ICameraVideoTrack, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';

// Agora configuration
const APP_ID = 'your-agora-app-id'; // Replace with your Agora App ID
const CHANNEL_NAME = 'doctor-patient-room';

interface QueueUser {
  id: string;
  name: string;
  role: 'doctor' | 'patient';
  timestamp: number;
}

interface CallState {
  isInCall: boolean;
  isConnected: boolean;
  localVideoTrack: ICameraVideoTrack | null;
  localAudioTrack: IMicrophoneAudioTrack | null;
  remoteUsers: IAgoraRTCRemoteUser[];
  isVideoEnabled: boolean;
  isAudioEnabled: boolean;
}

function App() {
  const [userRole, setUserRole] = useState<'doctor' | 'patient' | null>(null);
  const [userName, setUserName] = useState('');
  const [isNameSet, setIsNameSet] = useState(false);
  const [queue, setQueue] = useState<QueueUser[]>([]);
  const [currentCall, setCurrentCall] = useState<{ doctor: string; patient: string } | null>(null);
  const [callState, setCallState] = useState<CallState>({
    isInCall: false,
    isConnected: false,
    localVideoTrack: null,
    localAudioTrack: null,
    remoteUsers: [],
    isVideoEnabled: true,
    isAudioEnabled: true,
  });

  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localVideoRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Initialize Agora client
    clientRef.current = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    
    const client = clientRef.current;
    
    client.on('user-published', async (user, mediaType) => {
      await client.subscribe(user, mediaType);
      
      if (mediaType === 'video') {
        const remoteVideoTrack = user.videoTrack;
        if (remoteVideoTrack && remoteVideoRef.current) {
          remoteVideoTrack.play(remoteVideoRef.current);
        }
      }
      
      if (mediaType === 'audio') {
        const remoteAudioTrack = user.audioTrack;
        if (remoteAudioTrack) {
          remoteAudioTrack.play();
        }
      }
      
      setCallState(prev => ({
        ...prev,
        remoteUsers: [...prev.remoteUsers.filter(u => u.uid !== user.uid), user],
      }));
    });

    client.on('user-unpublished', (user) => {
      setCallState(prev => ({
        ...prev,
        remoteUsers: prev.remoteUsers.filter(u => u.uid !== user.uid),
      }));
    });

    return () => {
      if (client) {
        client.removeAllListeners();
        leaveCall();
      }
    };
  }, []);

  const joinQueue = () => {
    if (!userName.trim() || !userRole) return;
    
    const newUser: QueueUser = {
      id: Math.random().toString(36).substr(2, 9),
      name: userName.trim(),
      role: userRole,
      timestamp: Date.now(),
    };
    
    setQueue(prev => [...prev, newUser]);
    setIsNameSet(true);
    
    // Check if user can join immediately
    checkAndStartCall();
  };

  const checkAndStartCall = () => {
    const doctors = queue.filter(u => u.role === 'doctor');
    const patients = queue.filter(u => u.role === 'patient');
    
    if (doctors.length > 0 && patients.length > 0 && !currentCall) {
      const doctor = doctors[0];
      const patient = patients[0];
      
      setCurrentCall({ doctor: doctor.name, patient: patient.name });
      setQueue(prev => prev.filter(u => u.id !== doctor.id && u.id !== patient.id));
      
      // Auto-join if current user is part of the call
      if (userName === doctor.name || userName === patient.name) {
        joinCall();
      }
    }
  };

  const joinCall = async () => {
    if (!clientRef.current) return;
    
    try {
      const client = clientRef.current;
      
      // Join channel with token (use null for testing, implement token server for production)
      await client.join(APP_ID, CHANNEL_NAME, null, userName);
      
      // Create and publish local tracks
      const localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack();
      const localVideoTrack = await AgoraRTC.createCameraVideoTrack();
      
      await client.publish([localAudioTrack, localVideoTrack]);
      
      // Play local video
      if (localVideoRef.current) {
        localVideoTrack.play(localVideoRef.current);
      }
      
      setCallState(prev => ({
        ...prev,
        isInCall: true,
        isConnected: true,
        localVideoTrack,
        localAudioTrack,
      }));
    } catch (error) {
      console.error('Failed to join call:', error);
    }
  };

  const leaveCall = async () => {
    if (!clientRef.current) return;
    
    try {
      const { localVideoTrack, localAudioTrack } = callState;
      
      // Clean up local tracks
      if (localVideoTrack) {
        localVideoTrack.stop();
        localVideoTrack.close();
      }
      
      if (localAudioTrack) {
        localAudioTrack.stop();
        localAudioTrack.close();
      }
      
      // Leave channel
      await clientRef.current.leave();
      
      setCallState({
        isInCall: false,
        isConnected: false,
        localVideoTrack: null,
        localAudioTrack: null,
        remoteUsers: [],
        isVideoEnabled: true,
        isAudioEnabled: true,
      });
      
      // Clear current call and check queue
      setCurrentCall(null);
      setTimeout(checkAndStartCall, 1000);
    } catch (error) {
      console.error('Failed to leave call:', error);
    }
  };

  const toggleVideo = async () => {
    if (callState.localVideoTrack) {
      await callState.localVideoTrack.setEnabled(!callState.isVideoEnabled);
      setCallState(prev => ({ ...prev, isVideoEnabled: !prev.isVideoEnabled }));
    }
  };

  const toggleAudio = async () => {
    if (callState.localAudioTrack) {
      await callState.localAudioTrack.setEnabled(!callState.isAudioEnabled);
      setCallState(prev => ({ ...prev, isAudioEnabled: !prev.isAudioEnabled }));
    }
  };

  const getUserPosition = () => {
    const userIndex = queue.findIndex(u => u.name === userName);
    return userIndex >= 0 ? userIndex + 1 : null;
  };

  const isUserInCurrentCall = () => {
    return currentCall && (currentCall.doctor === userName || currentCall.patient === userName);
  };

  // Role selection screen
  if (!isNameSet) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-teal-50">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-md mx-auto">
            <div className="bg-white rounded-2xl shadow-xl p-8 border border-blue-100">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Video className="w-8 h-8 text-blue-600" />
                </div>
                <h1 className="text-2xl font-bold text-gray-800 mb-2">TeleHealth Connect</h1>
                <p className="text-gray-600">Secure doctor-patient consultations</p>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Select Your Role
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setUserRole('doctor')}
                      className={`p-4 border-2 rounded-lg transition-all ${
                        userRole === 'doctor'
                          ? 'border-blue-500 bg-blue-50 text-blue-700'
                          : 'border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      <User className="w-6 h-6 mx-auto mb-2" />
                      <span className="text-sm font-medium">Doctor</span>
                    </button>
                    <button
                      onClick={() => setUserRole('patient')}
                      className={`p-4 border-2 rounded-lg transition-all ${
                        userRole === 'patient'
                          ? 'border-teal-500 bg-teal-50 text-teal-700'
                          : 'border-gray-200 hover:border-teal-300'
                      }`}
                    >
                      <User className="w-6 h-6 mx-auto mb-2" />
                      <span className="text-sm font-medium">Patient</span>
                    </button>
                  </div>
                </div>

                <button
                  onClick={joinQueue}
                  disabled={!userName.trim() || !userRole}
                  className="w-full bg-gradient-to-r from-blue-600 to-teal-600 text-white py-3 px-6 rounded-lg font-medium hover:from-blue-700 hover:to-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Join Queue
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Main app interface
  return (
    <div className="min-h-screen bg-gray-900">
      {/* Header */}
      <header className="bg-white shadow-lg border-b border-blue-100">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <Video className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-800">TeleHealth Connect</h1>
                <p className="text-sm text-gray-600">
                  {userName} • {userRole === 'doctor' ? 'Doctor' : 'Patient'}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <Users className="w-4 h-4" />
                <span>{queue.length} in queue</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Video Call Area */}
          <div className="lg:col-span-3">
            <div className="bg-gray-800 rounded-2xl overflow-hidden shadow-2xl">
              {callState.isInCall ? (
                <div className="relative aspect-video">
                  {/* Remote Video */}
                  <div
                    ref={remoteVideoRef}
                    className="w-full h-full bg-gray-900 flex items-center justify-center"
                  >
                    {callState.remoteUsers.length === 0 && (
                      <div className="text-center">
                        <User className="w-16 h-16 text-gray-500 mx-auto mb-4" />
                        <p className="text-gray-400">Waiting for other participant...</p>
                      </div>
                    )}
                  </div>
                  
                  {/* Local Video (Picture in Picture) */}
                  <div className="absolute top-4 right-4 w-48 h-36 bg-gray-700 rounded-lg overflow-hidden border-2 border-white">
                    <div
                      ref={localVideoRef}
                      className="w-full h-full flex items-center justify-center"
                    >
                      {!callState.isVideoEnabled && (
                        <VideoOff className="w-8 h-8 text-gray-400" />
                      )}
                    </div>
                  </div>
                  
                  {/* Call Controls */}
                  <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2">
                    <div className="flex items-center space-x-4 bg-black bg-opacity-50 rounded-full px-6 py-3">
                      <button
                        onClick={toggleAudio}
                        className={`p-3 rounded-full transition-all ${
                          callState.isAudioEnabled
                            ? 'bg-gray-600 hover:bg-gray-700'
                            : 'bg-red-600 hover:bg-red-700'
                        }`}
                      >
                        {callState.isAudioEnabled ? (
                          <Mic className="w-5 h-5 text-white" />
                        ) : (
                          <MicOff className="w-5 h-5 text-white" />
                        )}
                      </button>
                      
                      <button
                        onClick={toggleVideo}
                        className={`p-3 rounded-full transition-all ${
                          callState.isVideoEnabled
                            ? 'bg-gray-600 hover:bg-gray-700'
                            : 'bg-red-600 hover:bg-red-700'
                        }`}
                      >
                        {callState.isVideoEnabled ? (
                          <Video className="w-5 h-5 text-white" />
                        ) : (
                          <VideoOff className="w-5 h-5 text-white" />
                        )}
                      </button>
                      
                      <button
                        onClick={leaveCall}
                        className="p-3 bg-red-600 hover:bg-red-700 rounded-full transition-all"
                      >
                        <PhoneOff className="w-5 h-5 text-white" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="aspect-video flex items-center justify-center bg-gradient-to-br from-gray-800 to-gray-900">
                  <div className="text-center">
                    <Video className="w-20 h-20 text-gray-500 mx-auto mb-6" />
                    <h3 className="text-xl font-semibold text-white mb-2">
                      {isUserInCurrentCall() ? 'Ready to Join Call' : 'Waiting for Your Turn'}
                    </h3>
                    <p className="text-gray-400 mb-6">
                      {isUserInCurrentCall()
                        ? 'Click join when ready to start your consultation'
                        : 'You will be notified when it\'s your turn'
                      }
                    </p>
                    {isUserInCurrentCall() && (
                      <button
                        onClick={joinCall}
                        className="bg-gradient-to-r from-blue-600 to-teal-600 text-white px-8 py-3 rounded-lg font-medium hover:from-blue-700 hover:to-teal-700 transition-all"
                      >
                        Join Call
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Queue Panel */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-xl p-6">
              <div className="flex items-center space-x-2 mb-6">
                <Clock className="w-5 h-5 text-blue-600" />
                <h2 className="text-lg font-semibold text-gray-800">Queue Status</h2>
              </div>

              {/* Current Call */}
              {currentCall && (
                <div className="mb-6 p-4 bg-green-50 rounded-lg border border-green-200">
                  <h3 className="font-medium text-green-800 mb-2">Active Call</h3>
                  <div className="space-y-1 text-sm text-green-700">
                    <p>Dr. {currentCall.doctor}</p>
                    <p>Patient: {currentCall.patient}</p>
                  </div>
                  {isUserInCurrentCall() && (
                    <div className="mt-2 flex items-center space-x-1 text-xs text-green-600">
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                      <span>You're in this call</span>
                    </div>
                  )}
                </div>
              )}

              {/* Queue List */}
              <div className="space-y-3">
                <h3 className="font-medium text-gray-700">Waiting Queue</h3>
                {queue.length === 0 ? (
                  <p className="text-gray-500 text-sm">No one in queue</p>
                ) : (
                  <div className="space-y-2">
                    {queue.map((user, index) => (
                      <div
                        key={user.id}
                        className={`p-3 rounded-lg border ${
                          user.name === userName
                            ? 'bg-blue-50 border-blue-200'
                            : 'bg-gray-50 border-gray-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium text-sm text-gray-800">
                              {user.name} {user.name === userName && '(You)'}
                            </p>
                            <p className="text-xs text-gray-600 capitalize">
                              {user.role}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-gray-500">
                            #{index + 1}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Your Position */}
              {getUserPosition() && (
                <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                  <p className="text-sm text-blue-800">
                    Your position: <span className="font-medium">#{getUserPosition()}</span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;