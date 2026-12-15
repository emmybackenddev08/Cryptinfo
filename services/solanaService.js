import {
  address,
  appendTransactionMessageInstruction,
  compileTransaction,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  signTransactionWithSigners,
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

function getAuthoritySecretBytes() {
  const value = process.env.SOLANA_SECRET_KEY?.trim();
  if (!value) throw createSolanaError('SOLANA_SECRET_KEY is not configured.');

  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length === 64 && parsed.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
      return new Uint8Array(parsed);
    }
  } catch {
    // Accept a base58-encoded 64-byte Solana keypair as well as the usual JSON array.
  }

  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let number = 0n;
  for (const character of value) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw createSolanaError('SOLANA_SECRET_KEY must be a Solana keypair JSON array or Base58 keypair.');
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
  if (bytes.length !== 64) throw createSolanaError('SOLANA_SECRET_KEY must decode to a 64-byte Solana keypair.');
  return new Uint8Array(bytes);
}

async function getAuthoritySigner() {
  const expectedAddress = getExpectedAuthorityAddress();
  let signer;
  try {
    signer = await createKeyPairSignerFromBytes(getAuthoritySecretBytes());
  } catch {
    throw createSolanaError('SOLANA_SECRET_KEY is invalid or does not contain a valid Solana keypair.');
  }
  if (signer.address !== expectedAddress) {
    throw createSolanaError('SOLANA_SECRET_KEY does not match SOLANA_AUTHORITY_ADDRESS.');
  }
  return signer;
}

async function registerFingerprintOnDevnet({ snapshotId, fingerprint }) {
  const signer = await getAuthoritySigner();
  const authorityAddress = signer.address;

  const latestBlockhash = await callDevnetRpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);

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
  let signedTransaction;
  try {
    signedTransaction = await signTransactionWithSigners([signer], unsignedTransaction);
  } catch {
    throw createSolanaError('Could not sign the Devnet registration transaction with the configured authority key.');
  }

  const wireTransaction = getBase64EncodedWireTransaction(signedTransaction);
  const signature = await callDevnetRpc('sendTransaction', [wireTransaction, {
    encoding: 'base64',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }]);

  let registration;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    registration = await getFingerprintRegistrationFromDevnet(signature);
    if (registration.transactionFound) break;
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  if (!registration?.transactionFound) {
    const error = createSolanaError(
      `Devnet accepted the transaction but has not finalized it yet. Transaction signature: ${signature}`,
      503,
    );
    error.transactionSignature = signature;
    error.authorityAddress = authorityAddress;
    throw error;
  }
  if (!registration.transactionSucceeded || !registration.authorityMatches
      || registration.snapshotId !== snapshotId || registration.fingerprint !== fingerprint) {
    throw createSolanaError('The submitted Devnet transaction did not pass CryptInfo registration checks.', 502);
  }
  return { ...registration, transactionSignature: signature, authorityAddress };
}

async function confirmFingerprintRegistration({ signature, snapshotId, fingerprint }) {
  const registration = await getFingerprintRegistrationFromDevnet(signature);

  if (!registration.transactionFound) {
    throw createSolanaError('Devnet has not finalized this transaction yet. Wait briefly, then confirm again.', 409);
  }
  if (!registration.transactionSucceeded) {
    throw createSolanaError('The registration transaction failed on Devnet.', 400);
  }
  if (!registration.authorityMatches) {
    throw createSolanaError('The transaction was not signed by CryptInfo’s configured Devnet authority.', 403);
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

async function verifyDevnetRegistrationSafe({ snapshotId, fingerprint, signature }) {
  try {
    return await verifyFingerprintOnDevnet({ snapshotId, fingerprint, signature });
  } catch (error) {
    if (error.status !== 503) throw error;
    return {
      transactionFound: false,
      transactionSucceeded: false,
      memoMatches: false,
      slot: null,
      status: 'unable_to_verify',
      message: error.publicMessage || 'Solana Devnet is temporarily unavailable.',
    };
  }
}

export {
  getFingerprintRegistrationFromDevnet,
  registerFingerprintOnDevnet,
  confirmFingerprintRegistration,
  verifyDevnetRegistrationSafe,
  verifyFingerprintOnDevnet,
};
