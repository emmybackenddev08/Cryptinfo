import {
  createClient,
  createKeyPairSignerFromBytes,
} from '@solana/kit';
import { getAddMemoInstruction, MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';
import { solanaDevnetRpc } from '@solana/kit-plugin-rpc';
import { signer as addSigner } from '@solana/kit-plugin-signer';

let devnetClientPromise;

function createSolanaError(message, status) {
  const error = new Error(message);
  error.status = status;
  error.publicMessage = message;
  return error;
}

function getDevnetRpcPlugin() {
  const rpcUrl = getDevnetRpcUrl();

  return solanaDevnetRpc({ rpcUrl });
}

function getDevnetRpcUrl() {
  const rpcUrl = process.env.SOLANA_RPC_URL;
  let hostname;

  try {
    hostname = new URL(rpcUrl).hostname.toLowerCase();
  } catch {
    throw createSolanaError('SOLANA_RPC_URL must be a valid Devnet RPC URL.', 503);
  }

  const isLocalValidator = hostname === 'localhost' || hostname === '127.0.0.1';
  const isDevnetEndpoint = hostname.split('.').includes('devnet');

  if (!isLocalValidator && !isDevnetEndpoint) {
    throw createSolanaError('SOLANA_RPC_URL must point to Devnet or a local validator.', 503);
  }

  return rpcUrl;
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

async function getDevnetClient() {
  const secretKeyJson = process.env.SOLANA_SECRET_KEY;

  if (!secretKeyJson) {
    throw createSolanaError('SOLANA_SECRET_KEY is not configured.', 503);
  }

  if (!devnetClientPromise) {
    devnetClientPromise = (async () => {
      let secretKey;

      try {
        secretKey = JSON.parse(secretKeyJson);
      } catch {
        throw createSolanaError(
          'SOLANA_SECRET_KEY must be a JSON array from a Devnet keypair.',
          503
        );
      }

      if (
        !Array.isArray(secretKey)
        || secretKey.length !== 64
        || secretKey.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)
      ) {
        throw createSolanaError(
          'SOLANA_SECRET_KEY must be a JSON array containing 64 byte values.',
          503
        );
      }

      try {
        const keypairSigner = await createKeyPairSignerFromBytes(new Uint8Array(secretKey));

        return await createClient()
          .use(addSigner(keypairSigner))
          .use(getDevnetRpcPlugin());
      } catch (error) {
        if (error.publicMessage) {
          throw error;
        }

        throw createSolanaError('Could not initialize the Devnet signer.', 503);
      }
    })();
  }

  return devnetClientPromise;
}

async function registerFingerprintOnDevnet({ snapshotId, fingerprint }) {
  const client = await getDevnetClient();

  try {
    const memo = `cryptinfo:v1:${snapshotId}:${fingerprint}`;
    const result = await client.sendTransaction([
      getAddMemoInstruction({ memo }),
    ]);

    return result.context.signature.toString();
  } catch {
    throw createSolanaError(
      'Could not submit the fingerprint to Solana Devnet. Check the Devnet SOL balance and RPC availability.',
      502
    );
  }
}

async function verifyFingerprintOnDevnet({ snapshotId, fingerprint, signature }) {
  const rpcUrl = getDevnetRpcUrl();
  const expectedMemo = `cryptinfo:v1:${snapshotId}:${fingerprint}`;

  try {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'cryptinfo-verification',
        method: 'getTransaction',
        params: [signature, {
          commitment: 'finalized',
          encoding: 'jsonParsed',
          maxSupportedTransactionVersion: 0,
        }],
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) throw new Error('Devnet RPC returned an unsuccessful response.');
    const payload = await response.json();
    if (payload.error) throw new Error('Devnet RPC could not read the transaction.');

    const transaction = payload.result;
    if (!transaction) {
      return {
        transactionFound: false,
        transactionSucceeded: false,
        memoMatches: false,
        slot: null,
        status: 'pending_or_not_found',
      };
    }

    const instructions = transaction.transaction?.message?.instructions ?? [];
    const memoMatches = instructions.some((instruction) => {
      if (instruction.programId !== MEMO_PROGRAM_ADDRESS) return false;
      const memoText = typeof instruction.parsed === 'string'
        ? instruction.parsed
        : decodeBase58(instruction.data);
      return memoText === expectedMemo;
    });
    const transactionSucceeded = transaction.meta?.err === null;

    return {
      transactionFound: true,
      transactionSucceeded,
      memoMatches,
      slot: transaction.slot ?? null,
      status: transactionSucceeded && memoMatches
        ? 'verified'
        : transactionSucceeded
          ? 'memo_mismatch'
          : 'failed',
    };
  } catch {
    throw createSolanaError(
      'Could not verify the saved transaction on Solana Devnet. Try again later.',
      503
    );
  }
}

export { registerFingerprintOnDevnet, verifyFingerprintOnDevnet };
