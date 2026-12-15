import {
  createSolanaSnapshot as saveSolanaSnapshot,
  getSolanaSnapshotById,
  getRecentSolanaSnapshots,
  prepareSolanaSnapshotRegistration as prepareSnapshotRegistration,
  confirmSolanaSnapshotRegistration as confirmSnapshotRegistration,
  verifySolanaSnapshot as checkSolanaSnapshot,
} from '../services/snapshotService.js';

function createInputError(message) {
  const error = new Error(message);
  error.status = 400;
  error.publicMessage = message;
  return error;
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }

  const number = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^\d+$/.test(value)
      ? Number(value)
      : NaN;

  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

async function createSolanaSnapshot(req, res, next) {
  const body = req.body ?? {};
  const currency = body.currency ?? 'usd';
  const page = parsePositiveInteger(body.page, 1);
  const perPage = parsePositiveInteger(body.perPage, 100);
  const rawAttribution = body.attribution;

  if (typeof currency !== 'string' || !/^[a-zA-Z]{2,10}$/.test(currency)) {
    return next(createInputError('currency must be a 2 to 10 letter code, such as usd.'));
  }

  if (page === null) {
    return next(createInputError('page must be a positive integer.'));
  }

  if (perPage === null || perPage > 250) {
    return next(createInputError('perPage must be an integer between 1 and 250.'));
  }

  let attribution;
  if (rawAttribution !== undefined) {
    if (!rawAttribution || typeof rawAttribution !== 'object' || Array.isArray(rawAttribution)) {
      return next(createInputError('attribution must be an object.'));
    }

    const allowedFields = ['creator', 'copyrightNotice', 'license'];
    if (Object.keys(rawAttribution).some((key) => !allowedFields.includes(key))) {
      return next(createInputError('attribution may contain creator, copyrightNotice, and license only.'));
    }

    const maxLengths = { creator: 120, copyrightNotice: 300, license: 120 };
    attribution = {};
    for (const field of allowedFields) {
      const value = rawAttribution[field];
      if (value === undefined) continue;
      if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLengths[field]) {
        return next(createInputError(`attribution.${field} must be a non-empty string of at most ${maxLengths[field]} characters.`));
      }
      attribution[field] = value.trim();
    }
    if (Object.keys(attribution).length === 0) attribution = undefined;
  }

  try {
    const snapshot = await saveSolanaSnapshot({
      currency: currency.toLowerCase(),
      page,
      perPage,
      attribution,
    });

    return res.status(201).json({
      id: snapshot.id,
      source: snapshot.source,
      category: snapshot.category,
      currency: snapshot.currency,
      page: snapshot.page,
      perPage: snapshot.perPage,
      count: snapshot.count,
      retrievedAt: snapshot.retrievedAt,
      recordedAt: snapshot.createdAt,
      hashAlgorithm: snapshot.hashAlgorithm,
      fingerprint: snapshot.fingerprint,
      attribution: snapshot.attribution ?? null,
    });
  } catch (error) {
    return next(error);
  }
}

async function listSolanaSnapshots(req, res, next) {
  const limit = parsePositiveInteger(req.query.limit, 10);

  if (limit === null || limit > 50) {
    return next(createInputError('limit must be an integer between 1 and 50.'));
  }

  try {
    const snapshots = await getRecentSolanaSnapshots(limit);

    return res.status(200).json({
      count: snapshots.length,
      data: snapshots.map((snapshot) => ({
        id: snapshot._id,
        source: snapshot.source,
        category: snapshot.category,
        currency: snapshot.currency,
        page: snapshot.page,
        perPage: snapshot.perPage,
        count: snapshot.count,
        retrievedAt: snapshot.retrievedAt,
        recordedAt: snapshot.createdAt,
        hashAlgorithm: snapshot.hashAlgorithm,
        fingerprint: snapshot.fingerprint,
        attribution: snapshot.attribution ?? null,
        solanaRegistration: snapshot.solanaTransactionSignature
          ? {
              cluster: snapshot.solanaCluster,
              authorityAddress: snapshot.solanaAuthorityAddress,
              status: snapshot.solanaSubmissionStatus,
              submittedAt: snapshot.solanaSubmittedAt,
              transactionSignature: snapshot.solanaTransactionSignature,
              explorerUrl: `https://explorer.solana.com/tx/${snapshot.solanaTransactionSignature}?cluster=devnet`,
            }
          : null,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

async function prepareSnapshotOnSolana(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return next(createInputError('snapshot id must be a valid MongoDB ObjectId.'));
  }

  const walletAddress = req.body?.walletAddress;
  if (typeof walletAddress !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(walletAddress)) {
    return next(createInputError('walletAddress must be a valid Solana public address.'));
  }

  try {
    const result = await prepareSnapshotRegistration(req.params.id, walletAddress);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function confirmSnapshotOnSolana(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return next(createInputError('snapshot id must be a valid MongoDB ObjectId.'));
  }

  const signature = req.body?.signature;
  if (typeof signature !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(signature.trim())) {
    return next(createInputError('signature must be a valid Base58 Solana transaction signature.'));
  }

  try {
    const snapshot = await confirmSnapshotRegistration(req.params.id, signature.trim());
    const transactionSignature = snapshot.solanaTransactionSignature;
    return res.status(200).json({
      id: snapshot.id,
      fingerprint: snapshot.fingerprint,
      cluster: snapshot.solanaCluster,
      authorityAddress: snapshot.solanaAuthorityAddress,
      status: snapshot.solanaSubmissionStatus,
      submittedAt: snapshot.solanaSubmittedAt,
      transactionSignature,
      explorerUrl: `https://explorer.solana.com/tx/${transactionSignature}?cluster=devnet`,
    });
  } catch (error) {
    return next(error);
  }
}

async function verifySnapshot(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return next(createInputError('snapshot id must be a valid MongoDB ObjectId.'));
  }

  const snapshotData = req.body?.snapshotData;
  if (!snapshotData || typeof snapshotData !== 'object' || Array.isArray(snapshotData)) {
    return next(createInputError('snapshotData must contain the snapshot metadata and marketData array to verify.'));
  }

  if (snapshotData.source !== 'CoinGecko' || snapshotData.category !== 'solana-ecosystem') {
    return next(createInputError('snapshotData must identify CoinGecko Solana ecosystem data.'));
  }

  if (typeof snapshotData.currency !== 'string' || !/^[a-zA-Z]{2,10}$/.test(snapshotData.currency)) {
    return next(createInputError('snapshotData.currency must be a 2 to 10 letter code.'));
  }

  if (
    !Number.isSafeInteger(snapshotData.page) || snapshotData.page < 1
    || !Number.isSafeInteger(snapshotData.perPage) || snapshotData.perPage < 1 || snapshotData.perPage > 250
  ) {
    return next(createInputError('snapshotData.page and perPage must be valid positive integers; perPage cannot exceed 250.'));
  }

  if (
    !Array.isArray(snapshotData.marketData)
    || snapshotData.marketData.length === 0
    || snapshotData.marketData.length > 250
    || snapshotData.count !== snapshotData.marketData.length
    || snapshotData.marketData.some((record) => !record || typeof record !== 'object' || Array.isArray(record))
  ) {
    return next(createInputError('snapshotData.marketData must be an array of 1 to 250 records, and count must match its length.'));
  }

  if (typeof snapshotData.retrievedAt !== 'string' || Number.isNaN(Date.parse(snapshotData.retrievedAt))) {
    return next(createInputError('snapshotData.retrievedAt must be a valid ISO date string.'));
  }

  if (snapshotData.attribution !== undefined && (
    !snapshotData.attribution
    || typeof snapshotData.attribution !== 'object'
    || Array.isArray(snapshotData.attribution)
  )) {
    return next(createInputError('snapshotData.attribution must be an object when provided.'));
  }

  try {
    const result = await checkSolanaSnapshot(req.params.id, snapshotData);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function getSnapshot(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return next(createInputError('snapshot id must be a valid MongoDB ObjectId.'));
  }

  try {
    const snapshot = await getSolanaSnapshotById(req.params.id);
    return res.status(200).json({
      id: snapshot._id,
      source: snapshot.source,
      category: snapshot.category,
      currency: snapshot.currency,
      page: snapshot.page,
      perPage: snapshot.perPage,
      count: snapshot.count,
      retrievedAt: snapshot.retrievedAt,
      recordedAt: snapshot.createdAt,
      hashAlgorithm: snapshot.hashAlgorithm,
      fingerprint: snapshot.fingerprint,
      attribution: snapshot.attribution ?? null,
      marketData: snapshot.marketData,
      solanaRegistration: snapshot.solanaTransactionSignature
        ? {
            cluster: snapshot.solanaCluster,
            authorityAddress: snapshot.solanaAuthorityAddress,
            status: snapshot.solanaSubmissionStatus,
            submittedAt: snapshot.solanaSubmittedAt,
            transactionSignature: snapshot.solanaTransactionSignature,
            explorerUrl: `https://explorer.solana.com/tx/${snapshot.solanaTransactionSignature}?cluster=devnet`,
          }
        : null,
    });
  } catch (error) {
    return next(error);
  }
}

export {
  createSolanaSnapshot,
  getSnapshot,
  listSolanaSnapshots,
  prepareSnapshotOnSolana,
  confirmSnapshotOnSolana,
  verifySnapshot,
};
