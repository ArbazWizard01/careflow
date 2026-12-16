import type { UserRole } from '@careflow/shared';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}
