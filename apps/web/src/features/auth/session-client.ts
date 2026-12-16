import {
  USER_ROLES,
  type AuthSession,
  type SessionUser,
} from '@careflow/shared';
import axios, { type InternalAxiosRequestConfig } from 'axios';
import { z } from 'zod';

import {
  authClient,
  secureClient,
  SessionRenewedError,
} from '@/lib/api-client';

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  role: z.enum(USER_ROLES),
  avatarUrl: z.string().nullable(),
  phone: z.string().nullable(),
});
const sessionSchema = z.object({
  accessToken: z.string().min(1),
  user: userSchema,
});

type State =
  | { status: 'initializing' | 'guest' | 'unavailable' }
  | { status: 'authenticated'; user: SessionUser };

type Listener = (state: State) => void;
type RetriableRequest = InternalAxiosRequestConfig & {
  careflowRetried?: boolean;
  careflowOwner?: string;
};

export const INITIAL_SESSION: State = { status: 'initializing' };
let state: State = INITIAL_SESSION;
let accessToken: string | undefined;
let pendingRefresh: Promise<AuthSession> | undefined;
let operationQueue: Promise<unknown> = Promise.resolve();
const listeners = new Set<Listener>();

function publish(next: State, token?: string) {
  accessToken = token;
  state = next;
  for (const listener of listeners) listener(state);
}

export function subscribeToSession(listener: Listener) {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function isSessionOwner(id: string) {
  return state.status === 'authenticated' && state.user.id === id;
}

function serialized<T>(work: () => Promise<T>): Promise<T> {
  const task = operationQueue.then(async () =>
    typeof navigator !== 'undefined' && navigator.locks
      ? await navigator.locks.request('careflow-auth-cookie', work)
      : work(),
  );
  operationQueue = task.catch(() => undefined);
  return task;
}

function unauthorized(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

function applySession(response: unknown) {
  const session = sessionSchema.parse(response);
  publish({ status: 'authenticated', user: session.user }, session.accessToken);
  return session;
}

export function refreshSession() {
  if (!pendingRefresh) {
    pendingRefresh = serialized(async () => {
      try {
        const response = await authClient.post<unknown>('/auth/refresh');
        return applySession(response.data);
      } catch (error) {
        if (unauthorized(error)) publish({ status: 'guest' });
        else if (state.status !== 'authenticated')
          publish({ status: 'unavailable' });
        throw error;
      }
    }).finally(() => {
      pendingRefresh = undefined;
    });
  }
  return pendingRefresh;
}

export function restoreSession() {
  if (state.status === 'guest' || state.status === 'authenticated')
    return Promise.resolve();
  return refreshSession().then(
    () => undefined,
    () => undefined,
  );
}

export function signIn(input: {
  email: string;
  password: string;
  name?: string;
}) {
  return serialized(async () => {
    const response = await authClient.post<unknown>(
      input.name ? '/auth/register' : '/auth/login',
      input,
    );
    return applySession(response.data);
  });
}

export function signOut() {
  return serialized(async () => {
    await authClient.post('/auth/logout');
    publish({ status: 'guest' });
  });
}

export function updateSessionUser(user: SessionUser) {
  if (state.status !== 'authenticated' || state.user.id !== user.id)
    return false;
  publish({ status: 'authenticated', user }, accessToken);
  return true;
}

secureClient.interceptors.request.use((config: RetriableRequest) => {
  if (state.status === 'authenticated' && !config.careflowRetried)
    config.careflowOwner = state.user.id;
  if (accessToken) config.headers.set('Authorization', 'Bearer ' + accessToken);
  return config;
});

secureClient.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error) || !unauthorized(error) || !error.config)
    throw error;
  const original: RetriableRequest = error.config;
  if (
    original.careflowRetried ||
    state.status !== 'authenticated' ||
    state.user.id !== original.careflowOwner
  )
    throw error;
  original.careflowRetried = true;

  const rejected = original.headers.get('Authorization');
  const current = accessToken ? 'Bearer ' + accessToken : undefined;
  if (!current || current === rejected) await refreshSession();
  if (
    !accessToken ||
    original.signal?.aborted ||
    state.status !== 'authenticated' ||
    state.user.id !== original.careflowOwner
  )
    throw error;
  if (
    !['get', 'head', 'options'].includes(original.method?.toLowerCase() ?? '')
  ) {
    throw new SessionRenewedError();
  }
  return secureClient.request(original);
});
