import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  beginExchange,
  finishExchange,
  getOutbox,
  pendingExchanges,
  resetOutbox,
  saveExchange,
  visibleExchange,
} from '../src/features/care-assist/outbox.ts';

const values = new Map();
Object.defineProperty(globalThis, 'window', { value: new EventTarget() });
Object.defineProperty(globalThis, 'sessionStorage', {
  value: {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  },
});

test('a persisted request ID hides the optimistic message only in the matching conversation', () => {
  const exchange = {
    id: 'first',
    conversation: 'one',
    text: 'Fictional question',
    sentAt: Date.now(),
  };
  saveExchange('patient', exchange);
  const outbox = pendingExchanges(getOutbox('patient'));
  assert.equal(visibleExchange(outbox, 'one', [])?.text, exchange.text);
  assert.equal(visibleExchange(outbox, 'two', []), undefined);
  assert.equal(visibleExchange(outbox, 'one', ['first']), undefined);
  assert.deepEqual(pendingExchanges(getOutbox('different patient')), []);
  resetOutbox('patient');
  assert.equal(values.size, 0);
});

test('failed retry retains its request ID, edits replace it and a concurrent send is blocked', () => {
  const exchange = {
    id: 'original',
    conversation: 'thread',
    text: 'Demo',
    sentAt: Date.now(),
  };
  assert.equal(beginExchange('patient'), true);
  assert.equal(beginExchange('patient'), false);
  saveExchange('patient', { ...exchange, error: 'Provider unavailable' });
  finishExchange('patient');
  assert.equal(beginExchange('patient'), true);
  saveExchange('patient', { ...exchange, error: undefined });
  assert.equal(
    visibleExchange(pendingExchanges(getOutbox('patient')), 'thread', [])?.id,
    exchange.id,
  );
  saveExchange('patient', { ...exchange, id: 'edited', text: 'Edited' });
  assert.deepEqual(
    pendingExchanges(getOutbox('patient')).map(({ id }) => id),
    ['edited'],
  );
  finishExchange('patient');
  resetOutbox('patient');
});
