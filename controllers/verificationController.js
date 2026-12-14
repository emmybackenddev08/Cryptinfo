import { verifySnapshotByTransactionSignature } from '../services/snapshotService.js';

async function verifyTransactionSignature(req, res, next) {
  const signature = req.body?.signature;

  if (typeof signature !== 'string') {
    return res.status(400).json({
      status: 'not_verified',
      message: 'signature must be a Solana transaction signature string.',
    });
  }

  const normalizedSignature = signature.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(normalizedSignature)) {
    return res.status(400).json({
      status: 'not_verified',
      message: 'Enter a valid Base58 Solana transaction signature.',
    });
  }

  try {
    const result = await verifySnapshotByTransactionSignature(normalizedSignature);
    return res.status(200).json(result);
  } catch (error) {
    if (error.status === 503) {
      return res.status(503).json({
        status: 'unable_to_verify',
        message: error.publicMessage || 'Solana Devnet is temporarily unavailable.',
      });
    }
    return next(error);
  }
}

export { verifyTransactionSignature };
