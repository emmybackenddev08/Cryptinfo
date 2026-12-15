import MarketSnapshot from '../models/marketSnapshot.js';
import getMarkets from './coingeckoService.js';
import { createSnapshotFingerprint } from '../utils/fingerprint.js';
import {
  getFingerprintRegistrationFromDevnet,
  prepareFingerprintRegistration,
  confirmFingerprintRegistration,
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
  let chainVerification = {
        transactionFound: false,
        transactionSucceeded: false,
        memoMatches: false,
        slot: null,
        status: 'not_registered',
      };
  if (hasRegistrationRecord) {
    try {
      chainVerification = await verifyFingerprintOnDevnet({
        snapshotId: snapshot._id.toString(),
        fingerprint: snapshot.fingerprint,
        signature: snapshot.solanaTransactionSignature,
      });
    } catch (error) {
      if (error.status !== 503) throw error;
      chainVerification = {
        transactionFound: false,
        transactionSucceeded: false,
        memoMatches: false,
        slot: null,
        status: 'unable_to_verify',
        message: error.publicMessage || 'Solana Devnet is temporarily unavailable.',
      };
    }
  }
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

async function verifySnapshotByTransactionSignature(signature) {
  const registration = await getFingerprintRegistrationFromDevnet(signature);
  const explorerUrl = `https://explorer.solana.com/tx/${signature}?cluster=devnet`;

  if (!registration.transactionFound) {
    return {
      status: 'unable_to_verify',
      message: 'Solana Devnet has not returned a finalized transaction for this signature yet.',
      transactionFound: false,
      snapshotAvailable: false,
      transactionSignature: signature,
      explorerUrl,
    };
  }

  if (!registration.transactionSucceeded) {
    return {
      status: 'not_verified',
      message: 'The Solana transaction did not succeed.',
      transactionFound: true,
      transactionSucceeded: false,
      snapshotAvailable: false,
      transactionSignature: signature,
      slot: registration.slot,
      blockTime: registration.blockTime,
      explorerUrl,
    };
  }

  if (!registration.authorityMatches) {
    return {
      status: 'not_verified',
      message: 'The transaction was not signed by CryptInfo’s configured Devnet wallet.',
      transactionFound: true,
      transactionSucceeded: true,
      authorityMatches: false,
      snapshotAvailable: false,
      transactionSignature: signature,
      slot: registration.slot,
      blockTime: registration.blockTime,
      explorerUrl,
    };
  }

  if (!registration.snapshotId || !registration.fingerprint) {
    return {
      status: 'not_verified',
      message: 'This successful transaction does not contain a valid CryptInfo snapshot fingerprint.',
      transactionFound: true,
      transactionSucceeded: true,
      snapshotAvailable: false,
      transactionSignature: signature,
      slot: registration.slot,
      blockTime: registration.blockTime,
      explorerUrl,
    };
  }

  let snapshot;
  try {
    snapshot = await MarketSnapshot.findById(registration.snapshotId).lean();
  } catch {
    const error = new Error('The transaction was found, but CryptInfo could not retrieve the snapshot from MongoDB.');
    error.status = 503;
    error.publicMessage = error.message;
    throw error;
  }
  if (!snapshot) {
    return {
      status: 'unable_to_verify',
      message: 'The Devnet transaction is valid, but CryptInfo no longer has the matching snapshot data in MongoDB.',
      transactionFound: true,
      transactionSucceeded: true,
      snapshotAvailable: false,
      snapshotId: registration.snapshotId,
      onChainFingerprint: registration.fingerprint,
      transactionSignature: signature,
      slot: registration.slot,
      blockTime: registration.blockTime,
      explorerUrl,
    };
  }

  const computedFingerprint = createSnapshotFingerprint(snapshot);
  const fingerprintMatches = computedFingerprint === registration.fingerprint;
  const storedFingerprintMatches = snapshot.fingerprint === registration.fingerprint;

  return {
    status: fingerprintMatches ? 'verified' : 'not_verified',
    message: fingerprintMatches
      ? 'The saved snapshot matches the fingerprint recorded in this successful Solana Devnet transaction.'
      : 'The saved snapshot does not match the fingerprint recorded in this Solana Devnet transaction.',
    transactionFound: true,
    transactionSucceeded: true,
    authorityMatches: true,
    authorityAddress: registration.authorityAddress,
    snapshotAvailable: true,
    fingerprintMatches,
    storedFingerprintMatches,
    snapshot: {
      id: snapshot._id,
      source: snapshot.source,
      category: snapshot.category,
      currency: snapshot.currency,
      count: snapshot.count,
      retrievedAt: snapshot.retrievedAt,
      hashAlgorithm: snapshot.hashAlgorithm,
    },
    onChainFingerprint: registration.fingerprint,
    computedFingerprint,
    transactionSignature: signature,
    slot: registration.slot,
    blockTime: registration.blockTime,
    explorerUrl,
  };
}

async function prepareSolanaSnapshotRegistration(snapshotId, walletAddress) {
  if (walletAddress !== process.env.SOLANA_AUTHORITY_ADDRESS?.trim()) {
    const error = new Error('Connect the configured CryptInfo Phantom Devnet wallet before registering.');
    error.status = 403;
    error.publicMessage = error.message;
    throw error;
  }

  const snapshot = await MarketSnapshot.findById(snapshotId).lean();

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
    const existingRegistration = await verifyFingerprintOnDevnet({
      snapshotId: snapshot._id.toString(),
      fingerprint: snapshot.fingerprint,
      signature: snapshot.solanaTransactionSignature,
    });
    if (existingRegistration.status === 'verified') {
      return {
        alreadyRegistered: true,
        id: snapshot._id,
        fingerprint: snapshot.fingerprint,
        cluster: snapshot.solanaCluster,
        status: snapshot.solanaSubmissionStatus,
        submittedAt: snapshot.solanaSubmittedAt,
        transactionSignature: snapshot.solanaTransactionSignature,
        explorerUrl: `https://explorer.solana.com/tx/${snapshot.solanaTransactionSignature}?cluster=devnet`,
      };
    }
  }

  const prepared = await prepareFingerprintRegistration({
    snapshotId: snapshot._id.toString(),
    fingerprint: snapshot.fingerprint,
    walletAddress,
  });

  return { ...prepared, alreadyRegistered: false };
}

async function confirmSolanaSnapshotRegistration(snapshotId, signature) {
  const snapshot = await MarketSnapshot.findById(snapshotId);
  if (!snapshot) {
    const error = new Error('Snapshot not found.');
    error.status = 404;
    error.publicMessage = error.message;
    throw error;
  }

  const registration = await confirmFingerprintRegistration({
    signature,
    snapshotId: snapshot._id.toString(),
    fingerprint: snapshot.fingerprint,
  });

  snapshot.solanaCluster = 'devnet';
  snapshot.solanaTransactionSignature = signature;
  snapshot.solanaAuthorityAddress = registration.authorityAddress;
  snapshot.solanaSubmissionStatus = 'submitted';
  snapshot.solanaSubmittedAt = new Date();

  await snapshot.save();
  return snapshot;
}

export {
  createSolanaSnapshot,
  getSolanaSnapshotById,
  getRecentSolanaSnapshots,
  prepareSolanaSnapshotRegistration,
  confirmSolanaSnapshotRegistration,
  verifySnapshotByTransactionSignature,
  verifySolanaSnapshot,
};
