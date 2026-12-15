import test from 'node:test';
import assert from 'node:assert/strict';
import { getCompiledTransactionMessageDecoder } from '@solana/kit';
import { MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';
import {
  confirmFingerprintRegistration,
  prepareFingerprintRegistration,
  verifyFingerprintOnDevnet,
} from '../services/solanaService.js';

const authorityAddress = '11111111111111111111111111111111';
const snapshotId = '0123456789abcdef01234567';
const fingerprint = 'a'.repeat(64);
const signature = '2'.repeat(64);
const base58Alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function decodeBase58Bytes(value) {
  let number = 0n;
  for (const character of value) {
    const digit = base58Alphabet.indexOf(character);
    assert.notEqual(digit, -1, 'prepared message must use Base58');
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
  return Uint8Array.from(bytes);
}

async function withMockedDevnet(result, callback, rpcUrl = 'https://api.devnet.solana.com') {
  const originalFetch = globalThis.fetch;
  const originalRpcUrl = process.env.SOLANA_RPC_URL;
  const originalAuthority = process.env.SOLANA_AUTHORITY_ADDRESS;
  process.env.SOLANA_RPC_URL = rpcUrl;
  process.env.SOLANA_AUTHORITY_ADDRESS = authorityAddress;
  globalThis.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.method, 'getTransaction');
    assert.equal(request.params[0], signature);
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id: request.id, result }) };
  };
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalRpcUrl === undefined) delete process.env.SOLANA_RPC_URL;
    else process.env.SOLANA_RPC_URL = originalRpcUrl;
    if (originalAuthority === undefined) delete process.env.SOLANA_AUTHORITY_ADDRESS;
    else process.env.SOLANA_AUTHORITY_ADDRESS = originalAuthority;
  }
}

function makeTransaction({ memo = `cryptinfo:v1:${snapshotId}:${fingerprint}`, signer = authorityAddress, error = null } = {}) {
  return {
    slot: 123,
    blockTime: 1_797_000_000,
    transaction: { message: {
      accountKeys: [{ pubkey: signer, signer: true }],
      instructions: [{ programId: MEMO_PROGRAM_ADDRESS, parsed: memo }],
    } },
    meta: { err: error },
  };
}

test('Devnet registration confirms only a successful signed transaction with the matching fingerprint memo', async () => {
  await withMockedDevnet(makeTransaction(), async () => {
    const confirmed = await confirmFingerprintRegistration({ signature, snapshotId, fingerprint });
    assert.equal(confirmed.authorityMatches, true);
    assert.equal(confirmed.snapshotId, snapshotId);
    assert.equal(confirmed.fingerprint, fingerprint);

    const verified = await verifyFingerprintOnDevnet({ signature, snapshotId, fingerprint });
    assert.equal(verified.status, 'verified');
    assert.equal(verified.slot, 123);
  });
});

test('Devnet RPC validation accepts provider hostnames that include a devnet marker', async () => {
  await withMockedDevnet(makeTransaction(), async () => {
    const result = await verifyFingerprintOnDevnet({ signature, snapshotId, fingerprint });
    assert.equal(result.status, 'verified');
  }, 'https://solana-devnet.example-provider.test/rpc');
});

test('Devnet registration rejects an unexpected signer or a different memo fingerprint', async () => {
  await withMockedDevnet(makeTransaction({ signer: 'Vote111111111111111111111111111111111111111' }), async () => {
    await assert.rejects(
      confirmFingerprintRegistration({ signature, snapshotId, fingerprint }),
      /not signed by CryptInfo/,
    );
  });
  await withMockedDevnet(makeTransaction({ memo: `cryptinfo:v1:${snapshotId}:${'b'.repeat(64)}` }), async () => {
    await assert.rejects(
      confirmFingerprintRegistration({ signature, snapshotId, fingerprint }),
      /memo does not match/,
    );
  });
});

test('Devnet registration rejects a failed on-chain transaction', async () => {
  await withMockedDevnet(makeTransaction({ error: { InstructionError: [0, 'Custom'] } }), async () => {
    await assert.rejects(
      confirmFingerprintRegistration({ signature, snapshotId, fingerprint }),
      /transaction failed on Devnet/,
    );
  });
});

test('prepared registration returns Phantom-compatible Base58 message bytes', async () => {
  const originalFetch = globalThis.fetch;
  const originalRpcUrl = process.env.SOLANA_RPC_URL;
  const originalAuthority = process.env.SOLANA_AUTHORITY_ADDRESS;
  process.env.SOLANA_RPC_URL = 'https://api.devnet.solana.com';
  process.env.SOLANA_AUTHORITY_ADDRESS = authorityAddress;
  globalThis.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.method, 'getLatestBlockhash');
    return {
      ok: true,
      json: async () => ({ result: { value: { blockhash: authorityAddress, lastValidBlockHeight: 123 } } }),
    };
  };

  try {
    const prepared = await prepareFingerprintRegistration({ snapshotId, fingerprint, walletAddress: authorityAddress });
    const decodedMessage = decodeBase58Bytes(prepared.transactionBase58);
    const compiledMessage = getCompiledTransactionMessageDecoder().decode(decodedMessage);
    assert.equal(compiledMessage.instructions.length, 1);
    assert.equal(compiledMessage.staticAccounts[compiledMessage.instructions[0].programAddressIndex], MEMO_PROGRAM_ADDRESS);
    assert.equal(Buffer.from(compiledMessage.instructions[0].data).toString('utf8'), `cryptinfo:v1:${snapshotId}:${fingerprint}`);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalRpcUrl === undefined) delete process.env.SOLANA_RPC_URL;
    else process.env.SOLANA_RPC_URL = originalRpcUrl;
    if (originalAuthority === undefined) delete process.env.SOLANA_AUTHORITY_ADDRESS;
    else process.env.SOLANA_AUTHORITY_ADDRESS = originalAuthority;
  }
});

