import { Router } from 'express';
import { buyPack, claimDaily, getDaily, getPacks, sellCard } from '../controllers/gameController.js';

const router = Router();

router.get('/packs', getPacks);
router.post('/packs/open', buyPack);
router.post('/inventory/sell', sellCard);
router.get('/daily', getDaily);
router.post('/daily/claim', claimDaily);

export default router;
