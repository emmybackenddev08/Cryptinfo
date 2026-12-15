import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import app from '../app.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('health endpoint responds with status and security headers', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('dashboard and its browser assets are served from the project root', async () => {
  const [pageResponse, scriptResponse, styleResponse] = await Promise.all([
    fetch(`${baseUrl}/`),
    fetch(`${baseUrl}/app.js`),
    fetch(`${baseUrl}/styles.css`),
  ]);
  const page = await pageResponse.text();
  const script = await scriptResponse.text();

  assert.equal(pageResponse.status, 200);
  assert.match(page, /CryptInfo/);
  assert.equal(scriptResponse.status, 200);
  assert.match(script, /api\/snapshots\/solana/);
  assert.match(page, /transaction-verification-form/);
  assert.match(page, /register-snapshot/);
  assert.match(page, /verify-snapshot/);
  assert.match(page, /market-scope/);
  assert.match(page, /analytics-content/);
  assert.match(page, /commentary-publish-form/);
  assert.match(page, /token-detail-dialog/);
  assert.match(script, /\/register/);
  assert.match(script, /api\/analytics\/solana/);
  assert.match(script, /api\/tokens\//);
  assert.match(script, /api\/media\/commentary/);
  assert.match(script, /x-media-editor-key/);
  assert.equal(styleResponse.status, 200);
});

test('Devnet registration routes reject invalid record IDs before database or RPC access', async () => {
  const [snapshotResponse, commentaryResponse] = await Promise.all([
    fetch(`${baseUrl}/api/snapshots/not-an-object-id/register`, { method: 'POST' }),
    fetch(`${baseUrl}/api/media/commentary/not-an-object-id/register`, { method: 'POST' }),
  ]);
  const [snapshotBody, commentaryBody] = await Promise.all([
    snapshotResponse.json(),
    commentaryResponse.json(),
  ]);

  assert.equal(snapshotResponse.status, 400);
  assert.match(snapshotBody.error, /snapshot id/);
  assert.equal(commentaryResponse.status, 400);
  assert.match(commentaryBody.error, /commentary id/);
});

test('public transaction verification rejects malformed signatures before RPC lookup', async () => {
  const response = await fetch(`${baseUrl}/api/verification/transaction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ signature: 'not-a-solana-signature' }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.status, 'not_verified');
  assert.match(body.message, /Base58 Solana transaction signature/);
});

test('invalid market query is rejected before calling CoinGecko', async () => {
  const response = await fetch(`${baseUrl}/api/markets?perPage=251`);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.error, /perPage/);
});

test('invalid token ID and snapshot ID receive clear client errors', async () => {
  const tokenResponse = await fetch(`${baseUrl}/api/tokens/%21`);
  const verifyResponse = await fetch(`${baseUrl}/api/snapshots/not-an-object-id/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });

  assert.equal(tokenResponse.status, 400);
  assert.equal(verifyResponse.status, 400);
});

test('analytics rejects invalid currency before accessing MongoDB', async () => {
  const response = await fetch(`${baseUrl}/api/analytics/solana?currency=usd1`);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.error, /currency/);
});

test('commentary routes validate IDs and listing limits before database access', async () => {
  const [detailsResponse, listResponse] = await Promise.all([
    fetch(`${baseUrl}/api/media/commentary/not-an-object-id`),
    fetch(`${baseUrl}/api/media/commentary?limit=0`),
  ]);
  const [detailsBody, listBody] = await Promise.all([detailsResponse.json(), listResponse.json()]);

  assert.equal(detailsResponse.status, 400);
  assert.match(detailsBody.error, /commentary id/);
  assert.equal(listResponse.status, 400);
  assert.match(listBody.error, /limit/);
});

test('Postman collection includes every CryptInfo API route', async () => {
  const collection = JSON.parse(await readFile(new URL('../CryptInfo.postman_collection.json', import.meta.url), 'utf8'));
  const entries = [];
  const visit = (items = []) => items.forEach((item) => {
    if (item.item) return visit(item.item);
    const url = typeof item.request?.url === 'string' ? item.request.url : item.request?.url?.raw;
    if (url) entries.push(`${item.request.method} ${url.replace('{{baseUrl}}', '')}`);
  });
  visit(collection.item);
  const required = [
    'GET /api/health', 'GET /api/markets?', 'GET /api/markets/solana?', 'GET /api/analytics/solana?',
    'GET /api/tokens/', 'GET /api/media/solana?', 'GET /api/media/commentary?', 'POST /api/media/commentary',
    '/api/media/commentary/{{commentaryId}}', 'POST /api/media/commentary/{{commentaryId}}/register', '/verify',
    'POST /api/snapshots/solana', 'GET /api/snapshots/solana?', '/api/snapshots/{{snapshotId}}',
    'POST /api/snapshots/{{snapshotId}}/register', 'POST /api/verification/transaction',
  ];
  for (const route of required) assert.ok(entries.some((entry) => entry.includes(route)), `Postman collection is missing ${route}`);
  assert.equal(entries.length, 17);
});

test('media endpoint rejects out-of-range pagination before calling CoinGecko', async () => {
  const response = await fetch(`${baseUrl}/api/media/solana?perPage=21`);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.error, /perPage/);
});

test('unknown API paths return JSON 404', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.equal(body.error, 'Route not found');
});

test('missing COINGECKO_API_URL returns HTTP 503 instead of crashing with 500', async () => {
  const originalUrl = process.env.COINGECKO_API_URL;
  const originalKey = process.env.COINGECKO_API_KEY;
  delete process.env.COINGECKO_API_URL;
  process.env.COINGECKO_API_KEY = 'test-key';
  try {
    const response = await fetch(`${baseUrl}/api/markets?currency=eur&page=9&perPage=3`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.match(body.error, /CoinGecko API URL is not configured/);
  } finally {
    if (originalUrl === undefined) delete process.env.COINGECKO_API_URL;
    else process.env.COINGECKO_API_URL = originalUrl;
    if (originalKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = originalKey;
  }
});
