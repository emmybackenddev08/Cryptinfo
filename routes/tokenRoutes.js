import { Router } from 'express';
import { getTokenDetails } from '../controllers/tokenController.js';

const router = Router();

router.get('/:id', getTokenDetails);

export default router;
