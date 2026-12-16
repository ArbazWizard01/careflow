import type { Metadata } from 'next';

const configured = process.env.SITE_URL?.trim();
const origin = configured ? URL.parse(configured) : null;

export const siteUrl =
  origin &&
  ['http:', 'https:'].includes(origin.protocol) &&
  !origin.username &&
  !origin.password
    ? new URL(origin.origin)
    : undefined;

export const privateRobots: Metadata['robots'] = {
  index: false,
  follow: false,
};
export const siteDescription =
  'Discover doctors, manage appointments and access care records with CareFlow, a fictional clinic-management portfolio demonstration.';
