import {
  createAnalystCommentary as saveAnalystCommentary,
  getAnalystCommentary as listAnalystCommentary,
  getAnalystCommentaryById,
  prepareAnalystCommentaryRegistration,
  confirmAnalystCommentaryRegistration,
  verifyAnalystCommentary as checkAnalystCommentary,
} from '../services/mediaCommentaryService.js';

function inputError(message) {
  const error = new Error(message);
  error.status = 400;
  error.publicMessage = message;
  return error;
}

function parseCommentaryInput(body, requirePublishedAt = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: inputError('Request body must be a JSON object.') };
  }

  const textFields = {
    title: { required: true, max: 200 },
    content: { required: true, max: 15_000 },
    authorName: { required: true, max: 120 },
    authorRole: { required: false, max: 120 },
    copyrightNotice: { required: true, max: 300 },
    license: { required: true, max: 120 },
  };
  const normalized = {};

  for (const [field, options] of Object.entries(textFields)) {
    const value = body[field];
    if ((value === undefined || value === null) && !options.required) {
      normalized[field] = null;
      continue;
    }
    if (typeof value !== 'string' || value.trim().length === 0 || value.length > options.max) {
      return { error: inputError(`${field} must be a non-empty string of at most ${options.max} characters.`) };
    }
    normalized[field] = value.trim();
  }

  const sourceLinks = body.sourceLinks ?? [];
  if (!Array.isArray(sourceLinks) || sourceLinks.length > 10) {
    return { error: inputError('sourceLinks must be an array with no more than 10 links.') };
  }
  normalized.sourceLinks = [];
  for (const sourceLink of sourceLinks) {
    if (!sourceLink || typeof sourceLink !== 'object' || Array.isArray(sourceLink)) {
      return { error: inputError('Each source link must contain a title and HTTPS URL.') };
    }
    const title = sourceLink.title;
    const url = sourceLink.url;
    let isHttps = false;
    try {
      isHttps = new URL(url).protocol === 'https:';
    } catch {
      isHttps = false;
    }
    if (
      typeof title !== 'string' || title.trim().length === 0 || title.length > 160
      || typeof url !== 'string' || url.length > 2000 || !isHttps
    ) {
      return { error: inputError('Each source link needs a title and a valid HTTPS URL.') };
    }
    normalized.sourceLinks.push({ title: title.trim(), url: url.trim() });
  }

  const relatedCoinIds = body.relatedCoinIds ?? [];
  if (
    !Array.isArray(relatedCoinIds)
    || relatedCoinIds.length > 20
    || relatedCoinIds.some((coinId) => typeof coinId !== 'string' || !/^[a-z\d-]{1,100}$/i.test(coinId))
  ) {
    return { error: inputError('relatedCoinIds must contain up to 20 CoinGecko IDs.') };
  }
  normalized.relatedCoinIds = [...new Set(relatedCoinIds.map((coinId) => coinId.toLowerCase()))];

  if (requirePublishedAt) {
    if (typeof body.publishedAt !== 'string' || Number.isNaN(Date.parse(body.publishedAt))) {
      return { error: inputError('publishedAt must be a valid ISO date string.') };
    }
    normalized.publishedAt = body.publishedAt;
  }

  return { value: normalized };
}

function validId(id) {
  return /^[a-f\d]{24}$/i.test(id);
}

function serializeCommentary(commentary) {
  return {
    id: commentary._id ?? commentary.id,
    title: commentary.title,
    content: commentary.content,
    author: { name: commentary.authorName, role: commentary.authorRole },
    sourceLinks: commentary.sourceLinks,
    relatedCoinIds: commentary.relatedCoinIds,
    publishedAt: commentary.publishedAt,
    copyrightNotice: commentary.copyrightNotice,
    license: commentary.license,
    hashAlgorithm: commentary.hashAlgorithm,
    fingerprint: commentary.fingerprint,
    solanaRegistration: commentary.solanaTransactionSignature
      ? {
          cluster: commentary.solanaCluster,
          authorityAddress: commentary.solanaAuthorityAddress,
          submittedAt: commentary.solanaSubmittedAt,
          transactionSignature: commentary.solanaTransactionSignature,
          explorerUrl: `https://explorer.solana.com/tx/${commentary.solanaTransactionSignature}?cluster=devnet`,
        }
      : null,
  };
}

async function listCommentary(req, res, next) {
  const limitValue = req.query.limit ?? '10';
  const limit = /^\d+$/.test(String(limitValue)) ? Number(limitValue) : null;
  const coinId = req.query.coinId;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return next(inputError('limit must be an integer between 1 and 50.'));
  }
  if (coinId !== undefined && (typeof coinId !== 'string' || !/^[a-z\d-]{1,100}$/i.test(coinId))) {
    return next(inputError('coinId must be a valid CoinGecko ID.'));
  }

  try {
    const items = await listAnalystCommentary({ limit, coinId: coinId?.toLowerCase() });
    return res.status(200).json({ count: items.length, data: items.map(serializeCommentary) });
  } catch (error) {
    return next(error);
  }
}

async function createCommentary(req, res, next) {
  const parsed = parseCommentaryInput(req.body);
  if (parsed.error) return next(parsed.error);

  try {
    const commentary = await saveAnalystCommentary(parsed.value);
    return res.status(201).json(serializeCommentary(commentary));
  } catch (error) {
    return next(error);
  }
}

async function getCommentary(req, res, next) {
  if (!validId(req.params.id)) return next(inputError('commentary id must be a valid MongoDB ObjectId.'));
  try {
    const commentary = await getAnalystCommentaryById(req.params.id);
    return res.status(200).json(serializeCommentary(commentary));
  } catch (error) {
    return next(error);
  }
}

async function prepareCommentaryRegistration(req, res, next) {
  if (!validId(req.params.id)) return next(inputError('commentary id must be a valid MongoDB ObjectId.'));
  const walletAddress = req.body?.walletAddress;
  if (typeof walletAddress !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(walletAddress)) {
    return next(inputError('walletAddress must be a valid Solana public address.'));
  }

  try {
    const result = await prepareAnalystCommentaryRegistration(req.params.id, walletAddress);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function confirmCommentaryRegistration(req, res, next) {
  if (!validId(req.params.id)) return next(inputError('commentary id must be a valid MongoDB ObjectId.'));
  const signature = req.body?.signature;
  if (typeof signature !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(signature.trim())) {
    return next(inputError('signature must be a valid Base58 Solana transaction signature.'));
  }

  try {
    const commentary = await confirmAnalystCommentaryRegistration(req.params.id, signature.trim());
    return res.status(200).json(serializeCommentary(commentary));
  } catch (error) {
    return next(error);
  }
}

async function verifyCommentary(req, res, next) {
  if (!validId(req.params.id)) return next(inputError('commentary id must be a valid MongoDB ObjectId.'));
  const parsed = parseCommentaryInput(req.body?.commentaryData, true);
  if (parsed.error) return next(parsed.error);

  try {
    const result = await checkAnalystCommentary(req.params.id, parsed.value);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

export {
  createCommentary,
  getCommentary,
  listCommentary,
  prepareCommentaryRegistration,
  confirmCommentaryRegistration,
  verifyCommentary,
};
