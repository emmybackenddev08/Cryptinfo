const cacheEntries = new Map();
const maxCacheEntries = 100;

function getCached(key) {
  const entry = cacheEntries.get(key);

  if (!entry) return undefined;

  if (entry.expiresAt <= Date.now()) {
    cacheEntries.delete(key);
    return undefined;
  }

  return entry.value;
}

function setCached(key, value, ttlMs = 60_000) {
  if (typeof key !== 'string' || !key) {
    throw new TypeError('Cache key must be a non-empty string.');
  }

  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new TypeError('Cache lifetime must be a positive number of milliseconds.');
  }

  const now = Date.now();
  for (const [entryKey, entry] of cacheEntries) {
    if (entry.expiresAt <= now) cacheEntries.delete(entryKey);
  }

  if (!cacheEntries.has(key) && cacheEntries.size >= maxCacheEntries) {
    const oldestKey = cacheEntries.keys().next().value;
    if (oldestKey !== undefined) cacheEntries.delete(oldestKey);
  }

  cacheEntries.set(key, { value, expiresAt: now + ttlMs });
  return value;
}

function clearCache() {
  cacheEntries.clear();
}

export { clearCache, getCached, setCached };
