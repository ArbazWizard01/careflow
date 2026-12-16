export const APPOINTMENT_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const APPOINTMENT_VIEWS = [
  'all',
  'today',
  'upcoming',
  'past',
  'recent',
  'in-consultation',
  'unresolved',
] as const;
export type AppointmentView = (typeof APPOINTMENT_VIEWS)[number];
export type DoctorStatusChange = 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW';

export interface Appointment {
  id: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  reason: string | null;
  cancellationReason: string | null;
  createdAt: string;
  consultationStartedAt: string | null;
  cancelledAt: string | null;
  noShowAt: string | null;
  completedAt: string | null;
  doctor: {
    id: string;
    name: string;
    avatarUrl: string | null;
    specialization: string;
  };
  patient: { name: string; avatarUrl: string | null };
  timezone: string;
}

export interface AppointmentFilters {
  page?: number;
  limit?: number;
  search?: string;
  doctorId?: string;
  status?: AppointmentStatus;
  view?: AppointmentView;
  from?: string;
  to?: string;
}

export interface NewAppointment {
  doctorId: string;
  startAt: string;
  reason: string;
}

export interface Medication {
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string | null;
}

export interface ConsultationDraft {
  symptoms: string;
  diagnosis: string;
  clinicalNotes?: string | null;
  treatmentPlan: string | null;
  followUpDate: string | null;
  prescription: { instructions: string | null; items: Medication[] } | null;
}

export interface Consultation extends Omit<ConsultationDraft, 'prescription'> {
  id: string;
  finalized: boolean;
  prescription: {
    id: string;
    instructions: string | null;
    items: Medication[];
    issuedAt: string | null;
  } | null;
}

export interface MedicalRecord {
  appointment: Appointment;
  consultation: Consultation;
}

export interface FinalizedPrescription {
  id: string;
  appointment: Appointment;
  issuedAt: string;
  instructions: string | null;
  items: Medication[];
}

export type DashboardCounts =
  | {
      role: 'PATIENT';
      upcoming: number;
      activeConsultations: number;
      completed: number;
      prescriptions: number;
    }
  | {
      role: 'DOCTOR';
      today: number;
      pending: number;
      activeConsultations: number;
      completed: number;
    }
  | {
      role: 'ADMIN';
      patients: number;
      doctors: number;
      total: number;
      today: number;
      pending: number;
      completed: number;
      cancelled: number;
    };
