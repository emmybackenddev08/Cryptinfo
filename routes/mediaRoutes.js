import { Router } from 'express';
import { getSolanaMediaController } from '../controllers/mediaController.js';
import {
  createCommentary,
  getCommentary,
  listCommentary,
  registerCommentaryOnSolana,
  verifyCommentary,
} from '../controllers/mediaCommentaryController.js';
import mediaEditorAuth from '../middleware/mediaEditorAuthMiddleware.js';
import snapshotRateLimit from '../middleware/snapshotRateLimitMiddleware.js';

const router = Router();

router.get('/solana', getSolanaMediaController);
router.get('/commentary', listCommentary);
router.post('/commentary', mediaEditorAuth, createCommentary);
router.get('/commentary/:id', getCommentary);
router.post('/commentary/:id/register', snapshotRateLimit, registerCommentaryOnSolana);
router.post('/commentary/:id/verify', snapshotRateLimit, verifyCommentary);

export default router;
