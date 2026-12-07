import { Router } from 'express';
import { getSolanaAnalyticsController } from '../controllers/analyticsController.js';

const router = Router();

router.get('/solana', getSolanaAnalyticsController);

export default router;
