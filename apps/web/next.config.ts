import type { NextConfig } from 'next';

function isHttpsOrigin(value: string | undefined) {
  const url = value ? URL.parse(value) : null;
  return url?.protocol === 'https:' && url.origin === value;
}

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  async rewrites() {
    const target = process.env.API_PROXY_TARGET;
    if (
      process.env.VERCEL_ENV === 'production' &&
      (!isHttpsOrigin(target) ||
        !isHttpsOrigin(process.env.SITE_URL) ||
        process.env.NEXT_PUBLIC_API_URL !== '/api/v1')
    ) {
      throw new Error(
        'Set NEXT_PUBLIC_API_URL=/api/v1 and configure HTTPS origins for API_PROXY_TARGET and SITE_URL.',
      );
    }
    if (!target) return [];
    const origin = new URL(target);
    if (
      !['http:', 'https:'].includes(origin.protocol) ||
      origin.origin !== target
    ) {
      throw new Error(
        'API_PROXY_TARGET must be the NestJS service origin without a path.',
      );
    }
    return [
      {
        source: '/api/v1/:path*',
        destination: origin.origin + '/api/v1/:path*',
      },
    ];
  },
  transpilePackages: ['@careflow/shared'],
};

export default config;
