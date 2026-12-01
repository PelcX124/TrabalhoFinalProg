import { Router } from 'express';
import { getPokemon, getPokemons } from '../controllers/pokemonController.js';

const router = Router();

router.get('/', getPokemons);
router.get('/:id', getPokemon);

export default router;
