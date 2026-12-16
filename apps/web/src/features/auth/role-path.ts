import type { UserRole } from '@careflow/shared';

export const ROLE_HOME: Record<UserRole, string> = {
  PATIENT: '/patient',
  DOCTOR: '/doctor',
  ADMIN: '/admin',
};
