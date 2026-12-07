import test from 'node:test';
import assert from 'node:assert/strict';
import { clearCache, getCached, setCached } from '../utils/cache.js';

test('cache stores and clears values', () => {
  clearCache();
  const value = { answer: 42 };

  setCached('example', value);
  assert.equal(getCached('example'), value);
  clearCache();
  assert.equal(getCached('example'), undefined);
});

test('cache rejects invalid keys and lifetimes', () => {
  assert.throws(() => setCached('', 'value'), /non-empty string/);
  assert.throws(() => setCached('example', 'value', 0), /positive number/);
});
