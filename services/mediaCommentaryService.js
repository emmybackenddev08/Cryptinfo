import MediaCommentary from '../models/mediaCommentary.js';
import { createSha256Fingerprint } from '../utils/fingerprint.js';
import {
  registerFingerprintOnDevnet,
  verifyDevnetRegistrationSafe,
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

async function registerAnalystCommentary(id) {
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
      return commentary;
    }
  }

  let registration;
  try {
    registration = await registerFingerprintOnDevnet({
      snapshotId: memoId,
      fingerprint: commentary.fingerprint,
    });
  } catch (error) {
    if (error.status === 503 && error.transactionSignature) {
      commentary.solanaCluster = 'devnet';
      commentary.solanaTransactionSignature = error.transactionSignature;
      commentary.solanaAuthorityAddress = error.authorityAddress ?? null;
      commentary.solanaSubmittedAt = new Date();
      await commentary.save();
    }
    throw error;
  }
  commentary.solanaCluster = 'devnet';
  commentary.solanaTransactionSignature = registration.transactionSignature;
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
    ? await verifyDevnetRegistrationSafe({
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
  createCommentaryPayload,
  getAnalystCommentary,
  getAnalystCommentaryById,
  registerAnalystCommentary,
  verifyAnalystCommentary,
};
