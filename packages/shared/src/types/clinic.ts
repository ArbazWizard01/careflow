export const USER_ROLES = ['PATIENT', 'DOCTOR', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  avatarUrl: string | null;
}

export interface AuthSession {
  accessToken: string;
  user: SessionUser;
}

export interface Specialization {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface DoctorDetails {
  id: string;
  name: string;
  avatarUrl: string | null;
  qualification: string;
  experienceYears: number;
  biography: string;
  consultationFee: string;
  consultationDuration: number;
  isAvailable: boolean;
  specialization: Specialization;
}

export interface AdminDoctor extends DoctorDetails {
  email: string;
  phone: string | null;
  isActive: boolean;
}

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface WorkingPeriod {
  id: string;
  dayOfWeek: number;
  startTime: number;
  endTime: number;
  isActive: boolean;
}

export interface TimeOff {
  id: string;
  startAt: string;
  endAt: string;
  reason: string | null;
}

export interface DoctorSchedule {
  timezone: string;
  consultationDuration: number;
  isAvailable: boolean;
  workingPeriods: WorkingPeriod[];
  timeOff: TimeOff[];
}

export const SLOT_STATUSES = [
  'AVAILABLE',
  'BOOKED',
  'PAST',
  'UNAVAILABLE',
] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];
export interface ScheduledSlot {
  startAt: string;
  endAt: string;
  status: SlotStatus;
}

export interface SlotList {
  timezone: string;
  startsOn: string;
  days: number;
  slots: { startAt: string; endAt: string }[];
  scheduledSlots: ScheduledSlot[];
}

export interface SelfProfile extends SessionUser {
  patientProfile: {
    dateOfBirth: string | null;
    gender: string | null;
    bloodGroup: string | null;
    address: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
  } | null;
  doctorProfile: Pick<
    DoctorDetails,
    | 'id'
    | 'qualification'
    | 'experienceYears'
    | 'biography'
    | 'consultationFee'
    | 'specialization'
  > | null;
}

export interface AdminOverview {
  activeDoctors: number;
  patients: number;
  specializations: number;
  upcomingAppointments: number;
}
