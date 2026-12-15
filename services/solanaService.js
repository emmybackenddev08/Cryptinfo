import {
  address,
  appendTransactionMessageInstruction,
  compileTransaction,
  createTransactionMessage,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { getAddMemoInstruction, MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';

function createSolanaError(message, status = 503) {
  const error = new Error(message);
  error.status = status;
  error.publicMessage = message;
  return error;
}

function getDevnetRpcUrl() {
  const rpcUrl = process.env.SOLANA_RPC_URL;
  let parsedUrl;

  try {
    parsedUrl = new URL(rpcUrl);
  } catch {
    throw createSolanaError('SOLANA_RPC_URL must be a valid Devnet RPC URL.');
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  const isLocalValidator = hostname === 'localhost' || hostname === '127.0.0.1';
  const isDevnetEndpoint = `${hostname}${parsedUrl.pathname}`.toLowerCase().includes('devnet');
  if (
    !['https:', 'http:'].includes(parsedUrl.protocol)
    || (!isLocalValidator && !isDevnetEndpoint)
    || (parsedUrl.protocol === 'http:' && !isLocalValidator)
  ) {
    throw createSolanaError('SOLANA_RPC_URL must point to HTTPS Devnet or a local validator.');
  }

  return rpcUrl;
}

function getExpectedAuthorityAddress() {
  const authorityAddress = process.env.SOLANA_AUTHORITY_ADDRESS?.trim();
  if (!authorityAddress) {
    throw createSolanaError('SOLANA_AUTHORITY_ADDRESS is not configured.');
  }
  try {
    address(authorityAddress);
  } catch {
    throw createSolanaError('SOLANA_AUTHORITY_ADDRESS must be a valid Solana public address.');
  }
  return authorityAddress;
}

function encodeBase58(bytes) {
  let number = BigInt(`0x${Buffer.from(bytes).toString('hex') || '0'}`);
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let encoded = '';

  while (number > 0n) {
    const remainder = Number(number % 58n);
    encoded = alphabet[remainder] + encoded;
    number /= 58n;
  }

  for (const byte of bytes) {
    if (byte !== 0) break;
    encoded = `1${encoded}`;
  }

  return encoded || '1';
}

async function callDevnetRpc(method, params) {
  const rpcUrl = getDevnetRpcUrl();
  try {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: `cryptinfo-${method}`, method, params }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('Devnet RPC returned an unsuccessful response.');
    const payload = await response.json();
    if (payload.error) throw new Error('Devnet RPC returned an error.');
    return payload.result;
  } catch {
    throw createSolanaError('Could not communicate with Solana Devnet. Check the RPC URL and try again.');
  }
}

function decodeBase58(value) {
  if (typeof value !== 'string' || !value) return null;

  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let number = 0n;
  for (const character of value) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) return null;
    number = number * 58n + BigInt(digit);
  }

  const bytes = [];
  while (number > 0n) {
    bytes.unshift(Number(number & 255n));
    number >>= 8n;
  }

  for (const character of value) {
    if (character !== '1') break;
    bytes.unshift(0);
  }

  return Buffer.from(bytes).toString('utf8');
}

function getMemoText(instruction) {
  if (instruction.programId !== MEMO_PROGRAM_ADDRESS) return null;
  return typeof instruction.parsed === 'string'
    ? instruction.parsed
    : decodeBase58(instruction.data);
}

async function getFingerprintRegistrationFromDevnet(signature) {
  const authorityAddress = getExpectedAuthorityAddress();
  const transaction = await callDevnetRpc('getTransaction', [signature, {
    commitment: 'finalized',
    encoding: 'jsonParsed',
    maxSupportedTransactionVersion: 0,
  }]);

  if (!transaction) {
    return {
      transactionFound: false,
      transactionSucceeded: false,
      snapshotId: null,
      fingerprint: null,
      authorityMatches: false,
      authorityAddress,
      slot: null,
      blockTime: null,
    };
  }

  const instructions = transaction.transaction?.message?.instructions ?? [];
  const accountKeys = transaction.transaction?.message?.accountKeys ?? [];
  const signerAddresses = accountKeys
    .filter((account) => account && typeof account === 'object' && account.signer === true)
    .map((account) => account.pubkey);
  const memo = instructions
    .map(getMemoText)
    .filter((value) => typeof value === 'string')
    .map((value) => ({
      text: value,
      match: value.match(/^cryptinfo:v1:((?:commentary-)?[a-f\d]{24}):([a-f\d]{64})$/i),
    }))
    .find((value) => value.match);

  return {
    transactionFound: true,
    transactionSucceeded: transaction.meta?.err === null,
    snapshotId: memo?.match?.[1] ?? null,
    fingerprint: memo?.match?.[2] ?? null,
    memoText: memo?.text ?? null,
    authorityMatches: signerAddresses.includes(authorityAddress),
    authorityAddress,
    slot: transaction.slot ?? null,
    blockTime: transaction.blockTime ?? null,
  };
}

async function prepareFingerprintRegistration({ snapshotId, fingerprint, walletAddress }) {
  const authorityAddress = getExpectedAuthorityAddress();
  if (walletAddress !== authorityAddress) {
    throw createSolanaError('Connect the configured CryptInfo Phantom Devnet wallet before registering.', 403);
  }

  let latestBlockhash;
  try {
    latestBlockhash = await callDevnetRpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
  } catch (error) {
    throw error;
  }

  const memo = `cryptinfo:v1:${snapshotId}:${fingerprint}`;
  const transactionMessage = pipe(
    createTransactionMessage({ version: 'legacy' }),
    (message) => setTransactionMessageFeePayer(address(authorityAddress), message),
    (message) => setTransactionMessageLifetimeUsingBlockhash({
      blockhash: address(latestBlockhash.value.blockhash),
      lastValidBlockHeight: BigInt(latestBlockhash.value.lastValidBlockHeight),
    }, message),
    (message) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo }), message),
  );
  const unsignedTransaction = compileTransaction(transactionMessage);

  return {
    snapshotId,
    fingerprint,
    authorityAddress,
    // Phantom's injected provider expects the serialized message bytes, not
    // the full transaction wire format, in request({ method, params: { message } }).
    transactionBase58: encodeBase58(unsignedTransaction.messageBytes),
    lastValidBlockHeight: latestBlockhash.value.lastValidBlockHeight,
  };
}

async function confirmFingerprintRegistration({ signature, snapshotId, fingerprint }) {
  const registration = await getFingerprintRegistrationFromDevnet(signature);

  if (!registration.transactionFound) {
    throw createSolanaError('Devnet has not finalized this transaction yet. Wait briefly, then confirm again.', 409);
  }
  if (!registration.transactionSucceeded) {
    throw createSolanaError('The Phantom transaction failed on Devnet.', 400);
  }
  if (!registration.authorityMatches) {
    throw createSolanaError('The transaction was not signed by CryptInfo’s configured Phantom wallet.', 403);
  }
  if (registration.snapshotId !== snapshotId || registration.fingerprint !== fingerprint) {
    throw createSolanaError('The finalized transaction memo does not match this saved record.', 400);
  }

  return registration;
}

async function verifyFingerprintOnDevnet({ snapshotId, fingerprint, signature }) {
  const transaction = await getFingerprintRegistrationFromDevnet(signature);
  const memoMatches = transaction.snapshotId === snapshotId
    && transaction.fingerprint === fingerprint;
  return {
    transactionFound: transaction.transactionFound,
    transactionSucceeded: transaction.transactionSucceeded,
    memoMatches,
    authorityMatches: transaction.authorityMatches,
    authorityAddress: transaction.authorityAddress,
    slot: transaction.slot,
    status: !transaction.transactionFound
      ? 'pending_or_not_found'
      : !transaction.transactionSucceeded
        ? 'failed'
        : !transaction.authorityMatches
          ? 'authority_mismatch'
          : memoMatches
            ? 'verified'
            : 'memo_mismatch',
  };
}

export {
  getFingerprintRegistrationFromDevnet,
  prepareFingerprintRegistration,
  confirmFingerprintRegistration,
  verifyFingerprintOnDevnet,
};
