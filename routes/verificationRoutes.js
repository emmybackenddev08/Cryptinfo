import { Router } from 'express';
import snapshotRateLimit from '../middleware/snapshotRateLimitMiddleware.js';
import { verifyTransactionSignature } from '../controllers/verificationController.js';

const router = Router();

router.post('/transaction', snapshotRateLimit, verifyTransactionSignature);

export default router;
