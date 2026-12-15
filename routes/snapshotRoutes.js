import { Router } from 'express';
import snapshotRateLimit from '../middleware/snapshotRateLimitMiddleware.js';
import {
  createSolanaSnapshot,
  getSnapshot,
  listSolanaSnapshots,
  registerSnapshotOnSolana,
  verifySnapshot,
} from '../controllers/snapshotController.js';

const router = Router();

router.get('/solana', listSolanaSnapshots);
router.post('/solana', snapshotRateLimit, createSolanaSnapshot);
router.get('/:id', getSnapshot);
router.post('/:id/register', snapshotRateLimit, registerSnapshotOnSolana);
router.post('/:id/verify', snapshotRateLimit, verifySnapshot);

export default router;
