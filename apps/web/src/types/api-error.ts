import axios from 'axios';
import type { ApiErrorResponse } from '@careflow/shared';

export function getApiError(error: unknown): Pick<
  ApiErrorResponse,
  'message'
> & {
  statusCode?: number;
} {
  if (axios.isAxiosError<Partial<ApiErrorResponse>>(error)) {
    const statusCode = error.response?.status;
    const message = error.response?.data?.message;
    return {
      statusCode,
      message:
        typeof message === 'string'
          ? message
          : 'Unable to reach CareFlow right now.',
    };
  }

  return { message: 'Something went wrong. Please try again.' };
}
