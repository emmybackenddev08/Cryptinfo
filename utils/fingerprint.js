import { createHash } from 'node:crypto';

function canonicalize(value) {
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }

  if (value === null || typeof value !== 'object') {
    const serializedValue = JSON.stringify(value);

    if (serializedValue === undefined) {
      throw new TypeError('Snapshot data contains a value that cannot be fingerprinted.');
    }

    return serializedValue;
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }

  const sortedKeys = Object.keys(value).sort();
  const entries = sortedKeys.map((key) => (
    `${JSON.stringify(key)}:${canonicalize(value[key])}`
  ));

  return `{${entries.join(',')}}`;
}

function createSnapshotFingerprint(snapshot) {
  const fingerprintPayload = {
    source: snapshot.source,
    category: snapshot.category,
    currency: snapshot.currency,
    page: snapshot.page,
    perPage: snapshot.perPage,
    count: snapshot.count,
    retrievedAt: snapshot.retrievedAt,
    marketData: snapshot.marketData,
  };

  if (snapshot.attribution) {
    fingerprintPayload.attribution = snapshot.attribution;
  }

  return createSha256Fingerprint(fingerprintPayload);
}

function createSha256Fingerprint(value) {
  return createHash('sha256').update(canonicalize(value), 'utf8').digest('hex');
}

export { createSha256Fingerprint, createSnapshotFingerprint };
