export type Role = 'Patient' | 'Family' | 'Provider' | 'Coordinator';
export type ProviderStatus = 'PendingReview' | 'Observed' | 'Approved' | 'Rejected';
export type VisitStatus = 'PendingAssignment' | 'PendingAcceptance' | 'Confirmed' | 'Done' | 'Cancelled';
export type RequestStatus = 'PendingAssignment' | 'PendingAcceptance' | 'Confirmed' | 'Done' | 'Cancelled';
export type SessionStatus = 'Pending' | 'Requested' | 'Scheduled' | 'Done' | 'Cancelled';
export type SlotStatus = 'Free' | 'Reserved' | 'Occupied';

export interface Persona {
  id: string;
  displayName: string;
  subtitle: string;
  role: Role;
  providerStatus: ProviderStatus | null;
}

export interface Me {
  id: string;
  displayName: string;
  subtitle: string;
  role: Role;
  patientId: string | null;
  familyMemberId: string | null;
  providerId: string | null;
  provider: { status: ProviderStatus; canConfirmPlans: boolean; services: string[]; fullName: string } | null;
}

export interface Catalog {
  districts: string[];
  services: string[];
  requiredDocuments: string[];
  blocks: { start: string; end: string }[];
  today: string;
}

export interface PatientOption {
  id: string;
  fullName: string;
  district: string;
  age: number;
  planStatus?: 'Draft' | 'Confirmed' | null;
  authorization?: {
    id: string;
    status: 'Active' | 'Revoked';
    relationship: string;
    canViewPlan: boolean;
    canViewHistory: boolean;
    canRequestServices: boolean;
    revokedAt: string | null;
  };
}

export interface VisitChange {
  id: string;
  visitId: string;
  type: 'Reschedule' | 'Replacement';
  status: 'PendingConfirmation' | 'Confirmed' | 'Rejected';
  reason: string;
  createdBy: string;
  originalDate: string;
  originalStart: string;
  originalProviderName: string | null;
  proposedDate: string;
  proposedStart: string;
  newProviderId: string | null;
  newProviderName: string | null;
  rejectReason: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface VisitSummary {
  id: string;
  code: string;
  requestId: string;
  patientId: string;
  patientName: string | null;
  serviceType: string;
  activityName: string;
  address: string;
  district: string;
  providerId: string | null;
  providerName: string | null;
  date: string;
  start: string;
  end: string;
  status: VisitStatus;
  requiresReplacement: boolean;
  absenceReason: string | null;
  pendingChange: VisitChange | null;
  awaitingMe: boolean;
}

export interface ProblemDetails {
  status: number;
  title: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export interface CandidateSlot {
  id: string;
  date: string;
  start: string;
  end: string;
  preferred: boolean;
}

export interface Candidates {
  service: string;
  district: string;
  date: string;
  preferredStart: string;
  eligible: {
    id: string;
    fullName: string;
    specialty: string;
    services: string[];
    districts: string[];
    visitFee: number;
    matchesPreferred: boolean;
    slots: CandidateSlot[];
  }[];
  ineligible: { id: string; fullName: string; status: ProviderStatus; reason: string }[];
}
