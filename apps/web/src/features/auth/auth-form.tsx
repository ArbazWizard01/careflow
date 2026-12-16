'use client';
import {
  DEMO_ACCOUNT_EMAILS,
  DEMO_PASSWORD_MIN_LENGTH,
  isBcryptPassword,
} from '@careflow/shared';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Eye, EyeOff, HeartPulse } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ContentLoading, RequestProblem } from '@/components/shared/feedback';
import { TextField } from '@/components/shared/form-fields';
import { ThemeMenu } from '@/components/shared/theme-menu';
import { useAuth } from './auth-provider';
import { ROLE_HOME } from './role-path';

const showPatientDemo =
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const registering = mode === 'register';
  const { session, signIn, retry } = useAuth();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const schema = z
    .object({
      name: z.string().trim().max(120),
      email: z
        .string()
        .trim()
        .pipe(z.email({ error: 'Enter a valid email address.' }))
        .transform((value) => value.toLowerCase()),
      password: z
        .string()
        .min(1, 'Enter your password.')
        .refine(
          isBcryptPassword,
          'Use a password of at most 72 UTF-8 bytes without null characters.',
        )
        .refine(
          (value) =>
            !registering ||
            Array.from(value).length >= DEMO_PASSWORD_MIN_LENGTH,
          'Use at least 8 characters.',
        ),
    })
    .refine((values) => !registering || values.name.length >= 2, {
      path: ['name'],
      error: 'Enter your name.',
    });
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const password = useWatch({ control, name: 'password' });
  const passwordLength = Array.from(password ?? '').length;

  useEffect(() => {
    if (session.status === 'authenticated')
      router.replace(ROLE_HOME[session.user.role]);
  }, [router, session]);

  async function submit(values: z.output<typeof schema>) {
    clearErrors('root');
    try {
      const payload = registering
        ? values
        : { email: values.email, password: values.password };
      const result = await signIn(payload);
      toast.success(
        registering ? 'Your patient account is ready' : 'Signed in',
      );
      router.replace(ROLE_HOME[result.user.role]);
    } catch (error) {
      const { getApiError } = await import('@/types/api-error');
      setError('root', { message: getApiError(error).message });
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-7xl grid-rows-[auto_1fr] px-5 sm:px-8">
      <header className="flex items-center justify-between gap-3 py-5">
        <Link
          className="flex items-center gap-2.5 font-semibold tracking-tight"
          href="/"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <HeartPulse className="size-4" aria-hidden />
          </span>{' '}
          CareFlow
        </Link>
        <ThemeMenu />
      </header>
      <div className="grid items-center gap-8 pb-6 md:grid-cols-[1fr_1fr] lg:gap-16">
        <aside className="relative isolate hidden h-[clamp(22rem,64dvh,33rem)] overflow-hidden rounded-[2rem] bg-[#103d40] px-8 pb-8 text-white md:flex md:flex-col md:justify-end lg:px-10">
          <Image
            fill
            src="/illustrations/welcoming-clinic.webp"
            alt=""
            loading="eager"
            sizes="(min-width: 1280px) 600px, (min-width: 768px) 51vw, 1px"
            className="-z-20 object-cover object-[60%_34%]"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#08282e] via-[#08282e]/65 to-transparent" />
          <h2 className="max-w-sm text-4xl font-semibold tracking-tight lg:text-5xl">
            Your care, easier to manage.
          </h2>
          <p className="mt-4 max-w-xs text-sm leading-6 text-white/85">
            Find a clinician, choose a time and keep your appointments and
            records together.
          </p>
        </aside>
        <section className="mx-auto w-full max-w-md rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
          <Link
            href="/"
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Back to homepage
          </Link>
          {session.status === 'initializing' ||
          session.status === 'authenticated' ? (
            <ContentLoading />
          ) : (
            <>
              <h1 className="text-3xl font-semibold tracking-tight">
                {registering
                  ? 'Create a patient account'
                  : 'Sign in to CareFlow'}
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {registering
                  ? 'Use fictional details for this demo.'
                  : 'Enter your email and password to continue.'}
              </p>
              {session.status === 'unavailable' && (
                <div className="mt-5">
                  <RequestProblem
                    message="We could not check your existing session."
                    retry={() => {
                      void retry();
                    }}
                  />
                </div>
              )}
              {!registering && showPatientDemo && (
                <div
                  className="mt-4 flex flex-wrap gap-2"
                  aria-label="Demo sign-in"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isSubmitting}
                    onClick={() => {
                      setValue('email', DEMO_ACCOUNT_EMAILS.PATIENT, {
                        shouldValidate: true,
                      });
                      clearErrors('root');
                    }}
                  >
                    Use demo patient email
                  </Button>
                </div>
              )}
              <form
                className="mt-6 space-y-4"
                onSubmit={handleSubmit(submit)}
                noValidate
              >
                {registering && (
                  <TextField
                    id="name"
                    label="Full name"
                    autoComplete="name"
                    error={errors.name?.message}
                    {...register('name')}
                  />
                )}
                <TextField
                  id="email"
                  label="Email"
                  type="email"
                  autoComplete="email"
                  error={errors.email?.message}
                  {...register('email')}
                />
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      className="pr-12"
                      type={visible ? 'text' : 'password'}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={
                        errors.password
                          ? 'password-error'
                          : registering
                            ? 'password-guidance'
                            : undefined
                      }
                      autoComplete={
                        registering ? 'new-password' : 'current-password'
                      }
                      {...register('password')}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 size-9"
                      onClick={() => setVisible(!visible)}
                      aria-label={visible ? 'Hide password' : 'Show password'}
                    >
                      {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    </Button>
                  </div>
                  {registering && !errors.password && (
                    <p
                      id="password-guidance"
                      className="text-xs text-muted-foreground"
                      aria-live="polite"
                    >
                      {passwordLength < 8
                        ? 'Use at least 8 characters.'
                        : passwordLength < 12
                          ? 'Minimum length met. A longer passphrase is harder to guess.'
                          : 'Length is good. Use a unique passphrase for this account.'}
                    </p>
                  )}
                  {errors.password && (
                    <p id="password-error" className="text-xs text-destructive">
                      {errors.password.message}
                    </p>
                  )}
                </div>
                {errors.root?.message && (
                  <RequestProblem message={errors.root.message} />
                )}
                <Button
                  type="submit"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? 'Please wait…'
                    : registering
                      ? 'Create account'
                      : 'Sign in'}
                </Button>
              </form>
              <p className="mt-6 text-sm text-muted-foreground">
                {registering ? 'Already registered?' : 'New to CareFlow?'}{' '}
                <Link
                  className="font-medium text-primary underline-offset-4 hover:underline"
                  href={registering ? '/login' : '/register'}
                >
                  {registering ? 'Sign in' : 'Create a patient account'}
                </Link>
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
