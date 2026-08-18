import React, { useState, useEffect, useRef } from 'react';
import { Video, VideoOff, Mic, MicOff, PhoneOff, User } from 'lucide-react';
import AgoraRTC, {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack
} from 'agora-rtc-sdk-ng';
import { User as AppUser, CallState } from '../types';
import { AGORA_APP_ID, fetchRtcToken, apptChannel, VideoNotConfiguredError } from '../services/agora';

interface VideoCallProps {
  user: AppUser;
  onLeaveCall: () => void;
  t?: any;
  // RTC channel to join. Resolved by App (per-doctor room). Falls back to the
  // current user's own room so a doctor opening this view always lands in their
  // consultation channel.
  channelName?: string;
  // Display name of the person on the other end (for the connecting screen).
  peerName?: string;
}

export const VideoCall: React.FC<VideoCallProps> = ({ user, onLeaveCall, channelName, peerName }) => {
  // Real calls always pass a per-appointment channel. The fallback exists only
  // so a stray navigation doesn't crash — the token endpoint will 403 it.
  const channel = channelName || apptChannel(`self-${user.id}`);

  const [callState, setCallState] = useState<CallState>({
    isInCall: false,
    isConnected: false,
    localVideoTrack: null,
    localAudioTrack: null,
    remoteUsers: [],
    isVideoEnabled: true,
    isAudioEnabled: true,
  });
  const [joinError, setJoinError] = useState<string | null>(null);

  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localVideoRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);
  const hasJoinedRef = useRef(false);
  // Tracks live in a ref too so the cleanup closure can reach the latest values.
  const tracksRef = useRef<{ video: ICameraVideoTrack | null; audio: IMicrophoneAudioTrack | null }>({
    video: null,
    audio: null,
  });

  useEffect(() => {
    AgoraRTC.setLogLevel(4); // errors only
    AgoraRTC.disableLogUpload();

    const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    clientRef.current = client;

    // Register handlers BEFORE joining so we don't miss a peer already present.
    client.on('user-published', async (remoteUser, mediaType) => {
      await client.subscribe(remoteUser, mediaType);

      if (mediaType === 'video' && remoteUser.videoTrack && remoteVideoRef.current) {
        remoteUser.videoTrack.play(remoteVideoRef.current);
      }
      if (mediaType === 'audio' && remoteUser.audioTrack) {
        remoteUser.audioTrack.play();
      }

      setCallState(prev => ({
        ...prev,
        remoteUsers: [...prev.remoteUsers.filter(u => u.uid !== remoteUser.uid), remoteUser],
      }));
    });

    client.on('user-unpublished', (remoteUser, mediaType) => {
      if (mediaType === 'video') {
        setCallState(prev => ({
          ...prev,
          remoteUsers: prev.remoteUsers.filter(u => u.uid !== remoteUser.uid),
        }));
      }
    });

    client.on('user-left', (remoteUser) => {
      setCallState(prev => ({
        ...prev,
        remoteUsers: prev.remoteUsers.filter(u => u.uid !== remoteUser.uid),
      }));
    });

    void joinCall();

    return () => {
      void leaveCall();
      client.removeAllListeners();
      clientRef.current = null;
    };
    // Re-run only when the target channel changes (new call).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel]);

  const joinCall = async () => {
    const client = clientRef.current;
    if (!client || hasJoinedRef.current) return;

    try {
      setJoinError(null);
      // Real RTC token minted server-side (Job 4). uid null: token is minted
      // with uid 0 (wildcard) — let Agora assign a numeric uid; do NOT pass a
      // string uid against a uid-0 token.
      const token = await fetchRtcToken(channel);
      await client.join(AGORA_APP_ID, channel, token, null);
      hasJoinedRef.current = true;

      // Tokens live ~1 h — renew in place so long calls don't drop.
      client.on('token-privilege-will-expire', async () => {
        try {
          await client.renewToken(await fetchRtcToken(channel));
        } catch (err) {
          console.error('Token renewal failed:', err);
        }
      });

      let localAudioTrack: IMicrophoneAudioTrack | null = null;
      let localVideoTrack: ICameraVideoTrack | null = null;

      try {
        localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack();
      } catch (err) {
        console.error('Microphone access denied:', err);
      }
      try {
        localVideoTrack = await AgoraRTC.createCameraVideoTrack();
      } catch (err) {
        console.error('Camera access denied:', err);
      }

      tracksRef.current = { video: localVideoTrack, audio: localAudioTrack };

      const tracksToPublish = [localAudioTrack, localVideoTrack].filter(Boolean) as (
        | IMicrophoneAudioTrack
        | ICameraVideoTrack
      )[];
      if (tracksToPublish.length > 0) {
        await client.publish(tracksToPublish);
      }

      if (localVideoTrack && localVideoRef.current) {
        localVideoTrack.play(localVideoRef.current);
      }

      setCallState({
        isInCall: true,
        isConnected: true,
        localVideoTrack,
        localAudioTrack,
        remoteUsers: [],
        isVideoEnabled: !!localVideoTrack,
        isAudioEnabled: !!localAudioTrack,
      });
    } catch (err: any) {
      console.error('Failed to join call:', err);
      hasJoinedRef.current = false;
      if (err instanceof VideoNotConfiguredError) {
        setJoinError('Video calling is not configured on the server (Agora keys missing).');
      } else {
        setJoinError(err?.message || 'Could not join the call.');
      }
    }
  };

  const leaveCall = async () => {
    const client = clientRef.current;
    const { video, audio } = tracksRef.current;

    if (video) {
      video.stop();
      video.close();
    }
    if (audio) {
      audio.stop();
      audio.close();
    }
    tracksRef.current = { video: null, audio: null };

    if (client && hasJoinedRef.current) {
      try {
        await client.leave();
      } catch (err) {
        console.error('Failed to leave channel:', err);
      }
    }
    hasJoinedRef.current = false;

    setCallState({
      isInCall: false,
      isConnected: false,
      localVideoTrack: null,
      localAudioTrack: null,
      remoteUsers: [],
      isVideoEnabled: true,
      isAudioEnabled: true,
    });
  };

  const hangUp = async () => {
    await leaveCall();
    onLeaveCall();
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

  const waitingLabel = peerName ? `Connecting to ${peerName}…` : 'Connecting…';
  const remoteWaiting = callState.remoteUsers.length === 0;

  return (
    <div className="min-h-screen bg-gray-900">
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
                  {user.name} • {user.role === 'doctor' ? 'Doctor' : 'Patient'}
                </p>
              </div>
            </div>
            <button
              onClick={hangUp}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Exit
            </button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        <div className="bg-gray-800 rounded-2xl overflow-hidden shadow-2xl">
          <div className="relative aspect-video">
            {/* Remote video / waiting state */}
            <div
              ref={remoteVideoRef}
              className="w-full h-full bg-gray-900 flex items-center justify-center"
            >
              {remoteWaiting && (
                <div className="text-center">
                  <div className="w-16 h-16 rounded-full bg-gray-700 flex items-center justify-center mx-auto mb-4">
                    <User className="w-8 h-8 text-gray-400" />
                  </div>
                  <p className="text-gray-300 font-medium">{waitingLabel}</p>
                  {joinError ? (
                    <p className="text-red-400 text-sm mt-2 max-w-sm">{joinError}</p>
                  ) : (
                    <p className="text-gray-500 text-sm mt-1">
                      Waiting for the other participant to join…
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Local video PiP */}
            <div className="absolute top-4 right-4 w-48 h-36 bg-gray-700 rounded-lg overflow-hidden border-2 border-white">
              <div ref={localVideoRef} className="w-full h-full flex items-center justify-center">
                {!callState.isVideoEnabled && <VideoOff className="w-8 h-8 text-gray-400" />}
              </div>
            </div>

            {/* Controls */}
            <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2">
              <div className="flex items-center space-x-4 bg-black bg-opacity-50 rounded-full px-6 py-3">
                <button
                  onClick={toggleAudio}
                  disabled={!callState.localAudioTrack}
                  className={`p-3 rounded-full transition-all disabled:opacity-40 ${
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
                  disabled={!callState.localVideoTrack}
                  className={`p-3 rounded-full transition-all disabled:opacity-40 ${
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
                  onClick={hangUp}
                  className="p-3 bg-red-600 hover:bg-red-700 rounded-full transition-all"
                >
                  <PhoneOff className="w-5 h-5 text-white" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
