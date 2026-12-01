import { Router } from 'express';
import { getInventory, getPlayer, getPokedex, resetPlayer } from '../controllers/playerController.js';

const router = Router();

router.get('/player', getPlayer);
router.post('/player/reset', resetPlayer);
router.get('/inventory', getInventory);
router.get('/pokedex', getPokedex);

export default router;
