export const DEMO_PASSWORD_MIN_LENGTH = 8;
export const BCRYPT_PASSWORD_MAX_BYTES = 72;

export function isBcryptPassword(value: string) {
  return (
    !value.includes('\0') &&
    new TextEncoder().encode(value).length <= BCRYPT_PASSWORD_MAX_BYTES
  );
}

export const DEMO_ACCOUNT_EMAILS = {
  PATIENT: 'patient1@careflow.example',
  DOCTOR: 'doctor1@careflow.example',
  ADMIN: 'admin@careflow.example',
} as const;
