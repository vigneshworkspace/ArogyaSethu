// Type definitions for Agora RTC SDK
declare module 'agora-rtc-sdk-ng' {
  export interface IAgoraRTCClient {
    join(appId: string, channel: string, token: string | null, uid: string | number | null): Promise<void>;
    leave(): Promise<void>;
    publish(tracks: (ICameraVideoTrack | IMicrophoneAudioTrack)[]): Promise<void>;
    subscribe(user: IAgoraRTCRemoteUser, mediaType: 'video' | 'audio'): Promise<void>;
    on(event: string, callback: (...args: any[]) => void): void;
    removeAllListeners(): void;
  }

  export interface IAgoraRTCRemoteUser {
    uid: string | number;
    videoTrack?: IRemoteVideoTrack;
    audioTrack?: IRemoteAudioTrack;
  }

  export interface ICameraVideoTrack {
    play(element: HTMLElement): void;
    stop(): void;
    close(): void;
    setEnabled(enabled: boolean): Promise<void>;
  }

  export interface IMicrophoneAudioTrack {
    play(): void;
    stop(): void;
    close(): void;
    setEnabled(enabled: boolean): Promise<void>;
  }

  export interface IRemoteVideoTrack {
    play(element: HTMLElement): void;
  }

  export interface IRemoteAudioTrack {
    play(): void;
  }

  export default class AgoraRTC {
    static createClient(config: { mode: 'rtc' | 'live'; codec: 'vp8' | 'h264' }): IAgoraRTCClient;
    static createCameraVideoTrack(): Promise<ICameraVideoTrack>;
    static createMicrophoneAudioTrack(): Promise<IMicrophoneAudioTrack>;
  }
}