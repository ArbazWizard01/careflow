'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CalendarDays,
  Check,
  Clock,
  Menu,
  Stethoscope,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

const links = [
  ['Product', '#product'],
  ['Features', '#features'],
  ['How it works', '#how-it-works'],
  ['FAQ', '#faq'],
];

export function LandingLinks({ mobile = false }: { mobile?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!mobile)
    return (
      <nav
        aria-label="Product"
        className="hidden items-center gap-7 text-sm text-muted-foreground md:flex"
      >
        {links.map(([label, href]) => (
          <a key={href} className="hover:text-primary" href={href}>
            {label}
          </a>
        ))}
      </nav>
    );
  return (
    <div className="md:hidden">
      <Button
        variant="outline"
        size="icon"
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="public-menu"
        onClick={() => setOpen(!open)}
      >
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </Button>
      {open && (
        <nav
          id="public-menu"
          aria-label="Mobile product"
          className="absolute inset-x-0 top-full grid gap-1 border-t border-b bg-card p-4 shadow-lg"
        >
          {links.map(([label, href]) => (
            <a
              key={href}
              className="rounded-md px-3 py-2 text-sm hover:bg-secondary"
              href={href}
              onClick={() => setOpen(false)}
            >
              {label}
            </a>
          ))}
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link href="/register">
              Get started <ArrowRight aria-hidden />
            </Link>
          </Button>
        </nav>
      )}
    </div>
  );
}

const scenarios = [
  {
    name: 'Find a doctor',
    question: 'What kind of doctor might I see for a knee concern?',
    answer:
      'Orthopedics focuses on bones and joints. A general physician can help assess your concern and guide you to a specialty if needed.',
    card: 'doctor',
    follow: 'See appointment times',
    next: 2,
  },
  {
    name: 'Medical referrals',
    question: 'What is a referral?',
    answer:
      'A referral is a request from one clinician for another clinician or service to assess or support your care. Ask the clinic whether its booking process requires one.',
    card: '',
    follow: 'Explore clinic specialties',
    next: 3,
  },
  {
    name: 'Availability',
    question: 'What does a doctor’s schedule look like?',
    answer:
      'The schedule shows open, booked and unavailable times. Choose an open slot to review it before submitting any request.',
    card: 'slots',
    follow: 'Prepare for a consultation',
    next: 5,
  },
  {
    name: 'Clinic specialties',
    question: 'How are General Medicine and Orthopedics different?',
    answer:
      'General physicians assess a wide range of concerns. Orthopedics focuses on the bones, joints and related structures.',
    card: '',
    follow: 'Find a suitable doctor',
    next: 0,
  },
  {
    name: 'Medical records',
    question: 'Where can I see my care records?',
    answer:
      'Medical History in your patient workspace shows finalized records for your own visits. Prescription records have a separate view.',
    card: '',
    follow: 'Understand a referral',
    next: 1,
  },
  {
    name: 'Visit preparation',
    question: 'What can I bring to a consultation?',
    answer:
      'It can help to write down your questions and follow any instructions the clinic provided. Keep personal records out of this demo chat.',
    card: '',
    follow: 'Go to medical records',
    next: 4,
  },
  {
    name: 'Health education',
    question: 'What does preventive care mean?',
    answer:
      'Preventive care focuses on maintaining health and identifying concerns early. A qualified clinician can explain which services fit your situation.',
    card: '',
    follow: 'Understand a referral',
    next: 1,
  },
] as const;

export function AssistDemo() {
  const [selected, setSelected] = useState(0);
  const [stage, setStage] = useState<'answer' | 'question' | 'thinking'>(
    'answer',
  );
  const log = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const demo = scenarios[selected];

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const region = log.current;
    if (region) region.scrollTop = region.scrollHeight;
  }, [stage, selected]);

  function run(index: number) {
    timers.current.forEach(clearTimeout);
    setSelected(index);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStage('answer');
      return;
    }
    setStage('question');
    timers.current = [
      window.setTimeout(() => setStage('thinking'), 220),
      window.setTimeout(() => setStage('answer'), 940),
    ];
  }

  return (
    <div className="overflow-hidden rounded-3xl border bg-card text-foreground shadow-lg">
      <div className="flex items-center gap-3 border-b px-4 py-3 sm:px-5">
        <span className="grid size-10 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Bot className="size-5" aria-hidden />
        </span>
        <div>
          <p className="font-semibold">CareAssist</p>
          <p className="text-xs text-muted-foreground">
            AI assistant · Sample conversations
          </p>
        </div>
      </div>
      <div
        className="flex max-h-26 flex-wrap gap-1.5 overflow-y-auto overscroll-contain border-b bg-background px-3 py-3 sm:max-h-none sm:px-5"
        aria-label="Example conversations"
      >
        {scenarios.map(({ name }, index) => (
          <Button
            key={name}
            type="button"
            size="sm"
            variant={index === selected ? 'default' : 'outline'}
            aria-pressed={index === selected}
            onClick={() => run(index)}
          >
            {name}
          </Button>
        ))}
      </div>
      <div
        ref={log}
        role="log"
        aria-label="Sample CareAssist messages"
        tabIndex={0}
        className="h-72 space-y-3 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
      >
        <p
          key={demo.name}
          className="landing-pop ml-auto w-fit max-w-11/12 rounded-2xl rounded-br-sm bg-secondary px-3 py-2.5 text-sm"
        >
          {demo.question}
        </p>
        {stage === 'thinking' && (
          <div
            role="status"
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            <Bot className="size-4" aria-hidden />
            <span className="demo-typing" aria-hidden>
              <i />
              <i />
              <i />
            </span>{' '}
            CareAssist is responding
          </div>
        )}
        {stage === 'answer' && (
          <div className="landing-pop mr-auto max-w-11/12 space-y-3">
            <div className="flex items-start gap-2">
              <Bot className="mt-2 size-4 shrink-0 text-primary" aria-hidden />
              <p className="rounded-2xl rounded-tl-sm border px-3 py-2.5 text-sm leading-6">
                {demo.answer}
              </p>
            </div>
            {demo.card === 'doctor' && (
              <article className="ml-6 flex items-start gap-2 rounded-xl border bg-background p-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                  <Stethoscope className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">Example orthopedic clinician</p>
                  <p className="text-xs text-muted-foreground">
                    Orthopedics · 30-minute consultation
                  </p>
                </div>
              </article>
            )}
            {demo.card === 'slots' && (
              <div className="ml-6 flex flex-wrap gap-2 rounded-xl border bg-background p-3 text-xs">
                <span className="rounded-md bg-secondary px-2 py-1">
                  9:30 AM · Available
                </span>
                <span className="rounded-md bg-destructive/10 px-2 py-1 text-destructive line-through">
                  10:00 AM · Booked
                </span>
              </div>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="ml-6 max-w-[calc(100%-1.5rem)] whitespace-normal"
              onClick={() => run(demo.next)}
            >
              {demo.follow}
              <ArrowRight aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

const examples = [
  {
    day: 'Mon',
    date: '14 Sep',
    times: ['9:30 AM', '10:00 AM', '11:00 AM'],
    booked: 1,
  },
  {
    day: 'Tue',
    date: '15 Sep',
    times: ['10:30 AM', '11:00 AM', '2:30 PM'],
    booked: 2,
  },
  {
    day: 'Wed',
    date: '16 Sep',
    times: ['9:00 AM', '11:30 AM', '3:00 PM'],
    booked: 0,
  },
];

export function BookingDemo() {
  const [day, setDay] = useState(0);
  const [selected, setSelected] = useState('');
  const [review, setReview] = useState(false);
  const example = examples[day];
  return (
    <div className="min-w-0 overflow-hidden rounded-3xl border bg-card text-foreground shadow-xl">
      <header className="flex items-center gap-3 border-b p-4 sm:px-6">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
          <CalendarDays className="size-5" aria-hidden />
        </span>
        <div>
          <h3 className="text-sm font-semibold">Choose an appointment</h3>
          <p className="text-xs text-muted-foreground">
            Interactive sample schedule
          </p>
        </div>
      </header>
      <div className="space-y-4 p-4 sm:p-6">
        <div className="grid grid-cols-3 gap-2" aria-label="Sample dates">
          {examples.map(({ day: label, date }, index) => (
            <Button
              key={date}
              size="sm"
              className="h-auto flex-col gap-0.5 px-2 py-2"
              type="button"
              variant={day === index ? 'default' : 'outline'}
              aria-pressed={day === index}
              onClick={() => {
                setDay(index);
                setSelected('');
                setReview(false);
              }}
            >
              <span>{label}</span>
              <span className="text-xs font-normal">{date}</span>
            </Button>
          ))}
        </div>
        <div
          className="landing-pop flex flex-wrap gap-2"
          key={example.date}
          aria-label="Sample times"
        >
          {example.times.map((time, index) => (
            <Button
              key={time}
              type="button"
              size="sm"
              variant={selected === time ? 'default' : 'outline'}
              disabled={index === example.booked}
              aria-label={index === example.booked ? time + ' booked' : time}
              aria-pressed={
                index === example.booked ? undefined : selected === time
              }
              className={
                index === example.booked
                  ? 'border-destructive/20 bg-destructive/10 text-destructive line-through'
                  : ''
              }
              onClick={() => {
                setSelected(time);
                setReview(false);
              }}
            >
              <Clock aria-hidden />
              {time}
            </Button>
          ))}
        </div>
        <div className="grid min-h-21 content-center rounded-xl bg-secondary p-3">
          {review ? (
            <div className="landing-pop flex gap-2 text-sm" role="status">
              <Check className="size-4 shrink-0 text-primary" aria-hidden />
              <p>
                <strong>
                  {example.date} at {selected}
                </strong>
                <br />
                In your workspace, the next step is explicit confirmation. This
                sample creates no appointment.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{selected || 'Select an available time'}</span>
              <Button
                size="sm"
                disabled={!selected}
                onClick={() => setReview(true)}
              >
                Review time <ArrowRight aria-hidden />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
