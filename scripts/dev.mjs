import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

import { validateEnvironment } from '../apps/api/src/config/environment.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const WEB_PORT = 3000;
const STARTUP_LOCK_PORT = 43147;
const require = createRequire(import.meta.url);
let child;
let stopping = false;

function readEnv(path) {
  try {
    return parseEnv(readFileSync(new URL(path, import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Could not read ${path}.`);
    return {};
  }
}

function listen(port, host) {
  const server = createServer((socket) => socket.destroy());
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port, host, exclusive: true }, () => resolve(server));
  });
}

function run(command, args, { quiet = false, env = process.env } = {}) {
  if (stopping) throw new Error('Startup interrupted.');
  return new Promise((resolve, reject) => {
    const process = spawn(command, args, {
      cwd: ROOT,
      env,
      stdio: quiet ? 'ignore' : 'inherit',
    });
    child = process;
    process.once('error', reject);
    process.once('close', (code) => {
      child = undefined;
      resolve(code);
    });
  });
}

function portOwner(port) {
  if (process.platform === 'win32') {
    const rows = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], {
      encoding: 'utf8',
      timeout: 3000,
    }).stdout;
    const pids = new Set();
    for (const row of rows?.split('\n') ?? []) {
      const [, local, remote, , pid] = row.trim().split(/\s+/);
      if (
        local?.endsWith(':' + port) &&
        /:0$/.test(remote) &&
        /^\d+$/.test(pid)
      )
        pids.add(pid);
    }
    return [...pids]
      .map((pid) => {
        const info = spawnSync(
          'tasklist.exe',
          ['/FI', 'PID eq ' + pid, '/FO', 'CSV', '/NH'],
          { encoding: 'utf8', timeout: 3000 },
        ).stdout;
        const name = info?.match(/^"([^"]+)"/)?.[1];
        return name ? `${name} (PID ${pid})` : `PID ${pid}`;
      })
      .join(', ');
  }
  const result = spawnSync('lsof', ['-nP', '-iTCP:' + port, '-sTCP:LISTEN'], {
    encoding: 'utf8',
    timeout: 3000,
  });
  if (result.stdout?.trim()) return '\n' + result.stdout.trim();
  const sockets = spawnSync('ss', ['-ltnp', 'sport', '=', ':' + port], {
    encoding: 'utf8',
    timeout: 3000,
  }).stdout?.trim();
  return sockets || 'owner unavailable to this process';
}

async function checkPort(port) {
  try {
    const server = await listen(port);
    await new Promise((resolve) => server.close(resolve));
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    const fix =
      port === WEB_PORT
        ? 'Stop the existing listener from its own terminal.'
        : 'Stop the existing listener from its own terminal or choose another API PORT and update the web API URL.';
    throw new Error(`Port ${port} is occupied. ${portOwner(port)}. ${fix}`);
  }
}

function validateLocalSettings(compose) {
  const api = validateEnvironment({
    ...readEnv('../apps/api/.env'),
    ...process.env,
  });
  if (api.NODE_ENV !== 'development')
    throw new Error('Set NODE_ENV=development for local startup.');
  if (api.PORT === WEB_PORT || api.PORT === STARTUP_LOCK_PORT)
    throw new Error('Choose a different API PORT.');
  const database = new URL(api.DATABASE_URL);
  const local = ['localhost', '127.0.0.1', '[::1]'];
  if (!local.includes(database.hostname))
    throw new Error('Set DATABASE_URL to a local MySQL instance for pnpm dev.');

  const web = {
    ...readEnv('../apps/web/.env'),
    ...readEnv('../apps/web/.env.development'),
    ...readEnv('../apps/web/.env.local'),
    ...readEnv('../apps/web/.env.development.local'),
    ...process.env,
  };
  const target = web.API_PROXY_TARGET?.trim();
  const publicUrl =
    web.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:4000/api/v1';
  const endpoints = local.map(
    (host) => new URL(`http://${host}:${api.PORT}`).origin,
  );
  if (
    (target && !endpoints.includes(target)) ||
    (publicUrl === '/api/v1'
      ? !target
      : !endpoints.some((url) => publicUrl === url + '/api/v1'))
  )
    throw new Error(
      'Point NEXT_PUBLIC_API_URL at the local API and include /api/v1. For a same-origin proxy, also set API_PROXY_TARGET to the local API origin.',
    );
  const browserHost =
    publicUrl === '/api/v1' ? 'localhost' : new URL(publicUrl).hostname;
  if (!api.FRONTEND_ORIGIN.includes(`http://${browserHost}:3000`))
    throw new Error(`Add http://${browserHost}:3000 to FRONTEND_ORIGIN.`);

  if (compose) {
    const mysql = { ...readEnv('../.env'), ...process.env };
    const port = Number(mysql.MYSQL_HOST_PORT || '3306');
    if (
      !mysql.MYSQL_PASSWORD ||
      !mysql.MYSQL_ROOT_PASSWORD ||
      mysql.MYSQL_PASSWORD === mysql.MYSQL_ROOT_PASSWORD
    )
      throw new Error(
        'Set distinct MYSQL_PASSWORD and MYSQL_ROOT_PASSWORD in the root .env.',
      );
    if (
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      port === WEB_PORT ||
      port === STARTUP_LOCK_PORT ||
      port === api.PORT ||
      !local.slice(0, 2).includes(database.hostname) ||
      Number(database.port || 3306) !== port ||
      decodeURIComponent(database.username) !==
        (mysql.MYSQL_USER || 'careflow') ||
      decodeURIComponent(database.pathname.slice(1)) !==
        (mysql.MYSQL_DATABASE || 'careflow')
    )
      throw new Error(
        'Match the API DATABASE_URL host port, user and database to the root MySQL settings. Use a separate MySQL port.',
      );
  }
  return api;
}

async function ensureDockerMysql() {
  const instruction =
    'Start Docker Desktop with Linux containers and wait for its engine, or start Docker Engine on Linux. Then run pnpm dev again.';
  const docker = spawnSync(
    'docker',
    ['info', '--format', '{{.ServerVersion}}'],
    {
      stdio: 'ignore',
      timeout: 10_000,
      cwd: ROOT,
    },
  );
  if (docker.error?.code === 'ENOENT')
    throw new Error(
      'Docker CLI was not found. Install Docker Desktop or Docker Engine with Compose, or use pnpm dev --external-db for an existing local MySQL server.',
    );
  if (docker.status !== 0)
    throw new Error('Docker engine is unavailable. ' + instruction);
  if (await run('docker', ['compose', 'version'], { quiet: true }))
    throw new Error('Install the Docker Compose plugin and try again.');

  console.log('Waiting for the local MySQL container to become healthy...');
  if (
    await run('docker', [
      'compose',
      'up',
      '-d',
      '--no-recreate',
      '--wait',
      '--wait-timeout',
      '150',
      'mysql',
    ])
  )
    throw new Error(
      'MySQL could not become healthy. Check docker compose ps and docker compose logs mysql, and verify the existing volume credentials and host port.',
    );
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--external-db'))
    throw new Error('Usage: pnpm dev [--external-db]');
  const lock = await listen(STARTUP_LOCK_PORT, '127.0.0.1').catch((error) => {
    if (error.code === 'EADDRINUSE')
      throw new Error(
        `A CareFlow startup is already active or port ${STARTUP_LOCK_PORT} is occupied. ${portOwner(STARTUP_LOCK_PORT)}.`,
      );
    throw error;
  });
  try {
    const compose = args.length === 0;
    const api = validateLocalSettings(compose);
    await checkPort(WEB_PORT);
    await checkPort(api.PORT);
    if (compose) await ensureDockerMysql();

    const pnpm = process.env.npm_execpath;
    if (!pnpm) throw new Error('Run this command through pnpm dev.');
    console.log(
      compose
        ? 'Applying checked-in local migrations...'
        : 'Checking the local MySQL schema...',
    );
    const env = { ...process.env, DATABASE_URL: api.DATABASE_URL };
    const migrationArgs = compose
      ? ['db:deploy']
      : ['--filter', '@careflow/api', 'exec', 'prisma', 'migrate', 'status'];
    const pnpmCommand = /\.(?:c|m)?js$/i.test(pnpm) ? process.execPath : pnpm;
    if (pnpmCommand === process.execPath) migrationArgs.unshift(pnpm);
    if (await run(pnpmCommand, migrationArgs, { quiet: true, env }))
      throw new Error(
        'The API could not connect to MySQL or verify its schema. Verify DATABASE_URL and use pnpm db:deploy to inspect and apply pending migrations.',
      );
    const code = await run(
      process.execPath,
      [require.resolve('turbo/bin/turbo'), 'run', 'dev'],
      { env: { ...env, PORT: String(api.PORT), NODE_ENV: 'development' } },
    );
    process.exitCode = stopping ? 0 : (code ?? 1);
  } finally {
    lock.close();
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
    // Windows console interrupts also reach the foreground children.
    if (process.platform !== 'win32') child?.kill(signal);
  });
}

main().catch((error) => {
  if (!stopping) {
    console.error('CareFlow startup: ' + error.message);
    process.exitCode = 1;
  }
});
