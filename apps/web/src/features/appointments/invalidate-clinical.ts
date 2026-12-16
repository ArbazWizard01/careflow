import type { QueryClient } from '@tanstack/react-query';

import { CLINIC_KEYS } from '@/services/clinic';
import { CLINICAL_KEYS } from '@/services/clinical';

export function invalidateClinical(client: QueryClient) {
  return Promise.all(
    [
      ...Object.values(CLINICAL_KEYS),
      CLINIC_KEYS.slots,
      CLINIC_KEYS.schedule,
      CLINIC_KEYS.overview,
      CLINIC_KEYS.doctors,
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}
