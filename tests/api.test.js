import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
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
  assert.match(page, /connect-phantom/);
  assert.match(script, /signAndSendTransaction/);
  assert.match(script, /register\/prepare/);
  assert.equal(styleResponse.status, 200);
});

test('Phantom registration rejects an invalid wallet address before database access', async () => {
  const response = await fetch(`${baseUrl}/api/snapshots/0123456789abcdef01234567/register/prepare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress: 'invalid' }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.error, /walletAddress/);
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
