import { Router } from 'express';
import getMarketData, { getSolanaMarketData } from '../controllers/marketController.js';

const router = Router();

router.get('/', getMarketData);
router.get('/solana', getSolanaMarketData);

export default router;
