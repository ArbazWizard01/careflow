import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-metadata';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/patient',
        '/doctor',
        '/admin',
        '/login',
        '/register',
        '/api/',
      ],
    },
    ...(siteUrl && { sitemap: new URL('/sitemap.xml', siteUrl).href }),
  };
}
