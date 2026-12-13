import { PrismaMariaDb } from '@prisma/adapter-mariadb';

export function createMysqlAdapter(connectionString: string) {
  const url = new URL(connectionString);
  url.searchParams.set('timezone', '+00:00');
  return new PrismaMariaDb(url.toString());
}
