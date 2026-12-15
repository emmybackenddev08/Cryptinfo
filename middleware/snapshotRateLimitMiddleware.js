import rateLimit from 'express-rate-limit';

const snapshotRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Snapshot action limit reached. Try again after the limit window resets.' },
});

export default snapshotRateLimit;
