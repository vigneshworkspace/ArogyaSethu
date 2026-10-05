import React, { useState, useRef, useEffect } from 'react';
import AgoraRTC, { IAgoraRTCClient, ICameraVideoTrack, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';

const APP_ID = import.meta.env.VITE_AGORA_APP_ID || '99d58af9d950441abb387d0302c29a41';
const CHANNEL = 'test-channel';
const TOKEN = null;

export const VideoCallTest: React.FC = () => {
  const [isJoined, setIsJoined] = useState(false);
  const [localVideoTrack, setLocalVideoTrack] = useState<ICameraVideoTrack | null>(null);
  const [localAudioTrack, setLocalAudioTrack] = useState<IMicrophoneAudioTrack | null>(null);
  const [remoteUsers, setRemoteUsers] = useState<any[]>([]);
  
  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localVideoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Initialize client
    clientRef.current = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    
    const client = clientRef.current;

    // Set up event listeners
    client.on('user-published', async (user, mediaType) => {
      console.log('User published:', user.uid, mediaType);
      await client.subscribe(user, mediaType);
      
      if (mediaType === 'video') {
        const remoteVideoContainer = document.getElementById(`remote-${user.uid}`);
        if (remoteVideoContainer && user.videoTrack) {
          user.videoTrack.play(remoteVideoContainer);
        }
      }
      
      if (mediaType === 'audio' && user.audioTrack) {
        user.audioTrack.play();
      }
      
      setRemoteUsers(prev => [...prev.filter(u => u.uid !== user.uid), user]);
    });

    client.on('user-unpublished', (user) => {
      console.log('User unpublished:', user.uid);
      setRemoteUsers(prev => prev.filter(u => u.uid !== user.uid));
    });

    return () => {
      if (client) {
        client.removeAllListeners();
        leaveCall();
      }
    };
  }, []);

  const joinCall = async () => {
    if (!clientRef.current) return;

    try {
      const client = clientRef.current;
      const uid = Math.floor(Math.random() * 10000);

      console.log('Joining channel with:', { APP_ID, CHANNEL, uid });
      
      // Join channel
      await client.join(APP_ID, CHANNEL, TOKEN, uid);
      console.log('Joined channel successfully');

      // Create local tracks
      const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
      const videoTrack = await AgoraRTC.createCameraVideoTrack();
      
      console.log('Created local tracks');

      // Publish tracks
      await client.publish([audioTrack, videoTrack]);
      console.log('Published tracks');

      // Play local video
      if (localVideoRef.current) {
        videoTrack.play(localVideoRef.current);
      }

      setLocalVideoTrack(videoTrack);
      setLocalAudioTrack(audioTrack);
      setIsJoined(true);
    } catch (error) {
      console.error('Failed to join call:', error);
      alert(`Failed to join: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const leaveCall = async () => {
    if (!clientRef.current) return;

    try {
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
      
      setIsJoined(false);
      setLocalVideoTrack(null);
      setLocalAudioTrack(null);
      setRemoteUsers([]);
      
      console.log('Left call successfully');
    } catch (error) {
      console.error('Failed to leave call:', error);
    }
  };

  return (
    <div className="p-6 bg-gray-100 min-h-screen">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Agora Video Call Test</h1>
        
        <div className="mb-4">
          <button
            onClick={isJoined ? leaveCall : joinCall}
            className={`px-6 py-2 rounded-lg font-medium ${
              isJoined 
                ? 'bg-red-600 hover:bg-red-700 text-white' 
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {isJoined ? 'Leave Call' : 'Join Call'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Local Video */}
          <div className="bg-white rounded-lg p-4">
            <h3 className="text-lg font-medium mb-2">Local Video</h3>
            <div 
              ref={localVideoRef}
              className="w-full h-64 bg-gray-800 rounded-lg flex items-center justify-center"
            >
              {!isJoined && (
                <span className="text-gray-400">Join call to see local video</span>
              )}
            </div>
          </div>

          {/* Remote Videos */}
          <div className="bg-white rounded-lg p-4">
            <h3 className="text-lg font-medium mb-2">Remote Users ({remoteUsers.length})</h3>
            <div className="space-y-2">
              {remoteUsers.length === 0 ? (
                <div className="w-full h-64 bg-gray-800 rounded-lg flex items-center justify-center">
                  <span className="text-gray-400">No remote users</span>
                </div>
              ) : (
                remoteUsers.map(user => (
                  <div key={user.uid} className="w-full h-64 bg-gray-800 rounded-lg">
                    <div id={`remote-${user.uid}`} className="w-full h-full"></div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 p-4 bg-white rounded-lg">
          <h3 className="text-lg font-medium mb-2">Debug Info</h3>
          <div className="text-sm text-gray-600 space-y-1">
            <p>App ID: {APP_ID}</p>
            <p>Channel: {CHANNEL}</p>
            <p>Status: {isJoined ? 'Connected' : 'Disconnected'}</p>
            <p>Local Video: {localVideoTrack ? 'Active' : 'Inactive'}</p>
            <p>Local Audio: {localAudioTrack ? 'Active' : 'Inactive'}</p>
            <p>Remote Users: {remoteUsers.length}</p>
          </div>
        </div>
      </div>
    </div>
  );
};