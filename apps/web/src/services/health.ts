import type { HealthResponse } from '@careflow/shared';

import { apiClient } from '@/lib/api-client';

export async function getHealth(signal?: AbortSignal) {
  const { data } = await apiClient.get<HealthResponse>('/health', { signal });
  return data;
}
