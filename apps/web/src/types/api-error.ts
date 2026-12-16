import axios from 'axios';
import type { ApiErrorResponse } from '@careflow/shared';
import { SessionRenewedError } from '@/lib/api-client';

const HTTP_MESSAGES: Partial<Record<number, string>> = {
  400: 'Check the information you entered and try again.',
  401: 'Sign in again or check your credentials.',
  403: 'This request is not permitted. Check the CareFlow site address.',
  404: 'The requested CareFlow endpoint or record could not be found.',
  409: 'This request conflicts with an existing record.',
  429: 'Too many attempts. Wait a minute and try again.',
  502: 'The CareFlow API did not respond to the web server.',
  503: 'CareFlow is temporarily unavailable. Try again shortly.',
  504: 'The CareFlow API took too long to respond.',
};

export function isTemporaryRequestError(error: unknown) {
  return (
    axios.isAxiosError(error) &&
    !axios.isCancel(error) &&
    (!error.response || [500, 502, 503, 504].includes(error.response.status))
  );
}

export function getApiError(
  error: unknown,
): Pick<ApiErrorResponse, 'message'> & { statusCode?: number } {
  if (error instanceof SessionRenewedError) {
    return { message: 'Your session was renewed. Submit your changes again.' };
  }
  if (!axios.isAxiosError<Partial<ApiErrorResponse>>(error)) {
    return { message: 'Something went wrong. Please try again.' };
  }
  if (!error.response) {
    return {
      message:
        error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'
          ? 'CareFlow did not respond in time. Check that the API is running and try again.'
          : 'Could not connect to the CareFlow API. Check the connection and try again.',
    };
  }
  const { status: statusCode, data } = error.response;
  return {
    statusCode,
    message:
      data?.statusCode === statusCode && typeof data.message === 'string'
        ? data.message
        : (HTTP_MESSAGES[statusCode] ??
          (statusCode >= 500
            ? 'CareFlow could not complete the request. Try again shortly.'
            : 'The request could not be completed.')),
  };
}
