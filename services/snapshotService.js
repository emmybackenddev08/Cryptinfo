import MarketSnapshot from '../models/marketSnapshot.js';
import getMarkets from './coingeckoService.js';
import { createSnapshotFingerprint } from '../utils/fingerprint.js';
import {
  registerFingerprintOnDevnet,
  verifyFingerprintOnDevnet,
} from './solanaService.js';

async function createSolanaSnapshot({ currency, page, perPage, attribution }) {
  const marketResult = await getMarkets({
    currency,
    page,
    perPage,
    category: 'solana-ecosystem',
    fresh: true,
  });
  const marketData = marketResult.data;

  if (!Array.isArray(marketData) || marketData.length === 0) {
    const error = new Error('CoinGecko returned no market records for this snapshot.');
    error.status = 502;
    error.publicMessage = error.message;
    throw error;
  }

  const snapshotData = {
    source: 'CoinGecko',
    category: 'solana-ecosystem',
    currency,
    page,
    perPage,
    count: marketData.length,
    retrievedAt: new Date(marketResult.retrievedAt),
    marketData,
    ...(attribution ? { attribution } : {}),
  };
  const fingerprint = createSnapshotFingerprint(snapshotData);

  return MarketSnapshot.create({
    ...snapshotData,
    hashAlgorithm: 'SHA-256',
    fingerprint,
  });
}

function getRecentSolanaSnapshots(limit) {
  return MarketSnapshot.find({ category: 'solana-ecosystem' })
    .select('-marketData')
    .sort({ retrievedAt: -1 })
    .limit(limit)
    .lean();
}

async function getSolanaSnapshotById(snapshotId) {
  const snapshot = await MarketSnapshot.findById(snapshotId).lean();
  if (!snapshot) {
    const error = new Error('Snapshot not found.');
    error.status = 404;
    error.publicMessage = error.message;
    throw error;
  }

  return snapshot;
}

async function verifySolanaSnapshot(snapshotId, submittedSnapshot) {
  const snapshot = await MarketSnapshot.findById(snapshotId)
    .select('source category retrievedAt hashAlgorithm fingerprint solanaCluster solanaTransactionSignature solanaSubmissionStatus solanaSubmittedAt')
    .lean();

  if (!snapshot) {
    const error = new Error('Snapshot not found.');
    error.status = 404;
    error.publicMessage = error.message;
    throw error;
  }

  const computedFingerprint = createSnapshotFingerprint(submittedSnapshot);
  const fingerprintMatches = computedFingerprint === snapshot.fingerprint;
  const hasRegistrationRecord = Boolean(
    snapshot.solanaCluster === 'devnet'
    && snapshot.solanaSubmissionStatus === 'submitted'
    && snapshot.solanaTransactionSignature
  );
  const chainVerification = hasRegistrationRecord
    ? await verifyFingerprintOnDevnet({
        snapshotId: snapshot._id.toString(),
        fingerprint: snapshot.fingerprint,
        signature: snapshot.solanaTransactionSignature,
      })
    : {
        transactionFound: false,
        transactionSucceeded: false,
        memoMatches: false,
        slot: null,
        status: 'not_registered',
      };
  const registered = hasRegistrationRecord && chainVerification.status === 'verified';

  return {
    id: snapshot._id,
    verified: fingerprintMatches && registered,
    fingerprintMatches,
    registered,
    hashAlgorithm: snapshot.hashAlgorithm,
    fingerprint: snapshot.fingerprint,
    computedFingerprint,
    provenance: {
      source: snapshot.source,
      category: snapshot.category,
      retrievedAt: snapshot.retrievedAt,
    },
    solanaRegistration: hasRegistrationRecord
      ? {
          cluster: snapshot.solanaCluster,
          status: snapshot.solanaSubmissionStatus,
          submittedAt: snapshot.solanaSubmittedAt,
          transactionSignature: snapshot.solanaTransactionSignature,
          explorerUrl: `https://explorer.solana.com/tx/${snapshot.solanaTransactionSignature}?cluster=devnet`,
          chainVerification,
        }
      : null,
  };
}

async function registerSolanaSnapshot(snapshotId) {
  const snapshot = await MarketSnapshot.findById(snapshotId);

  if (!snapshot) {
    const error = new Error('Snapshot not found.');
    error.status = 404;
    error.publicMessage = error.message;
    throw error;
  }

  if (
    snapshot.hashAlgorithm !== 'SHA-256'
    || !/^[a-f0-9]{64}$/.test(snapshot.fingerprint || '')
  ) {
    const error = new Error('This snapshot has no valid SHA-256 fingerprint. Create a new snapshot first.');
    error.status = 409;
    error.publicMessage = error.message;
    throw error;
  }

  if (snapshot.solanaTransactionSignature) {
    return snapshot;
  }

  const signature = await registerFingerprintOnDevnet({
    snapshotId: snapshot.id,
    fingerprint: snapshot.fingerprint,
  });

  snapshot.solanaCluster = 'devnet';
  snapshot.solanaTransactionSignature = signature;
  snapshot.solanaSubmissionStatus = 'submitted';
  snapshot.solanaSubmittedAt = new Date();

  return snapshot.save();
}

export {
  createSolanaSnapshot,
  getSolanaSnapshotById,
  getRecentSolanaSnapshots,
  registerSolanaSnapshot,
  verifySolanaSnapshot,
};
