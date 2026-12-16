import type { AppointmentStatus } from './appointments';
import type { SlotStatus } from './clinic';

export type AssistActionType = 'BOOK' | 'RESCHEDULE' | 'CANCEL';
export type AssistPartOfDay = 'ALL' | 'MORNING' | 'AFTERNOON' | 'EVENING';
export type AssistLink =
  | '/patient/doctors'
  | '/patient/appointments'
  | '/patient/history'
  | '/patient/prescriptions'
  | '/patient/profile';
export interface AssistDoctor {
  id: string;
  name: string;
  specialization: string;
  specialtySlug?: string;
  qualification?: string;
  experienceYears?: number;
  consultationFee: string;
  consultationDuration: number;
  avatarUrl: string | null;
  isAvailable?: boolean;
}
export interface AssistAppointment {
  id: string;
  doctorId: string;
  doctor: string;
  timezone: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
}
export interface AssistSlot {
  status?: SlotStatus;
  startAt: string;
  endAt: string;
}
export type AssistBlock =
  | {
      kind: 'doctors';
      items: AssistDoctor[];
      date: string | null;
      period: AssistPartOfDay;
    }
  | {
      kind: 'slots';
      doctor: AssistDoctor;
      timezone: string;
      date: string;
      slots: AssistSlot[];
      appointmentId?: string;
    }
  | {
      kind: 'appointments';
      items: AssistAppointment[];
      intent: 'VIEW' | 'RESCHEDULE' | 'CANCEL';
    }
  | { kind: 'specializations'; names: string[] }
  | { kind: 'link'; href: AssistLink; label: string };
export interface AssistUsage {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
  available: boolean;
  timezone: string;
  today: string;
  maxMessageLength: number;
  emergency: { number: string; region: string } | null;
}
export interface AssistMessage {
  id: string;
  requestId: string;
  role: 'USER' | 'ASSISTANT';
  text: string;
  blocks: AssistBlock[];
  createdAt: string;
}
export interface AssistConversation {
  id: string;
  title: string;
  updatedAt: string;
}
export interface AssistThread extends AssistConversation {
  messages: AssistMessage[];
}
export type AssistActionInput =
  | { type: 'BOOK'; doctorId: string; startAt: string; reason: string }
  | { type: 'RESCHEDULE'; appointmentId: string; startAt: string }
  | { type: 'CANCEL'; appointmentId: string; reason: string };
export interface AssistAction {
  id: string;
  type: AssistActionType;
  state: 'PENDING' | 'EXPIRED' | 'SUCCEEDED';
  createdAt: string;
  expiresAt: string;
  doctor: AssistDoctor;
  timezone: string;
  startAt: string;
  endAt: string;
  reason: string | null;
  result: { appointmentId: string; status: AppointmentStatus } | null;
}
