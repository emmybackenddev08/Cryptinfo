import { Router } from 'express';
import snapshotRateLimit from '../middleware/snapshotRateLimitMiddleware.js';
import {
  createSolanaSnapshot,
  getSnapshot,
  listSolanaSnapshots,
  prepareSnapshotOnSolana,
  confirmSnapshotOnSolana,
  verifySnapshot,
} from '../controllers/snapshotController.js';

const router = Router();

router.get('/solana', listSolanaSnapshots);
router.post('/solana', snapshotRateLimit, createSolanaSnapshot);
router.get('/:id', getSnapshot);
router.post('/:id/register/prepare', snapshotRateLimit, prepareSnapshotOnSolana);
router.post('/:id/register/confirm', snapshotRateLimit, confirmSnapshotOnSolana);
router.post('/:id/verify', snapshotRateLimit, verifySnapshot);

export default router;
