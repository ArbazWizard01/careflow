export type PendingExchange = {
  id: string;
  conversation: string;
  text: string;
  sentAt: number;
  error?: string;
};

const EVENT = 'careflow:assist-outbox';
const prefix = 'careflow.assist.outbox.';
const cache = new Map<string, string>();
const sending = new Set<string>();
const TTL = 15 * 60 * 1000;

export function subscribeOutbox(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function getOutbox(owner: string) {
  if (!owner) return '[]';
  try {
    return cache.get(owner) ?? sessionStorage.getItem(prefix + owner) ?? '[]';
  } catch {
    return cache.get(owner) ?? '[]';
  }
}

export function pendingExchanges(serialized: string): PendingExchange[] {
  try {
    const records: PendingExchange[] = JSON.parse(serialized);
    return records.filter(
      (item) =>
        typeof item.text === 'string' &&
        item.text.length <= 4000 &&
        typeof item.id === 'string' &&
        typeof item.conversation === 'string' &&
        item.sentAt > Date.now() - TTL,
    );
  } catch {
    return [];
  }
}

export function visibleExchange(
  records: PendingExchange[],
  conversation: string,
  completed: string[],
) {
  return records.find(
    (item) =>
      item.conversation === conversation && !completed.includes(item.id),
  );
}

export function saveExchange(
  owner: string,
  exchange: PendingExchange,
  previous?: PendingExchange,
) {
  const records = pendingExchanges(getOutbox(owner)).filter(
    (item) =>
      item.id !== exchange.id &&
      item.id !== previous?.id &&
      item.conversation !== exchange.conversation,
  );
  store(owner, [...records.slice(-7), exchange]);
}

export function removeExchange(owner: string, id: string) {
  store(
    owner,
    pendingExchanges(getOutbox(owner)).filter((item) => item.id !== id),
  );
}

function store(owner: string, records: PendingExchange[]) {
  const value = JSON.stringify(records);
  cache.set(owner, value);
  try {
    if (records.length) sessionStorage.setItem(prefix + owner, value);
    else sessionStorage.removeItem(prefix + owner);
  } catch {
    /* The current page can still retry using the in-memory copy. */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function resetOutbox(owner: string) {
  store(owner, []);
  cache.delete(owner);
}

export function beginExchange(owner: string) {
  if (!owner || sending.has(owner)) return false;
  sending.add(owner);
  return true;
}

export function finishExchange(owner: string) {
  sending.delete(owner);
  window.dispatchEvent(new Event(EVENT));
}

export function isSending(owner: string) {
  return sending.has(owner);
}
