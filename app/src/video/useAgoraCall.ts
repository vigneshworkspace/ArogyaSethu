// Agora RTC engine for the video-consult screen (job-4 §Task 7).
//
// Contract with the rest of the app:
//   * The channel is minted SERVER-side (`AppointmentDto.channelName`, i.e.
//     `arogya-appt-{id}`) and passed in. Never derive it client-side from a
//     doctor id — two patients calling one doctor would land in one room and
//     see each other.
//   * App ID, uid and token all come from `POST /api/video/token/`. Nothing
//     Agora-related is hardcoded here, so rotating the project is a server
//     change only.
//   * `ready === false` means there is no engine — the screen must render its
//     static design instead of <RtcSurfaceView>. Two causes: the web bundle
//     (react-native-agora has no web build; metro.config.js maps it to a no-op
//     proxy that React cannot render as a component), or no App ID configured
//     on either the server or in EXPO_PUBLIC_AGORA_APP_ID.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  ChannelProfileType,
  ClientRoleType,
  ConnectionStateType,
  createAgoraRtcEngine,
  type IRtcEngine,
  type IRtcEngineEventHandler,
} from 'react-native-agora';

import { useVideoApi } from '@/api/video';
import { ApiError } from '@/api/types';
import { ENV } from '@/config/env';
import { renewDelayMs, resolveJoinConfig } from './token';

export type CallStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed'
  | 'ended';

export interface AgoraCall {
  /** True once a native engine exists and has been asked to join. */
  ready: boolean;
  status: CallStatus;
  /** Human-readable failure reason, or null. */
  error: string | null;
  /** The one remote participant in a 1:1 consult, or null while waiting. */
  remoteUid: number | null;
  localUid: number;
  micMuted: boolean;
  cameraOff: boolean;
  toggleMic: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
  /** Stop publishing now. Full teardown still happens on unmount. */
  hangUp: () => void;
}

/** Android needs runtime grants; iOS prompts on first capture off the
 *  Info.plist strings declared in app.json. */
async function ensureAndroidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ]);
  return Object.values(result).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
}

export function useAgoraCall(channelName: string | undefined): AgoraCall {
  const { getToken } = useVideoApi();

  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<CallStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [remoteUid, setRemoteUid] = useState<number | null>(null);
  const [localUid, setLocalUid] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const engineRef = useRef<IRtcEngine | null>(null);
  const renewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirrored so the toggles can flip state without depending on it (a dep would
  // give every render a new callback identity and re-run consumers' effects).
  const micMutedRef = useRef(false);
  const cameraOffRef = useRef(false);

  // `getToken` is rebuilt whenever Clerk's getToken changes identity. Holding it
  // in a ref keeps that out of the join effect's deps — otherwise a token
  // refresh would tear the call down and re-join mid-consult.
  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const supported = Platform.OS !== 'web';

  useEffect(() => {
    if (!supported || !channelName) return;

    // Guards every async write. The effect re-runs on channel change, and the
    // previous run's in-flight token fetch / join must not touch state or the
    // engine belonging to the new one.
    let cancelled = false;
    let engine: IRtcEngine | null = null;
    let handler: IRtcEngineEventHandler | null = null;

    const clearRenew = () => {
      if (renewTimer.current) {
        clearTimeout(renewTimer.current);
        renewTimer.current = null;
      }
    };

    /** Fetch a fresh token and push it into the engine. Agora rejects
     *  renewToken() with a stale credential, so every renewal re-mints. */
    const renewNow = async () => {
      if (cancelled || !engine) return;
      try {
        const next = await getTokenRef.current(channelName);
        if (cancelled || !engine) return;
        if (next.token) engine.renewToken(next.token);
        scheduleRenew(next.expireAt);
      } catch (err) {
        // Non-fatal: the call keeps running on the current token until it
        // actually expires, and onError surfaces that to the user.
        console.warn('[agora] token renewal failed', err);
      }
    };

    const scheduleRenew = (expireAt: number) => {
      clearRenew();
      renewTimer.current = setTimeout(() => void renewNow(), renewDelayMs(expireAt, Date.now()));
    };

    void (async () => {
      setStatus('connecting');
      setError(null);
      setRemoteUid(null);

      try {
        if (!(await ensureAndroidPermissions())) {
          throw new Error('Camera and microphone access are required for a video consult.');
        }
        if (cancelled) return;

        const dto = await getTokenRef.current(channelName);
        if (cancelled) return;

        // DEMO_BYPASS serves a canned token that no real Agora project would
        // accept, so never let the env App ID rescue it into a doomed join.
        const config = resolveJoinConfig(dto, ENV.DEMO_BYPASS ? '' : ENV.AGORA_APP_ID);
        if (!config) {
          throw new Error('Video calling is not configured yet — no Agora App ID available.');
        }

        engine = createAgoraRtcEngine();
        engine.initialize({
          appId: config.appId,
          channelProfile: ChannelProfileType.ChannelProfileCommunication,
        });
        engine.enableVideo();

        // Register BEFORE joinChannel: handlers attached afterwards miss events
        // for a peer who is already in the channel.
        handler = {
          onJoinChannelSuccess: (connection) => {
            if (cancelled) return;
            setLocalUid(connection.localUid ?? config.uid);
            setStatus('connected');
          },
          onUserJoined: (_connection, uid) => {
            if (!cancelled) setRemoteUid(uid);
          },
          onUserOffline: (_connection, uid) => {
            // Only clear if it's the peer we're rendering — a stale offline for
            // an older uid must not blank a live remote view.
            if (!cancelled) setRemoteUid((current) => (current === uid ? null : current));
          },
          onConnectionStateChanged: (_connection, state) => {
            if (cancelled) return;
            if (state === ConnectionStateType.ConnectionStateReconnecting) {
              setStatus('reconnecting');
            } else if (state === ConnectionStateType.ConnectionStateConnected) {
              setStatus('connected');
            } else if (state === ConnectionStateType.ConnectionStateFailed) {
              setStatus('failed');
              setError('Connection lost.');
            }
          },
          onTokenPrivilegeWillExpire: () => {
            void renewNow();
          },
          onError: (err, msg) => {
            if (!cancelled) setError(msg || `Agora error ${err}`);
          },
        };
        engine.registerEventHandler(handler);

        // react-native-agora types `token` as string (unlike the web SDK, which
        // takes null). '' is what the native SDK reads as "testing mode".
        engine.joinChannel(config.token ?? '', config.channelName, config.uid, {
          clientRoleType: ClientRoleType.ClientRoleBroadcaster,
          publishMicrophoneTrack: true,
          publishCameraTrack: true,
          autoSubscribeAudio: true,
          autoSubscribeVideo: true,
        });

        engineRef.current = engine;
        micMutedRef.current = false;
        cameraOffRef.current = false;
        setMicMuted(false);
        setCameraOff(false);
        setReady(true);
        scheduleRenew(dto.expireAt);
      } catch (err) {
        if (cancelled) return;
        setStatus('failed');
        setError(
          err instanceof ApiError
            ? err.detail
            : err instanceof Error
              ? err.message
              : 'Could not start the call.',
        );
      }
    })();

    return () => {
      cancelled = true;
      clearRenew();
      // Agora's documented teardown order. Skipping release() leaks the native
      // engine and leaves the camera indicator lit until the process dies.
      if (engine) {
        try {
          engine.leaveChannel();
          if (handler) engine.unregisterEventHandler(handler);
          engine.release();
        } catch (err) {
          console.warn('[agora] teardown failed', err);
        }
      }
      engineRef.current = null;
      setReady(false);
    };
  }, [channelName, supported]);

  const toggleMic = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !micMutedRef.current;
    micMutedRef.current = next;
    engine.muteLocalAudioStream(next);
    setMicMuted(next);
  }, []);

  const toggleCamera = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !cameraOffRef.current;
    cameraOffRef.current = next;
    engine.muteLocalVideoStream(next);
    setCameraOff(next);
  }, []);

  const switchCamera = useCallback(() => {
    engineRef.current?.switchCamera();
  }, []);

  const hangUp = useCallback(() => {
    // leaveChannel() is idempotent, so the unmount teardown calling it again is
    // harmless. Stopping publish here means the peer sees us drop immediately
    // rather than after the navigation animation finishes.
    engineRef.current?.leaveChannel();
    setStatus('ended');
    setRemoteUid(null);
  }, []);

  return {
    ready,
    status,
    error,
    remoteUid,
    localUid,
    micMuted,
    cameraOff,
    toggleMic,
    toggleCamera,
    switchCamera,
    hangUp,
  };
}
