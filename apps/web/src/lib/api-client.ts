import axios from 'axios';

const config = {
  baseURL:
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    (process.env.NODE_ENV === 'production'
      ? '/api/v1'
      : 'http://localhost:4000/api/v1'),
  timeout: 10_000,
  headers: { Accept: 'application/json' },
};

export function avatarSource(url: string | null) {
  if (!url) return undefined;
  if (/^\/users\/avatars\/[0-9a-f-]{36}$/i.test(url))
    return config.baseURL.replace(/\/$/, '') + url;
  return /^https?:\/\//i.test(url) ? url : undefined;
}

export const apiClient = axios.create(config);
export const secureClient = axios.create(config);
export const authClient = axios.create({ ...config, withCredentials: true });

export class SessionRenewedError extends Error {}
