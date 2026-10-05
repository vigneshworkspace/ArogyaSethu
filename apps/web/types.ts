// FIX: Implemented full type definitions based on usage in other files.
export enum UserRole {
  Doctor = 'doctor',
  Patient = 'patient',
  Pharmacy = 'pharmacy',
  Admin = 'admin',
}

// Provider verification lifecycle — string values shared verbatim with the
// Django backend (see docs/superpowers/specs provider-verification contract).
// `unsubmitted` is frontend-derived (no profile yet); the rest are stored.
export type VerificationStatus =
  | 'unsubmitted'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  initials: string;
  email?: string;
  // Only meaningful for doctor/pharmacy; null for patient/admin.
  verificationStatus?: VerificationStatus | null;
  // Clerk user id (`sub`) surfaced by GET /api/auth/me/ — identity lives in
  // Clerk while role/verification stay in Django.
  clerkId?: string;
}

// Row shape returned by GET /api/admin/verifications/ (camelCase).
export interface VerificationItem {
  id: number | string;
  kind: 'doctor' | 'pharmacy';
  userName: string;
  userEmail: string;
  credentialNumber: string;
  verificationStatus: VerificationStatus;
  submittedAt: string | null;
}

// Full provider application — GET /api/providers/me/ and the admin detail
// endpoint. Doctor and pharmacy share this shape (fields are role-specific).
export interface ProviderApplication {
  kind: 'doctor' | 'pharmacy' | null;
  verificationStatus: VerificationStatus;
  reviewNote?: string;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  credentialNumber?: string;
  credentialDocUrl?: string | null;
  idProofDocUrl?: string | null;

  // Doctor fields
  speciality?: string;
  hospitalName?: string;
  qualification?: string;
  registrationCouncil?: string;

  // Pharmacy fields
  name?: string;
  address?: string;
  pincode?: string;
  phone?: string;

  // Shared / admin-detail extras
  city?: string;
  id?: number | string;
  userName?: string;
  userEmail?: string;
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
    // Clinic coordinates (null when not geocoded) — drives the map + "near me".
    latitude?: number | null;
    longitude?: number | null;
    status: DoctorStatus;
}


export enum View {
  // Doctor/Admin
  Dashboard = 'dashboard',
  Patients = 'patients',
  Consultations = 'consultations',
  Search = 'search',

  // Admin — provider verification
  AdminVerifications = 'admin-verifications',
  AdminVerificationDetail = 'admin-verification-detail',

  // Patient
  PatientDashboard = 'patient-dashboard',
  MedChat = 'medchat',
  SymptomChecker = 'symptom-checker',
  FindDoctor = 'find-doctor',
  HealthRecords = 'health-records',
  CompleteProfile = 'complete-profile',
  PainLocator = 'pain-locator',

  // Doctor — patient-reported pain (3D locator submissions)
  PainReports = 'pain-reports',

  // Doctor — prescription composer (live pharmacy stock)
  Prescribe = 'prescribe',

  // Pharmacy
  PharmacyDashboard = 'pharmacy-dashboard',
  Inventory = 'inventory',
  PrescriptionQueue = 'prescription-queue',
  Billing = 'billing',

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
  [View.AdminVerifications]: 'Verifications',
  [View.AdminVerificationDetail]: 'Verification Detail',
  [View.PatientDashboard]: 'Dashboard',
  [View.MedChat]: 'MedChat AI',
  [View.SymptomChecker]: 'Symptom Checker',
  [View.FindDoctor]: 'Find a Doctor',
  [View.HealthRecords]: 'Health Records',
  [View.CompleteProfile]: 'Complete Your Profile',
  [View.PainLocator]: 'Pain Locator',
  [View.PainReports]: 'Pain Reports',
  [View.Prescribe]: 'Prescribe',
  [View.PharmacyDashboard]: 'Dashboard',
  [View.Inventory]: 'Inventory',
  [View.PrescriptionQueue]: 'Prescription Queue',
  [View.Billing]: 'Billing',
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
