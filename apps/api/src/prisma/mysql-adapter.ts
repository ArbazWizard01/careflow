import { PrismaMariaDb } from '@prisma/adapter-mariadb';

export function createMysqlAdapter(connectionString: string) {
  const url = new URL(connectionString);
  url.searchParams.set('timezone', '+00:00');
  if (!url.searchParams.has('connectTimeout'))
    url.searchParams.set('connectTimeout', '3000');
  if (!url.searchParams.has('acquireTimeout'))
    url.searchParams.set('acquireTimeout', '5000');
  // Let an idle application release every connection so a hosted database can sleep.
  if (!url.searchParams.has('minimumIdle'))
    url.searchParams.set('minimumIdle', '0');
  if (!url.searchParams.has('idleTimeout'))
    url.searchParams.set('idleTimeout', '60');
  return new PrismaMariaDb(url.toString());
}
