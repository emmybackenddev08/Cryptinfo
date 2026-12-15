import MediaCommentary from '../models/mediaCommentary.js';
import { createSha256Fingerprint } from '../utils/fingerprint.js';
import {
  prepareFingerprintRegistration,
  confirmFingerprintRegistration,
  verifyFingerprintOnDevnet,
} from './solanaService.js';

function createNotFoundError() {
  const error = new Error('Analyst commentary not found.');
  error.status = 404;
  error.publicMessage = error.message;
  return error;
}

function createCommentaryPayload(commentary) {
  return {
    title: commentary.title,
    content: commentary.content,
    authorName: commentary.authorName,
    authorRole: commentary.authorRole ?? null,
    sourceLinks: commentary.sourceLinks ?? [],
    relatedCoinIds: commentary.relatedCoinIds ?? [],
    copyrightNotice: commentary.copyrightNotice,
    license: commentary.license,
    publishedAt: commentary.publishedAt,
  };
}

async function createAnalystCommentary(input) {
  const publishedAt = new Date();
  const payload = { ...input, publishedAt };
  const fingerprint = createSha256Fingerprint(payload);

  return MediaCommentary.create({
    ...payload,
    hashAlgorithm: 'SHA-256',
    fingerprint,
  });
}

async function getAnalystCommentary({ limit, coinId }) {
  const filter = coinId ? { relatedCoinIds: coinId } : {};
  return MediaCommentary.find(filter)
    .sort({ publishedAt: -1 })
    .limit(limit)
    .lean();
}

async function getAnalystCommentaryById(id) {
  const commentary = await MediaCommentary.findById(id).lean();
  if (!commentary) throw createNotFoundError();
  return commentary;
}

async function prepareAnalystCommentaryRegistration(id, walletAddress) {
  if (walletAddress !== process.env.SOLANA_AUTHORITY_ADDRESS?.trim()) {
    const error = new Error('Connect the configured CryptInfo Phantom Devnet wallet before registering.');
    error.status = 403;
    error.publicMessage = error.message;
    throw error;
  }

  const commentary = await MediaCommentary.findById(id);
  if (!commentary) throw createNotFoundError();

  const memoId = `commentary-${commentary.id}`;
  if (commentary.solanaTransactionSignature) {
    const existingRegistration = await verifyFingerprintOnDevnet({
      snapshotId: memoId,
      fingerprint: commentary.fingerprint,
      signature: commentary.solanaTransactionSignature,
    });
    if (existingRegistration.status === 'verified') {
      return {
        alreadyRegistered: true,
        id: commentary.id,
        fingerprint: commentary.fingerprint,
        cluster: commentary.solanaCluster,
        status: 'submitted',
        submittedAt: commentary.solanaSubmittedAt,
        transactionSignature: commentary.solanaTransactionSignature,
        explorerUrl: `https://explorer.solana.com/tx/${commentary.solanaTransactionSignature}?cluster=devnet`,
      };
    }
  }

  const prepared = await prepareFingerprintRegistration({
    snapshotId: memoId,
    fingerprint: commentary.fingerprint,
    walletAddress,
  });
  return { ...prepared, alreadyRegistered: false };
}

async function confirmAnalystCommentaryRegistration(id, signature) {
  const commentary = await MediaCommentary.findById(id);
  if (!commentary) throw createNotFoundError();

  const registration = await confirmFingerprintRegistration({
    signature,
    snapshotId: `commentary-${commentary.id}`,
    fingerprint: commentary.fingerprint,
  });
  commentary.solanaCluster = 'devnet';
  commentary.solanaTransactionSignature = signature;
  commentary.solanaAuthorityAddress = registration.authorityAddress;
  commentary.solanaSubmittedAt = new Date();
  return commentary.save();
}

async function verifyAnalystCommentary(id, submittedCommentary) {
  const commentary = await MediaCommentary.findById(id).lean();
  if (!commentary) throw createNotFoundError();

  const computedFingerprint = createSha256Fingerprint(createCommentaryPayload(submittedCommentary));
  const fingerprintMatches = computedFingerprint === commentary.fingerprint;
  const hasRegistrationRecord = Boolean(
    commentary.solanaCluster === 'devnet' && commentary.solanaTransactionSignature
  );
  const chainVerification = hasRegistrationRecord
    ? await verifyFingerprintOnDevnet({
        snapshotId: `commentary-${commentary._id.toString()}`,
        fingerprint: commentary.fingerprint,
        signature: commentary.solanaTransactionSignature,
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
    id: commentary._id,
    verified: fingerprintMatches && registered,
    fingerprintMatches,
    computedFingerprint,
    fingerprint: commentary.fingerprint,
    registered,
    author: {
      name: commentary.authorName,
      role: commentary.authorRole,
    },
    copyrightNotice: commentary.copyrightNotice,
    license: commentary.license,
    solanaRegistration: hasRegistrationRecord
      ? {
          cluster: commentary.solanaCluster,
          status: 'submitted',
          submittedAt: commentary.solanaSubmittedAt,
          transactionSignature: commentary.solanaTransactionSignature,
          explorerUrl: `https://explorer.solana.com/tx/${commentary.solanaTransactionSignature}?cluster=devnet`,
          chainVerification,
        }
      : null,
  };
}

export {
  createAnalystCommentary,
  getAnalystCommentary,
  getAnalystCommentaryById,
  prepareAnalystCommentaryRegistration,
  confirmAnalystCommentaryRegistration,
  verifyAnalystCommentary,
};
