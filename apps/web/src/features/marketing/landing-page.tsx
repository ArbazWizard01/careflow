import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  HeartHandshake,
  HeartPulse,
  LayoutGrid,
  LockKeyhole,
  Pill,
  Search,
  ShieldCheck,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ThemeMenu } from '@/components/shared/theme-menu';
import { AssistDemo, BookingDemo, LandingLinks } from './landing-interactions';

const capabilities: {
  title: string;
  description: string;
  icon: LucideIcon;
  artwork?: string;
}[] = [
  {
    title: 'Find the right care team',
    description:
      'Browse the clinic directory by specialty, read a clinician’s profile and see when they’re available.',
    icon: Search,
    artwork: 'team',
  },
  {
    title: 'Make time for care',
    description:
      'See available and booked times, then submit an appointment request you can track.',
    icon: CalendarDays,
    artwork: 'appointments',
  },
  {
    title: 'Ask CareAssist',
    description:
      'Explore general healthcare terms and find your way to the right place in the clinic.',
    icon: HeartHandshake,
    artwork: 'careassist',
  },
  {
    title: 'Revisit your medical history',
    description:
      'Find finalized appointment records and care summaries in one place.',
    icon: ClipboardList,
  },
  {
    title: 'Keep prescriptions together',
    description:
      'Review your finalized prescription records and print them when needed.',
    icon: Pill,
  },
  {
    title: 'Plan doctor availability',
    description: 'Manage clinical working hours and planned time away.',
    icon: Clock,
  },
  {
    title: 'Run the clinic workspace',
    description:
      'Manage doctor profiles, specialties and appointment activity.',
    icon: LayoutGrid,
  },
];

const journey = [
  [
    'Create an account',
    'Open a patient workspace using fictional information.',
  ],
  [
    'Discover a doctor',
    'Explore the directory and choose a relevant specialty.',
  ],
  [
    'Choose a time',
    'Review the clinic’s scheduled times and confirm your request.',
  ],
  [
    'Manage your care',
    'Track appointments and revisit finalized care records.',
  ],
];

const faqs = [
  [
    'How do I book an appointment?',
    'Create a patient account, choose a doctor, select an available clinic time and confirm your appointment request. You can track its status in your workspace.',
  ],
  [
    'Why is a scheduled time unavailable?',
    'A time may already be booked, may have passed, or may be blocked by the clinic schedule. The availability grid shows the difference.',
  ],
  [
    'What can CareAssist help with?',
    'CareAssist explains general terms, helps find a specialty in the clinic directory and shows available times. It does not diagnose, prescribe or confirm appointments on your behalf.',
  ],
  [
    'Can a doctor or administrator register here?',
    'Public registration creates a patient account. Doctor and administrator access is managed separately.',
  ],
  [
    'Can I enter real health information?',
    'Use fictional names and information. CareFlow is a portfolio demonstration and is unsuitable for real patient care.',
  ],
];

function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex shrink-0 items-center gap-2.5 font-semibold tracking-tight"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
        <HeartPulse className="size-5" aria-hidden />
      </span>
      CareFlow
    </Link>
  );
}

function SectionIntro({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="max-w-2xl">
      <p className="mb-3 text-xs font-semibold tracking-[.16em] text-primary uppercase">
        {label}
      </p>
      <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
        {title}
      </h2>
      {children && (
        <div className="mt-4 max-w-xl text-base leading-7 text-muted-foreground">
          {children}
        </div>
      )}
    </div>
  );
}

function Interface({
  role = 'patient',
  compact = false,
}: {
  role?: 'patient' | 'doctor' | 'admin';
  compact?: boolean;
}) {
  const content = {
    patient: {
      title: 'Patient overview',
      sub: 'Your clinic activity',
      icon: CalendarCheck,
      entries: [
        ['Upcoming appointments', 'Review your next visit'],
        ['Medical history', 'Finalized care records'],
        ['Prescriptions', 'View prescription records'],
      ],
    },
    doctor: {
      title: 'Doctor workspace',
      sub: 'Your clinic schedule',
      icon: Stethoscope,
      entries: [
        ['Appointments today', 'Open the patient queue'],
        ['Working hours', 'Manage weekly availability'],
        ['Clinical workflow', 'Review consultation drafts'],
      ],
    },
    admin: {
      title: 'Clinic overview',
      sub: 'Clinic operations',
      icon: LayoutGrid,
      entries: [
        ['Appointment activity', 'Review status and date'],
        ['Doctor profiles', 'Manage directory entries'],
        ['Specializations', 'Organize the clinic directory'],
      ],
    },
  }[role];
  const Icon = content.icon;
  return (
    <div className="min-w-0 rounded-2xl border bg-card text-foreground shadow-xl">
      <div className="flex items-center gap-2 border-b px-4 py-3 sm:px-5">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="text-sm font-semibold">{content.title}</span>
      </div>
      <div className="p-3 sm:p-5">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          {content.sub}
        </p>
        <ul className="space-y-2">
          {(compact ? content.entries.slice(0, 2) : content.entries).map(
            ([label, detail]) => (
              <li
                key={label}
                className="flex min-w-0 items-center gap-2 rounded-lg border p-2.5 sm:p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium sm:text-sm">{label}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
                    {detail}
                  </p>
                </div>
                <ChevronDown
                  className="ml-auto size-3 shrink-0 -rotate-90 text-muted-foreground"
                  aria-hidden
                />
              </li>
            ),
          )}
        </ul>
      </div>
    </div>
  );
}

const workspaces = [
  {
    role: 'patient' as const,
    label: 'For patients',
    title: 'Plan your visit. Keep the record.',
    description:
      'Start with the doctor directory, keep track of upcoming appointments and return to your finalized records when you need them.',
    artwork: 'doctor',
  },
  {
    role: 'doctor' as const,
    label: 'For doctors',
    title: 'A clearer view of the clinic day.',
    description:
      'Set working periods, review the patient queue and manage consultation drafts from the same workspace.',
    artwork: 'team',
  },
  {
    role: 'admin' as const,
    label: 'For administrators',
    title: 'Keep clinic operations in view.',
    description:
      'Maintain doctor profiles and specialties. Review booking, rescheduling and cancellation activity across the clinic.',
    artwork: 'clinic',
  },
];

export function LandingPage() {
  return (
    <div className="landing-page">
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-7">
          <Brand />
          <LandingLinks />
          <div className="flex shrink-0 items-center gap-2">
            <ThemeMenu />
            <Button variant="ghost" className="hidden sm:inline-flex" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button className="hidden md:inline-flex" asChild>
              <Link href="/register">Get started</Link>
            </Button>
            <LandingLinks mobile />
          </div>
        </div>
      </header>
      <main id="content">
        <section className="landing-hero relative isolate overflow-hidden border-b">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-16 lg:py-16">
            <div className="hero-copy min-w-0">
              <p className="mb-4 text-xs font-semibold tracking-[.16em] text-primary uppercase">
                A shared workspace for clinic care
              </p>
              <h1 className="max-w-xl text-[clamp(2.125rem,4.8vw,4.5rem)] leading-[1.04] font-semibold tracking-[-.055em] text-balance">
                Healthcare, connected around you.
              </h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
                Discover doctors, manage appointments and access your care
                records from one place.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button size="lg" asChild>
                  <Link href="/register">
                    Get started <ArrowRight aria-hidden />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <a href="#product">Explore the platform</a>
                </Button>
              </div>
            </div>
            <div className="landing-enter landing-stagger relative min-w-0 rounded-3xl border border-white/25 bg-card/60 p-2 shadow-xl sm:p-3">
              <div className="hero-photograph relative aspect-5/4 overflow-hidden rounded-2xl sm:aspect-4/3">
                <Image
                  fill
                  priority
                  src="/illustrations/welcoming-clinic.webp"
                  alt="Illustrative photograph of a clinician and patient smiling during a conversation"
                  sizes="(min-width: 1280px) 620px, (min-width: 1024px) 52vw, 94vw"
                  className="object-cover object-[center_43%]"
                />
              </div>
              <div className="landing-preview relative z-10 mt-2 ml-auto w-full min-w-0 sm:mt-3 lg:absolute lg:-bottom-5 lg:right-6 lg:mt-0 lg:w-[52%]">
                <Interface compact />
              </div>
            </div>
          </div>
        </section>
        <section id="product" className="landing-section scroll-mt-20">
          <div
            id="features"
            className="landing-section-transition scroll-mt-20"
          >
            <SectionIntro
              label="Features"
              title="Tools for every part of the visit."
            />
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {capabilities.map(
                ({ title, description, icon: Icon, artwork }, index) => (
                  <article
                    key={title}
                    className={
                      index < 2
                        ? 'landing-card overflow-hidden rounded-2xl border bg-card p-5 lg:col-span-2'
                        : index === 2
                          ? 'landing-card overflow-hidden rounded-2xl border bg-secondary p-5 sm:col-span-2 lg:col-span-4'
                          : 'landing-card rounded-2xl border bg-card p-5'
                    }
                  >
                    <div className="flex h-full min-w-0 items-center gap-2 sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <Icon
                          className="mb-3 size-5 text-primary"
                          aria-hidden
                        />
                        <h3 className="text-lg font-semibold tracking-tight sm:text-xl">
                          {title}
                        </h3>
                        <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                          {description}
                        </p>
                      </div>
                      {artwork && (
                        <Image
                          src={'/illustrations/' + artwork + '.svg'}
                          alt=""
                          width={240}
                          height={156}
                          className="h-auto w-20 shrink-0 sm:w-32"
                        />
                      )}
                    </div>
                  </article>
                ),
              )}
            </div>
          </div>
        </section>
        <WorkspaceStory />
        <section
          id="booking"
          className="landing-section grid scroll-mt-20 items-center gap-8 md:grid-cols-[.8fr_1.2fr] md:gap-14"
        >
          <div className="landing-section-transition">
            <SectionIntro
              label="Appointments"
              title="A schedule you can read at a glance."
            >
              Availability, booked times and blocked periods stay in view.
              Choose an opening and review it before submitting a request.
            </SectionIntro>
          </div>
          <BookingDemo />
        </section>
        <section
          id="careassist"
          className="landing-section grid scroll-mt-20 items-center gap-8 md:grid-cols-[.75fr_1.25fr] md:gap-12"
        >
          <SectionIntro label="CareAssist" title="Find your next step.">
            <p>
              Ask a general question, explore the clinic directory, or check
              what times are available.
            </p>
          </SectionIntro>
          <AssistDemo />
        </section>
        <section
          id="records"
          className="landing-section grid scroll-mt-20 items-center gap-8 md:grid-cols-2"
        >
          <div className="rounded-3xl border bg-card p-4 shadow-sm sm:p-7">
            <div className="mb-4 flex items-center gap-2 border-b pb-3 font-semibold">
              <ClipboardList className="size-5 text-primary" aria-hidden /> My
              care records
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-secondary p-4">
                <h3 className="text-sm font-semibold">Medical history</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Find finalized notes and visit summaries.
                </p>
              </div>
              <div className="rounded-2xl border p-4">
                <h3 className="text-sm font-semibold">Prescriptions</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  View instructions and print a finalized record.
                </p>
              </div>
            </div>
          </div>
          <SectionIntro
            label="After the visit"
            title="Return to the records that matter."
          >
            Finalized notes and prescriptions stay connected to the patient’s
            appointment and are available in the signed-in workspace.
          </SectionIntro>
        </section>
        <section
          id="how-it-works"
          className="landing-section scroll-mt-20 border-t"
        >
          <SectionIntro
            label="How it works"
            title="From finding a doctor to managing your visit."
          />
          <ol className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {journey.map(([title, description], index) => (
              <li
                key={title}
                className="relative border-t border-primary/30 pt-4"
              >
                <span className="mb-3 grid size-8 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section id="privacy" className="scroll-mt-20 border-y bg-card">
          <div className="landing-section grid gap-8 md:grid-cols-2">
            <SectionIntro
              label="Privacy and responsible AI"
              title="Clear boundaries for every role."
            >
              Patients, clinicians and clinic teams see different information
              based on their role.
            </SectionIntro>
            <div className="space-y-4">
              {(
                [
                  [
                    'Role-based access',
                    'Signed-in patients can see their own records. Clinical and operational views have separate access rules.',
                    LockKeyhole,
                  ],
                  [
                    'Deliberate confirmations',
                    'CareAssist can show available times. The patient must review and explicitly confirm any proposed appointment change.',
                    ShieldCheck,
                  ],
                  [
                    'General information only',
                    'CareAssist offers navigation and general education. Speak with a qualified clinician for individualized medical advice.',
                    Check,
                  ],
                ] as const
              ).map(([title, text, Icon]) => (
                <div key={title} className="flex gap-3">
                  <Icon
                    className="mt-0.5 size-5 shrink-0 text-primary"
                    aria-hidden
                  />
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      {text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section
          id="faq"
          className="landing-section grid scroll-mt-20 items-start gap-8 md:grid-cols-[.6fr_1.4fr]"
        >
          <SectionIntro label="FAQ" title="A few things to know." />
          <div className="divide-y rounded-2xl border bg-card px-4 sm:px-6">
            {faqs.map(([question, answer]) => (
              <details className="faq-disclosure group py-4" key={question}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold sm:text-base">
                  {question}
                  <ChevronDown
                    className="size-4 shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </section>
        <section className="landing-section pt-0">
          <div className="landing-cta relative isolate overflow-hidden rounded-3xl px-6 py-10 text-white sm:px-12 sm:py-16">
            <Image
              src="/illustrations/clinic.svg"
              alt=""
              width={240}
              height={156}
              className="absolute right-6 bottom-5 -z-10 hidden w-1/3 opacity-65 md:block"
            />
            <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
              Explore your CareFlow workspace.
            </h2>
            <p className="mt-3 max-w-lg leading-7 text-white/80">
              Open a patient account to explore booking and care records with
              fictional information.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild variant="secondary">
                <Link href="/register">
                  Get started <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="bg-white/5 text-white hover:bg-white/15 hover:text-white"
              >
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t bg-card">
        <div className="mx-auto grid max-w-7xl gap-7 px-5 pt-10 pb-6 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Brand />
            <p className="mt-3 max-w-xs text-sm leading-6 text-muted-foreground">
              A connected workspace for clinic appointments, care records and
              the people who manage them.
            </p>
          </div>
          {[
            [
              'Product',
              [
                ['Platform', '#product'],
                ['Features', '#features'],
                ['How it works', '#how-it-works'],
              ],
            ],
            [
              'Capabilities',
              [
                ['Booking', '#booking'],
                ['CareAssist', '#careassist'],
                ['Medical records', '#records'],
                ['Clinic administration', '#administration'],
              ],
            ],
            [
              'Resources',
              [
                ['Access control', '#privacy'],
                ['FAQ', '#faq'],
                ['Sign in', '/login'],
              ],
            ],
          ].map(([label, links]) => (
            <nav
              key={label as string}
              aria-label={label as string}
              className="space-y-2 text-sm"
            >
              <p className="font-semibold">{label}</p>
              {(links as string[][]).map(([text, href]) => (
                <a
                  key={href}
                  className="block text-muted-foreground hover:text-primary hover:underline"
                  href={href}
                >
                  {text}
                </a>
              ))}
            </nav>
          ))}
          <p className="border-t pt-4 text-xs text-muted-foreground sm:col-span-full">
            © {new Date().getUTCFullYear()} CareFlow. A portfolio project with
            fictional data. Do not use it for real patient care.
          </p>
        </div>
      </footer>
    </div>
  );
}

function WorkspaceStory() {
  return (
    <section aria-label="Clinic workspaces" className="border-y bg-card">
      <div className="landing-section workspace-story">
        <div className="min-w-0">
          {workspaces.map(({ role, label, title, description, artwork }) => (
            <section
              key={role}
              id={role === 'admin' ? 'administration' : undefined}
              data-workspace={role}
              className="workspace-chapter grid scroll-mt-20 items-center gap-8 border-b py-10 first:pt-0 last:border-b-0 last:pb-0 md:grid-cols-2"
            >
              <div>
                <Image
                  src={'/illustrations/' + artwork + '.svg'}
                  alt=""
                  width={240}
                  height={156}
                  className="mb-4 h-auto w-28 sm:w-36"
                />
                <SectionIntro label={label} title={title}>
                  {description}
                </SectionIntro>
              </div>
              <div className="workspace-inline min-w-0 rounded-3xl bg-secondary p-3 sm:p-7">
                <Interface role={role} />
              </div>
            </section>
          ))}
        </div>
        <div className="workspace-stage" aria-hidden="true">
          <div className="workspace-panels min-w-0 rounded-3xl bg-secondary p-7">
            {workspaces.map(({ role }) => (
              <div className="workspace-panel" data-workspace={role} key={role}>
                <Interface role={role} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
