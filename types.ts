// FIX: Implemented full type definitions based on usage in other files.
export enum UserRole {
  Doctor = 'doctor',
  Patient = 'patient',
  Pharmacy = 'pharmacy',
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  initials: string;
}

export interface Patient {
  id: string;
  name: string;
  mrn: string;
  age: number;
  gender: string;
  location: string;
  phone: string;
  email: string;
}

export enum ConsultationStatus {
  Completed = 'completed',
  Planned = 'planned',
  InProgress = 'in-progress',
}

export interface Consultation {
  id: string;
  title: string;
  patientName: string;
  patientId: string;
  doctor: string;
  date: string;
  time: string;
  room: string;
  status: ConsultationStatus;
  complaint: string;
  notes?: string;
}

export interface InventoryItem {
    id: string;
    name: string;
    brand: string;
    category: string;
    quantity: number;
    price: number;
    lowStockThreshold: number;
}

export enum DoctorStatus {
  Free = 'free',
  Busy = 'busy',
  Unavailable = 'unavailable',
}

export interface Doctor {
    id: string;
    name: string;
    speciality: string;
    hospitalName: string;
    city: string;
    status: DoctorStatus;
}


export enum View {
  // Doctor/Admin
  Dashboard = 'dashboard',
  Patients = 'patients',
  Consultations = 'consultations',
  Search = 'search',
  
  // Patient
  PatientDashboard = 'patient-dashboard',
  MedChat = 'medchat',
  SymptomChecker = 'symptom-checker',
  FindDoctor = 'find-doctor',
  HealthRecords = 'health-records',

  // Pharmacy
  PharmacyDashboard = 'pharmacy-dashboard',
  Inventory = 'inventory',
  PrescriptionQueue = 'prescription-queue',

  // AI Risk Screener (ML models)
  RiskScreener = 'risk-screener',

  // Video Calling
  VideoCall = 'video-call',
  VideoCallTest = 'test-video',

  // Common
  Profile = 'profile',
  Settings = 'settings',
}

// Display labels for every View — single source of truth shared by the
// Sidebar nav tree and the Topbar breadcrumb (no more drifting copies).
export const VIEW_LABELS: Record<View, string> = {
  [View.Dashboard]: 'Dashboard',
  [View.Patients]: 'Patients',
  [View.Consultations]: 'Consultations',
  [View.Search]: 'Search',
  [View.PatientDashboard]: 'Dashboard',
  [View.MedChat]: 'MedChat AI',
  [View.SymptomChecker]: 'Symptom Checker',
  [View.FindDoctor]: 'Find a Doctor',
  [View.HealthRecords]: 'Health Records',
  [View.PharmacyDashboard]: 'Dashboard',
  [View.Inventory]: 'Inventory',
  [View.PrescriptionQueue]: 'Prescription Queue',
  [View.RiskScreener]: 'AI Risk Screener',
  [View.VideoCall]: 'Video Consultation',
  [View.VideoCallTest]: 'Video Call Test',
  [View.Profile]: 'Profile',
  [View.Settings]: 'Settings',
};

export enum PublicView {
  Home = 'home',
  Features = 'features',
  About = 'about',
  ForPatients = 'for-patients',
  Contact = 'contact',
}

// Agora RTC SDK Type Definitions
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

export interface QueueUser {
  id: string;
  name: string;
  role: 'doctor' | 'patient';
  timestamp: number;
}

export interface CallState {
  isInCall: boolean;
  isConnected: boolean;
  localVideoTrack: ICameraVideoTrack | null;
  localAudioTrack: IMicrophoneAudioTrack | null;
  remoteUsers: IAgoraRTCRemoteUser[];
  isVideoEnabled: boolean;
  isAudioEnabled: boolean;
}

export interface VideoCallNotification {
  id: string;
  type: 'incoming-call';
  fromUser: {
    name: string;
    role: 'doctor' | 'patient';
  };
  // RTM userId of the caller — used to publish the accept/decline response back.
  callerId: string;
  timestamp: number;
  channelName: string;
}

export type Notification = VideoCallNotification;
