import test from 'node:test';
import assert from 'node:assert/strict';
import { createSnapshotFingerprint } from '../utils/fingerprint.js';

const snapshot = {
  source: 'CoinGecko',
  category: 'solana-ecosystem',
  currency: 'usd',
  page: 1,
  perPage: 1,
  count: 1,
  retrievedAt: new Date('2026-12-01T10:00:00.000Z'),
  marketData: [{ id: 'solana', current_price: 100 }],
};

test('snapshot fingerprint is deterministic and 64 hex characters', () => {
  const first = createSnapshotFingerprint(snapshot);
  const second = createSnapshotFingerprint({
    ...snapshot,
    marketData: [{ current_price: 100, id: 'solana' }],
  });

  assert.equal(first, second);
  assert.match(first, /^[a-f0-9]{64}$/);
});

test('a snapshot serialized as JSON keeps the same fingerprint as its Date form', () => {
  const serialized = { ...snapshot, retrievedAt: snapshot.retrievedAt.toISOString() };
  assert.equal(createSnapshotFingerprint(serialized), createSnapshotFingerprint(snapshot));
});

test('changing market data or attribution changes the fingerprint', () => {
  const original = createSnapshotFingerprint(snapshot);
  const changedMarket = createSnapshotFingerprint({
    ...snapshot,
    marketData: [{ id: 'solana', current_price: 101 }],
  });
  const withAttribution = createSnapshotFingerprint({
    ...snapshot,
    attribution: { creator: 'CryptInfo' },
  });

  assert.notEqual(original, changedMarket);
  assert.notEqual(original, withAttribution);
});
