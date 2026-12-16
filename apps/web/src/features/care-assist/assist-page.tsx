'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  ArrowDown,
  Copy,
  History,
  HeartHandshake,
  LifeBuoy,
  Maximize2,
  MessageCirclePlus,
  Minus,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { ConfirmAction } from '@/components/shared/confirm-action';
import { ContentLoading, RequestProblem } from '@/components/shared/feedback';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { formatClinicDate } from '@/lib/clinic-format';
import { getApiError } from '@/types/api-error';
import { ASSIST_KEYS, careAssist } from '@/services/care-assist';
import { StructuredBlock } from './action-card';
import { AssistantMarkdown } from './message-markdown';
import { useAuth } from '@/features/auth/auth-provider';
import { isSessionOwner } from '@/features/auth/session-client';
import {
  beginExchange,
  finishExchange,
  getOutbox,
  isSending,
  pendingExchanges,
  removeExchange,
  saveExchange,
  subscribeOutbox,
  visibleExchange,
  type PendingExchange,
} from './outbox';

const prompts = [
  'Find an available doctor',
  'Book an appointment',
  'Show my upcoming appointments',
  'Reschedule my appointment',
  'Explain what a referral means',
];
const manual = [
  { href: '/patient/doctors', label: 'Find doctors' },
  { href: '/patient/appointments', label: 'My appointments' },
];
const ACTIVE_CONVERSATION_KEY = 'careflow.care-assist.active-conversation';
const ACTIVE_CONVERSATION_EVENT = 'careflow:active-conversation-change';

function subscribeActiveConversation(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(ACTIVE_CONVERSATION_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(ACTIVE_CONVERSATION_EVENT, onChange);
  };
}

function getActiveConversation() {
  return window.localStorage.getItem(ACTIVE_CONVERSATION_KEY) ?? '';
}

function saveActiveConversation(id: string) {
  if (id) window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, id);
  else window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
  window.dispatchEvent(new Event(ACTIVE_CONVERSATION_EVENT));
}

export function AssistPage({
  compact = false,
  onClose,
  onMinimize,
}: {
  compact?: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
}) {
  const client = useQueryClient();
  const { session } = useAuth();
  const owner = session.status === 'authenticated' ? session.user.id : '';
  const outbox = useSyncExternalStore(
    subscribeOutbox,
    () => getOutbox(owner),
    () => '[]',
  );
  const sending = useSyncExternalStore(
    subscribeOutbox,
    () => isSending(owner),
    () => false,
  );
  const selectedConversation = useSyncExternalStore(
    subscribeActiveConversation,
    getActiveConversation,
    () => '',
  );
  const [draft, setDraft] = useState('');
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<unknown>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; title: string }>();
  const [showBottom, setShowBottom] = useState(false);
  const submitted = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const nearEnd = useRef(true);
  const composer = useRef<HTMLTextAreaElement>(null);

  const status = useQuery({
    queryKey: ASSIST_KEYS.usage,
    queryFn: ({ signal }) => careAssist.usage(signal),
    refetchInterval: 60_000,
  });
  const threads = useQuery({
    queryKey: ASSIST_KEYS.threads,
    queryFn: ({ signal }) => careAssist.threads(signal),
  });
  const active =
    selectedConversation &&
    threads.data?.some(({ id }) => id === selectedConversation)
      ? selectedConversation
      : (threads.data?.[0]?.id ?? '');
  const thread = useQuery({
    queryKey: ASSIST_KEYS.thread(active),
    queryFn: ({ signal }) => careAssist.thread(active, signal),
    enabled: !!active,
  });
  const send = useMutation({
    mutationFn: (payload: { id: string; requestId: string; text: string }) =>
      careAssist.send(payload.id, payload.requestId, payload.text),
  });
  const rename = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      careAssist.rename(id, title),
    onSuccess: (saved) => {
      client.setQueryData(ASSIST_KEYS.threads, (current: typeof threads.data) =>
        current?.map((thread) => (thread.id === saved.id ? saved : thread)),
      );
      void client.invalidateQueries({ queryKey: ASSIST_KEYS.thread(saved.id) });
      void client.invalidateQueries({
        queryKey: ASSIST_KEYS.threads,
        exact: true,
      });
      setEditing(undefined);
    },
  });
  const pending = visibleExchange(
    pendingExchanges(outbox),
    active,
    thread.data?.messages.flatMap(({ requestId }) =>
      requestId ? [requestId] : [],
    ) ?? [],
  );
  const busy = starting || send.isPending || sending;
  const usage = status.data;
  const length = Array.from(draft).length;
  const max = usage?.maxMessageLength ?? 2000;
  const canSend =
    usage &&
    usage.remaining > 0 &&
    length > 0 &&
    length <= max &&
    draft.trim().length > 0 &&
    !busy;

  useEffect(() => {
    if (!nearEnd.current || !scroller.current) return;
    scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [active, thread.data?.messages.length, pending?.id, pending?.error, busy]);

  useEffect(() => {
    if (!thread.data) return;
    for (const exchange of pendingExchanges(outbox)) {
      if (
        exchange.conversation === thread.data.id &&
        thread.data.messages.some(({ requestId }) => requestId === exchange.id)
      ) {
        removeExchange(owner, exchange.id);
      }
    }
  }, [outbox, owner, thread.data]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const resize = () =>
      root.style.setProperty('--chat-viewport-height', viewport.height + 'px');
    resize();
    viewport.addEventListener('resize', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      root.style.removeProperty('--chat-viewport-height');
    };
  }, []);

  async function createAndSelectConversation() {
    const created = await careAssist.create();
    if (!isSessionOwner(owner)) return created.id;
    client.setQueryData(ASSIST_KEYS.threads, (current: typeof threads.data) => [
      created,
      ...(current ?? []),
    ]);
    saveActiveConversation(created.id);
    void client.invalidateQueries({
      queryKey: ASSIST_KEYS.threads,
      exact: true,
    });
    return created.id;
  }

  async function newConversation() {
    if (submitted.current) return;
    submitted.current = true;
    setStarting(true);
    setProblem(undefined);
    try {
      await createAndSelectConversation();
      nearEnd.current = true;
      composer.current?.focus();
    } catch (error) {
      setProblem(error);
    } finally {
      submitted.current = false;
      setStarting(false);
    }
  }

  function select(id: string) {
    nearEnd.current = true;
    setProblem(undefined);
    saveActiveConversation(id);
    setHistoryOpen(false);
  }

  async function deleteConversation(id: string) {
    await careAssist.remove(id);
    for (const item of pendingExchanges(getOutbox(owner))) {
      if (item.conversation === id) removeExchange(owner, item.id);
    }
    const remaining = threads.data?.filter((thread) => thread.id !== id) ?? [];
    client.setQueryData(ASSIST_KEYS.threads, remaining);
    if (active === id) {
      saveActiveConversation(remaining[0]?.id ?? '');
    }
    void client.invalidateQueries({ queryKey: ASSIST_KEYS.threads });
    void client.invalidateQueries({ queryKey: ASSIST_KEYS.thread(id) });
  }

  async function submit(retry?: PendingExchange) {
    if ((!retry && !canSend) || submitted.current || !beginExchange(owner))
      return;
    setProblem(undefined);
    const exchange = retry
      ? { ...retry, error: undefined }
      : {
          id: crypto.randomUUID(),
          conversation: active,
          text: draft.trim(),
          sentAt: Date.now(),
        };
    nearEnd.current = true;
    saveExchange(owner, exchange);
    setDraft('');
    try {
      const id = exchange.conversation || (await createAndSelectConversation());
      if (!isSessionOwner(owner)) return;
      exchange.conversation = id;
      saveExchange(owner, exchange);
      const result = await send.mutateAsync({
        id,
        requestId: exchange.id,
        text: exchange.text,
      });
      if (!isSessionOwner(owner)) return;
      client.setQueryData(ASSIST_KEYS.usage, result.usage);
      client.setQueryData<NonNullable<typeof thread.data>>(
        ASSIST_KEYS.thread(id),
        (current) => {
          const messages = [...(current?.messages ?? [])];
          for (const message of result.messages)
            if (!messages.some(({ id: known }) => known === message.id))
              messages.push(message);
          return {
            id,
            title: current?.title ?? 'CareAssist conversation',
            updatedAt: new Date().toISOString(),
            messages,
          };
        },
      );
      void client.invalidateQueries({ queryKey: ASSIST_KEYS.thread(id) });
      void client.invalidateQueries({
        queryKey: ASSIST_KEYS.threads,
        exact: true,
      });
      removeExchange(owner, exchange.id);
    } catch (error) {
      if (isSessionOwner(owner)) {
        saveExchange(owner, { ...exchange, error: getApiError(error).message });
        void status.refetch();
        if (exchange.conversation)
          void client.invalidateQueries({
            queryKey: ASSIST_KEYS.thread(exchange.conversation),
          });
      }
    } finally {
      finishExchange(owner);
    }
  }

  return (
    <section
      className={
        compact
          ? 'careassist-widget fixed inset-x-0 top-0 z-40 flex h-(--chat-viewport-height) min-h-0 min-w-0 flex-col overflow-hidden border bg-card pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100dvh-3rem))] sm:w-105 sm:rounded-2xl'
          : 'mx-auto flex h-full min-h-0 min-w-0 w-full max-w-5xl flex-col overflow-hidden rounded-xl border bg-card shadow-sm'
      }
    >
      {!compact && <h1 className="sr-only">CareAssist</h1>}
      <header className="flex min-w-0 items-center justify-between gap-2 border-b px-2 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-secondary text-primary sm:size-9">
            <HeartHandshake className="size-4 sm:size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">
              {thread.data?.title ?? 'CareAssist'}
            </h2>
            {thread.data?.title && (
              <p className="text-xs text-muted-foreground">CareAssist</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 max-sm:[&_button]:w-8">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Start a new conversation"
            title="New conversation"
            disabled={busy}
            onClick={() => void newConversation()}
          >
            <MessageCirclePlus aria-hidden />
          </Button>
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Conversation history"
              title="Conversation history"
              onClick={() => setHistoryOpen(true)}
            >
              <History aria-hidden />
            </Button>
            <SheetContent
              side="right"
              className="w-[min(22rem,90vw)] max-w-sm gap-0 p-0"
            >
              <SheetHeader className="border-b pr-12">
                <SheetTitle>Conversation history</SheetTitle>
                <SheetDescription>
                  Your saved CareAssist conversations.
                </SheetDescription>
              </SheetHeader>
              {editing && (
                <form
                  className="space-y-2 border-b p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!rename.isPending && editing.title.trim())
                      rename.mutate(editing);
                  }}
                >
                  <label
                    htmlFor="conversation-title"
                    className="text-sm font-medium"
                  >
                    Conversation title
                  </label>
                  <Input
                    id="conversation-title"
                    maxLength={80}
                    value={editing.title}
                    onChange={(event) =>
                      setEditing({ ...editing, title: event.target.value })
                    }
                    disabled={rename.isPending}
                  />
                  <p className="text-xs text-muted-foreground">
                    Leave out names and medical details.
                  </p>
                  {rename.isError && <RequestProblem error={rename.error} />}
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={rename.isPending || !editing.title.trim()}
                    >
                      Save title
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={rename.isPending}
                      onClick={() => setEditing(undefined)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
                {threads.isPending ? (
                  <ContentLoading />
                ) : threads.isError ? (
                  <RequestProblem
                    error={threads.error}
                    retry={() => void threads.refetch()}
                  />
                ) : threads.data?.length ? (
                  <ul className="space-y-1">
                    {threads.data.map(({ id, title, updatedAt }) => (
                      <li key={id} className="flex min-w-0 items-center gap-1">
                        <Button
                          className="h-auto min-h-11 min-w-0 flex-1 flex-col items-start gap-0.5 px-3 py-2 text-left"
                          variant={active === id ? 'secondary' : 'ghost'}
                          aria-pressed={active === id}
                          onClick={() => select(id)}
                        >
                          <span className="w-full truncate">{title}</span>
                          <span className="text-xs font-normal text-muted-foreground">
                            {formatClinicDate(
                              updatedAt,
                              usage?.timezone ?? 'UTC',
                              { dateStyle: 'medium' },
                            )}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={'Rename ' + title}
                          disabled={rename.isPending}
                          onClick={() => {
                            rename.reset();
                            setEditing({ id, title });
                          }}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <ConfirmAction
                          trigger={
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={'Delete ' + title}
                              disabled={busy}
                            >
                              <Trash2 aria-hidden />
                            </Button>
                          }
                          title="Delete this conversation?"
                          description="This permanently removes its saved messages."
                          confirmLabel="Delete"
                          action={() => deleteConversation(id)}
                          onSuccess={() => undefined}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No saved conversations yet.
                  </p>
                )}
              </div>
            </SheetContent>
          </Sheet>
          {compact && (
            <>
              <Button
                asChild
                variant="ghost"
                size="icon"
                aria-label="Expand CareAssist"
                title="Open full chat"
                onClick={onClose}
              >
                <Link href="/patient/care-assist">
                  <Maximize2 aria-hidden />
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Minimize CareAssist"
                title="Minimize"
                onClick={onMinimize}
              >
                <Minus aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close CareAssist"
                title="Close"
                onClick={onClose}
              >
                <X aria-hidden />
              </Button>
            </>
          )}
        </div>
      </header>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-background/70 px-3 py-1.5 text-xs text-muted-foreground sm:px-4">
        <span>Education only · Use fictional data</span>
        <details className="group relative ml-auto">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded px-1 py-0.5 font-medium text-primary outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">
            <LifeBuoy className="size-3.5" aria-hidden />
            Emergency help
          </summary>
          <div className="absolute right-0 z-20 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-lg border bg-card p-3 text-sm text-foreground shadow-lg">
            Call your local emergency service now or go to the nearest emergency
            department. Ask someone nearby to stay with you.
            {usage?.emergency && (
              <p className="mt-2">
                In {usage.emergency.region}, call{' '}
                <a
                  className="font-semibold text-primary underline"
                  href={'tel:' + usage.emergency.number.replace(/[^+0-9]/g, '')}
                >
                  {usage.emergency.number}
                </a>
                .
              </p>
            )}
          </div>
        </details>
        {usage && (
          <details className="relative">
            <summary className="cursor-pointer list-none whitespace-nowrap rounded px-1 py-0.5 font-medium text-primary hover:bg-secondary focus-visible:ring-2">
              {usage.remaining}/{usage.limit} left
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-56 rounded-lg border bg-card p-3 shadow-lg">
              <p>
                {usage.remaining} of {usage.limit} messages remaining
              </p>
              <p className="mt-1">
                Resets{' '}
                {formatClinicDate(usage.resetAt, usage.timezone, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}{' '}
                · {usage.timezone}
              </p>
            </div>
          </details>
        )}
      </div>
      <div
        ref={scroller}
        tabIndex={0}
        role="log"
        aria-label="Conversation messages"
        aria-live="polite"
        onScroll={(event) => {
          const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
          nearEnd.current = scrollHeight - clientHeight - scrollTop < 100;
          setShowBottom(!nearEnd.current);
        }}
        className="relative min-h-0 min-w-0 flex-1 touch-pan-y space-y-3 overflow-y-auto overscroll-contain bg-background/40 px-3 py-4 sm:px-5"
      >
        {thread.isLoading && active && <ContentLoading />}
        {thread.isError && (
          <RequestProblem
            error={thread.error}
            retry={() => void thread.refetch()}
          />
        )}
        {!thread.isLoading &&
          !thread.data?.messages.length &&
          !pending &&
          !thread.isError && (
            <div className="mx-auto grid min-h-full max-w-lg content-center justify-items-center gap-3 px-2 text-center">
              <Image
                src="/illustrations/careassist.svg"
                alt=""
                width={120}
                height={100}
                priority={false}
                className="h-auto w-24 sm:w-28"
              />
              <p className="text-lg font-semibold">How can I help?</p>
              <div className="flex flex-wrap justify-center gap-2">
                {prompts.map((prompt) => (
                  <Button
                    key={prompt}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDraft(prompt);
                      composer.current?.focus();
                    }}
                    disabled={!usage?.available || busy}
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
            </div>
          )}
        {thread.data?.messages.map((message) => (
          <div
            key={message.id}
            className={
              message.role === 'USER'
                ? 'ml-auto w-fit max-w-23/25 rounded-xl rounded-br-sm bg-secondary px-3 py-2.5 sm:max-w-4/5'
                : 'mr-auto w-fit max-w-full rounded-xl border bg-card px-3 py-2.5 sm:max-w-9/10'
            }
          >
            <span className="sr-only">
              {message.role === 'USER' ? 'You' : 'CareAssist'}
            </span>
            {message.role === 'ASSISTANT' ? (
              <AssistantMarkdown text={message.text} />
            ) : (
              <p className="whitespace-pre-wrap wrap-break-word text-sm leading-6">
                {message.text}
              </p>
            )}
            {!!message.blocks.length && usage && (
              <div className="mt-2 space-y-2">
                {message.blocks.map((block, index) => (
                  <StructuredBlock key={index} block={block} usage={usage} />
                ))}
              </div>
            )}
            <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-muted-foreground">
              {usage && (
                <time dateTime={message.createdAt}>
                  {formatClinicDate(message.createdAt, usage.timezone, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </time>
              )}
              {message.role === 'ASSISTANT' && (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Copy response"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(message.text);
                      toast.success('Response copied');
                    } catch {
                      toast.error('Could not copy the response');
                    }
                  }}
                >
                  <Copy aria-hidden />
                </Button>
              )}
            </div>
          </div>
        ))}
        {pending && (
          <div className="ml-auto w-fit max-w-11/12 space-y-2">
            <p className="rounded-xl rounded-br-sm bg-secondary px-3 py-2.5 text-sm wrap-break-word whitespace-pre-wrap">
              {pending.text}
            </p>
            {!busy && (
              <div
                className="rounded-lg border bg-card p-2 text-xs"
                role="alert"
              >
                <p className="text-destructive">
                  {pending.error ??
                    'The previous reply did not finish on this page.'}
                </p>
                <div className="mt-1 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void submit(pending)}
                  >
                    Retry
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDraft(pending.text);
                      composer.current?.focus();
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
        {busy && pending && (
          <p
            role="status"
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            <span className="size-2 animate-pulse rounded-full bg-brand motion-reduce:animate-none" />{' '}
            CareAssist is preparing a reply…
          </p>
        )}
        {!!problem && !busy && (
          <div className="ml-auto w-fit max-w-full space-y-2">
            <RequestProblem message={getApiError(problem).message} />
          </div>
        )}
      </div>
      <footer className="space-y-2 border-t p-3 sm:px-4">
        {showBottom && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto flex rounded-full"
            onClick={() => {
              nearEnd.current = true;
              scroller.current?.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
              });
              setShowBottom(false);
            }}
          >
            <ArrowDown aria-hidden /> Latest message
          </Button>
        )}
        {status.isError && (
          <RequestProblem
            error={status.error}
            retry={() => void status.refetch()}
          />
        )}
        {((usage && (!usage.available || usage.remaining === 0)) ||
          Boolean(problem)) && (
          <div className="space-y-2">
            {!problem && (
              <p role="status" className="text-sm text-muted-foreground">
                {usage?.remaining === 0
                  ? 'Daily limit reached.'
                  : 'CareAssist is unavailable.'}
              </p>
            )}
            <div className="flex flex-wrap gap-3 text-xs">
              {manual.map(({ href, label }) => (
                <Link
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  key={href}
                  href={href}
                >
                  {label} <ArrowUpRight className="size-3" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label htmlFor="assist-message" className="sr-only">
            Message CareAssist
          </label>
          <textarea
            ref={composer}
            id="assist-message"
            className="chat-composer max-h-24 min-h-11 w-full min-w-0 resize-none rounded-lg border border-input bg-background px-3 py-2.5 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            rows={1}
            placeholder="Ask CareAssist…"
            value={draft}
            disabled={busy || !usage || !usage.remaining}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                void submit();
              }
            }}
          />
          <Button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            size="icon"
          >
            <Send aria-hidden />
          </Button>
        </form>
        {length >= max * 0.8 && (
          <p className="text-right text-xs text-muted-foreground">
            <span className={length > max ? 'text-destructive' : ''}>
              {length}/{max}
            </span>
          </p>
        )}
      </footer>
    </section>
  );
}
