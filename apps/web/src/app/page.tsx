import { APP_NAME } from '@careflow/shared';

import { HealthStatus } from '@/features/health/health-status';

export default function WelcomePage() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-16 sm:px-8 sm:py-24">
      <div className="max-w-xl">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Welcome to {APP_NAME}
        </h1>
        <p className="mt-4 max-w-md text-base leading-7 text-muted-foreground">
          A clinic management demo for patient appointments, doctor schedules,
          and care records. All demo identities and data are fictional.
        </p>
        <HealthStatus />
      </div>
    </main>
  );
}
