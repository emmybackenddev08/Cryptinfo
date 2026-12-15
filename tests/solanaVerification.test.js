import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import {
  createKeyPairSignerFromBytes,
  getTransactionDecoder,
  getCompiledTransactionMessageDecoder,
} from '@solana/kit';
import { MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';
import {
  confirmFingerprintRegistration,
  registerFingerprintOnDevnet,
  verifyFingerprintOnDevnet,
} from '../services/solanaService.js';
import MarketSnapshot from '../models/marketSnapshot.js';
import MediaCommentary from '../models/mediaCommentary.js';
import { createCommentaryPayload, verifyAnalystCommentary } from '../services/mediaCommentaryService.js';
import { registerSolanaSnapshot, verifySnapshotByTransactionSignature } from '../services/snapshotService.js';
import { createSha256Fingerprint, createSnapshotFingerprint } from '../utils/fingerprint.js';

const authorityAddress = '11111111111111111111111111111111';
const snapshotId = '0123456789abcdef01234567';
const fingerprint = 'a'.repeat(64);
const signature = '2'.repeat(64);

function createTestSolanaKeypairBytes() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const privateJwk = privateKey.export({ format: 'jwk' });
  const publicJwk = publicKey.export({ format: 'jwk' });
  return Uint8Array.from(Buffer.concat([
    Buffer.from(privateJwk.d, 'base64url'),
    Buffer.from(publicJwk.x, 'base64url'),
  ]));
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

test('server-side Devnet registration signs a Memo transaction and verifies it at finalized commitment', async () => {
  const originalFetch = globalThis.fetch;
  const originalRpcUrl = process.env.SOLANA_RPC_URL;
  const originalAuthority = process.env.SOLANA_AUTHORITY_ADDRESS;
  const originalSecretKey = process.env.SOLANA_SECRET_KEY;

  const keypairBytes = createTestSolanaKeypairBytes();
  const signer = await createKeyPairSignerFromBytes(keypairBytes);
  process.env.SOLANA_RPC_URL = 'https://api.devnet.solana.com';
  process.env.SOLANA_AUTHORITY_ADDRESS = signer.address;
  process.env.SOLANA_SECRET_KEY = JSON.stringify(Array.from(keypairBytes));

  let sentWireTransaction = null;
  globalThis.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    if (request.method === 'getLatestBlockhash') {
      return {
        ok: true,
        json: async () => ({
          jsonrpc: '2.0',
          id: request.id,
          result: { value: { blockhash: authorityAddress, lastValidBlockHeight: 123 } },
        }),
      };
    }
    if (request.method === 'sendTransaction') {
      sentWireTransaction = request.params[0];
      return {
        ok: true,
        json: async () => ({ jsonrpc: '2.0', id: request.id, result: signature }),
      };
    }
    if (request.method === 'getTransaction') {
      assert.equal(request.params[0], signature);
      return {
        ok: true,
        json: async () => ({
          jsonrpc: '2.0',
          id: request.id,
          result: makeTransaction({ signer: signer.address }),
        }),
      };
    }
    throw new Error(`Unexpected RPC method: ${request.method}`);
  };

  try {
    const registration = await registerFingerprintOnDevnet({ snapshotId, fingerprint });
    assert.equal(registration.transactionSignature, signature);
    assert.equal(registration.authorityAddress, signer.address);
    assert.ok(sentWireTransaction, 'sendTransaction must receive a base64 wire transaction');

    const decodedTx = getTransactionDecoder().decode(Buffer.from(sentWireTransaction, 'base64'));
    const compiledMessage = getCompiledTransactionMessageDecoder().decode(decodedTx.messageBytes);
    assert.equal(compiledMessage.instructions.length, 1);
    assert.equal(
      compiledMessage.staticAccounts[compiledMessage.instructions[0].programAddressIndex],
      MEMO_PROGRAM_ADDRESS,
    );
    assert.equal(
      Buffer.from(compiledMessage.instructions[0].data).toString('utf8'),
      `cryptinfo:v1:${snapshotId}:${fingerprint}`,
    );

    process.env.SOLANA_AUTHORITY_ADDRESS = authorityAddress;
    await assert.rejects(
      registerFingerprintOnDevnet({ snapshotId, fingerprint }),
      /does not match SOLANA_AUTHORITY_ADDRESS/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalRpcUrl === undefined) delete process.env.SOLANA_RPC_URL;
    else process.env.SOLANA_RPC_URL = originalRpcUrl;
    if (originalAuthority === undefined) delete process.env.SOLANA_AUTHORITY_ADDRESS;
    else process.env.SOLANA_AUTHORITY_ADDRESS = originalAuthority;
    if (originalSecretKey === undefined) delete process.env.SOLANA_SECRET_KEY;
    else process.env.SOLANA_SECRET_KEY = originalSecretKey;
  }
});

test('public transaction verification supports both snapshot and commentary memos', async () => {
  const snapshotRecord = {
    _id: snapshotId,
    source: 'CoinGecko',
    category: 'solana-ecosystem',
    currency: 'usd',
    page: 1,
    perPage: 1,
    count: 1,
    retrievedAt: new Date('2026-12-01T10:00:00.000Z'),
    marketData: [{ id: 'solana', current_price: 100 }],
    hashAlgorithm: 'SHA-256',
  };
  snapshotRecord.fingerprint = createSnapshotFingerprint(snapshotRecord);

  const commentaryId = 'fedcba9876543210fedcba98';
  const commentaryRecord = {
    _id: commentaryId,
    title: 'Solana ecosystem research note',
    content: 'Original research content.',
    authorName: 'CryptInfo Research',
    authorRole: 'Research editor',
    sourceLinks: [],
    relatedCoinIds: ['solana'],
    copyrightNotice: '© 2026 CryptInfo',
    license: 'All rights reserved',
    publishedAt: new Date('2026-12-02T12:00:00.000Z'),
    hashAlgorithm: 'SHA-256',
  };
  commentaryRecord.fingerprint = createSha256Fingerprint(createCommentaryPayload(commentaryRecord));

  const originalSnapshotFindById = MarketSnapshot.findById;
  const originalCommentaryFindById = MediaCommentary.findById;
  MarketSnapshot.findById = (id) => ({
    lean: async () => (id === snapshotId ? snapshotRecord : null),
  });
  MediaCommentary.findById = (id) => ({
    lean: async () => (id === commentaryId ? commentaryRecord : null),
  });

  try {
    await withMockedDevnet(
      makeTransaction({ memo: `cryptinfo:v1:${snapshotId}:${snapshotRecord.fingerprint}` }),
      async () => {
        const result = await verifySnapshotByTransactionSignature(signature);
        assert.equal(result.status, 'verified');
        assert.equal(result.recordType, 'snapshot');
        assert.equal(result.snapshotAvailable, true);
        assert.equal(result.commentaryAvailable, false);
        assert.equal(result.snapshot.id, snapshotId);
      },
    );

    await withMockedDevnet(
      makeTransaction({ memo: `cryptinfo:v1:commentary-${commentaryId}:${commentaryRecord.fingerprint}` }),
      async () => {
        const result = await verifySnapshotByTransactionSignature(signature);
        assert.equal(result.status, 'verified');
        assert.equal(result.recordType, 'commentary');
        assert.equal(result.snapshotAvailable, false);
        assert.equal(result.commentaryAvailable, true);
        assert.equal(result.commentary.id, commentaryId);
        assert.equal(result.commentary.title, commentaryRecord.title);
      },
    );

    const tamperedCommentary = { ...commentaryRecord, content: 'Tampered content.' };
    MediaCommentary.findById = () => ({ lean: async () => tamperedCommentary });
    await withMockedDevnet(
      makeTransaction({ memo: `cryptinfo:v1:commentary-${commentaryId}:${commentaryRecord.fingerprint}` }),
      async () => {
        const result = await verifySnapshotByTransactionSignature(signature);
        assert.equal(result.status, 'not_verified');
        assert.equal(result.recordType, 'commentary');
        assert.equal(result.fingerprintMatches, false);
      },
    );
  } finally {
    MarketSnapshot.findById = originalSnapshotFindById;
    MediaCommentary.findById = originalCommentaryFindById;
  }
});

test('registerSolanaSnapshot returns alreadyRegistered metadata including authorityAddress when already verified on Devnet', async () => {
  const existingSnapshot = {
    _id: snapshotId,
    hashAlgorithm: 'SHA-256',
    fingerprint,
    solanaCluster: 'devnet',
    solanaAuthorityAddress: authorityAddress,
    solanaSubmissionStatus: 'submitted',
    solanaSubmittedAt: new Date('2026-12-01T10:05:00.000Z'),
    solanaTransactionSignature: signature,
  };

  const originalFindById = MarketSnapshot.findById;
  MarketSnapshot.findById = () => ({ lean: async () => existingSnapshot });
  try {
    await withMockedDevnet(makeTransaction(), async () => {
      const result = await registerSolanaSnapshot(snapshotId);
      assert.equal(result.alreadyRegistered, true);
      assert.equal(result.authorityAddress, authorityAddress);
      assert.equal(result.transactionSignature, signature);
    });
  } finally {
    MarketSnapshot.findById = originalFindById;
  }
});

test('verifyAnalystCommentary returns unable_to_verify instead of throwing 503 when Devnet RPC is unreachable', async () => {
  const commentaryId = 'fedcba9876543210fedcba98';
  const submitted = {
    title: 'Solana ecosystem research note',
    content: 'Original research content.',
    authorName: 'CryptInfo Research',
    authorRole: 'Research editor',
    sourceLinks: [],
    relatedCoinIds: ['solana'],
    copyrightNotice: '© 2026 CryptInfo',
    license: 'All rights reserved',
    publishedAt: new Date('2026-12-02T12:00:00.000Z'),
  };
  const commentaryRecord = {
    ...submitted,
    _id: commentaryId,
    hashAlgorithm: 'SHA-256',
    fingerprint: createSha256Fingerprint(createCommentaryPayload(submitted)),
    solanaCluster: 'devnet',
    solanaTransactionSignature: signature,
  };

  const originalFindById = MediaCommentary.findById;
  const originalFetch = globalThis.fetch;
  const originalRpcUrl = process.env.SOLANA_RPC_URL;
  const originalAuthority = process.env.SOLANA_AUTHORITY_ADDRESS;
  MediaCommentary.findById = () => ({ lean: async () => commentaryRecord });
  process.env.SOLANA_RPC_URL = 'https://api.devnet.solana.com';
  process.env.SOLANA_AUTHORITY_ADDRESS = authorityAddress;
  globalThis.fetch = async () => {
    throw new Error('RPC timeout');
  };

  try {
    const result = await verifyAnalystCommentary(commentaryId, submitted);
    assert.equal(result.fingerprintMatches, true);
    assert.equal(result.registered, false);
    assert.equal(result.verified, false);
    assert.equal(result.solanaRegistration.chainVerification.status, 'unable_to_verify');
  } finally {
    MediaCommentary.findById = originalFindById;
    globalThis.fetch = originalFetch;
    if (originalRpcUrl === undefined) delete process.env.SOLANA_RPC_URL;
    else process.env.SOLANA_RPC_URL = originalRpcUrl;
    if (originalAuthority === undefined) delete process.env.SOLANA_AUTHORITY_ADDRESS;
    else process.env.SOLANA_AUTHORITY_ADDRESS = originalAuthority;
  }
});

