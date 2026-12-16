import { APP_NAME } from '@careflow/shared';
import type { Metadata } from 'next';

import { LandingPage } from '@/features/marketing/landing-page';
import { siteDescription, siteUrl } from '@/lib/site-metadata';

const socialTitle = 'CareFlow · Healthcare, connected around you';
const socialPreview = siteUrl ? new URL('/social-preview', siteUrl) : undefined;

export const metadata: Metadata = {
  title: { absolute: socialTitle },
  description: siteDescription,
  ...(siteUrl && { alternates: { canonical: siteUrl } }),
  openGraph: {
    type: 'website',
    siteName: APP_NAME,
    title: socialTitle,
    description: siteDescription,
    url: siteUrl,
    images: socialPreview
      ? [
          {
            url: socialPreview,
            width: 1200,
            height: 630,
            alt: 'CareFlow clinic management demo',
          },
        ]
      : [],
  },
  twitter: {
    card: 'summary_large_image',
    title: socialTitle,
    description: siteDescription,
    images: socialPreview ? [socialPreview] : [],
  },
};

export default function WelcomePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: APP_NAME,
    description: siteDescription,
    operatingSystem: 'Web browser',
    ...(siteUrl && { url: siteUrl.href }),
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <LandingPage />
    </>
  );
}
