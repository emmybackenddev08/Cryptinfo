import MarketSnapshot from '../models/marketSnapshot.js';
import MediaCommentary from '../models/mediaCommentary.js';
import getMarkets from './coingeckoService.js';
import { createCommentaryPayload } from './mediaCommentaryService.js';
import { createSha256Fingerprint, createSnapshotFingerprint } from '../utils/fingerprint.js';
import {
  getFingerprintRegistrationFromDevnet,
  registerFingerprintOnDevnet,
  verifyDevnetRegistrationSafe,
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
    chainVerification = await verifyDevnetRegistrationSafe({
      snapshotId: snapshot._id.toString(),
      fingerprint: snapshot.fingerprint,
      signature: snapshot.solanaTransactionSignature,
    });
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
      message: 'This successful transaction does not contain a valid CryptInfo fingerprint.',
      transactionFound: true,
      transactionSucceeded: true,
      snapshotAvailable: false,
      commentaryAvailable: false,
      transactionSignature: signature,
      slot: registration.slot,
      blockTime: registration.blockTime,
      explorerUrl,
    };
  }

  const isCommentary = registration.snapshotId.startsWith('commentary-');
  const recordId = isCommentary
    ? registration.snapshotId.slice('commentary-'.length)
    : registration.snapshotId;
  const recordLabel = isCommentary ? 'commentary' : 'snapshot';

  let record;
  try {
    record = isCommentary
      ? await MediaCommentary.findById(recordId).lean()
      : await MarketSnapshot.findById(recordId).lean();
  } catch {
    const error = new Error(`The transaction was found, but CryptInfo could not retrieve the ${recordLabel} from MongoDB.`);
    error.status = 503;
    error.publicMessage = error.message;
    throw error;
  }

  if (!record) {
    return {
      status: 'unable_to_verify',
      recordType: recordLabel,
      message: `The Devnet transaction is valid, but CryptInfo no longer has the matching ${recordLabel} record in MongoDB.`,
      transactionFound: true,
      transactionSucceeded: true,
      snapshotAvailable: false,
      commentaryAvailable: false,
      ...(isCommentary ? { commentaryId: recordId } : { snapshotId: recordId }),
      onChainFingerprint: registration.fingerprint,
      transactionSignature: signature,
      slot: registration.slot,
      blockTime: registration.blockTime,
      explorerUrl,
    };
  }

  const computedFingerprint = isCommentary
    ? createSha256Fingerprint(createCommentaryPayload(record))
    : createSnapshotFingerprint(record);
  const fingerprintMatches = computedFingerprint === registration.fingerprint;
  const storedFingerprintMatches = record.fingerprint === registration.fingerprint;

  return {
    status: fingerprintMatches ? 'verified' : 'not_verified',
    recordType: recordLabel,
    message: fingerprintMatches
      ? `The saved ${recordLabel} matches the fingerprint recorded in this successful Solana Devnet transaction.`
      : `The saved ${recordLabel} does not match the fingerprint recorded in this Solana Devnet transaction.`,
    transactionFound: true,
    transactionSucceeded: true,
    authorityMatches: true,
    authorityAddress: registration.authorityAddress,
    snapshotAvailable: !isCommentary,
    commentaryAvailable: isCommentary,
    fingerprintMatches,
    storedFingerprintMatches,
    ...(isCommentary
      ? {
          commentary: {
            id: record._id,
            title: record.title,
            author: { name: record.authorName, role: record.authorRole },
            publishedAt: record.publishedAt,
            copyrightNotice: record.copyrightNotice,
            license: record.license,
            hashAlgorithm: record.hashAlgorithm,
          },
        }
      : {
          snapshot: {
            id: record._id,
            source: record.source,
            category: record.category,
            currency: record.currency,
            count: record.count,
            retrievedAt: record.retrievedAt,
            hashAlgorithm: record.hashAlgorithm,
          },
        }),
    onChainFingerprint: registration.fingerprint,
    computedFingerprint,
    transactionSignature: signature,
    slot: registration.slot,
    blockTime: registration.blockTime,
    explorerUrl,
  };
}

async function registerSolanaSnapshot(snapshotId) {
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
        authorityAddress: snapshot.solanaAuthorityAddress ?? existingRegistration.authorityAddress ?? null,
        status: snapshot.solanaSubmissionStatus,
        submittedAt: snapshot.solanaSubmittedAt,
        transactionSignature: snapshot.solanaTransactionSignature,
        explorerUrl: `https://explorer.solana.com/tx/${snapshot.solanaTransactionSignature}?cluster=devnet`,
      };
    }
  }

  let registration;
  try {
    registration = await registerFingerprintOnDevnet({
      snapshotId: snapshot._id.toString(),
      fingerprint: snapshot.fingerprint,
    });
  } catch (error) {
    if (error.status === 503 && error.transactionSignature) {
      const pendingSnapshot = await MarketSnapshot.findById(snapshotId);
      if (pendingSnapshot) {
        pendingSnapshot.solanaCluster = 'devnet';
        pendingSnapshot.solanaTransactionSignature = error.transactionSignature;
        pendingSnapshot.solanaAuthorityAddress = error.authorityAddress ?? null;
        pendingSnapshot.solanaSubmissionStatus = 'submitted';
        pendingSnapshot.solanaSubmittedAt = new Date();
        await pendingSnapshot.save();
      }
    }
    throw error;
  }

  const updatedSnapshot = await MarketSnapshot.findById(snapshotId);
  if (!updatedSnapshot) {
    const error = new Error('Snapshot not found.');
    error.status = 404;
    error.publicMessage = error.message;
    throw error;
  }
  updatedSnapshot.solanaCluster = 'devnet';
  updatedSnapshot.solanaTransactionSignature = registration.transactionSignature;
  updatedSnapshot.solanaAuthorityAddress = registration.authorityAddress;
  updatedSnapshot.solanaSubmissionStatus = 'submitted';
  updatedSnapshot.solanaSubmittedAt = new Date();
  await updatedSnapshot.save();
  return updatedSnapshot;
}

export {
  createSolanaSnapshot,
  getSolanaSnapshotById,
  getRecentSolanaSnapshots,
  registerSolanaSnapshot,
  verifySnapshotByTransactionSignature,
  verifySolanaSnapshot,
};
