import * as game from '../gameService.js';
import { maxDatabaseInt } from '../lib/prisma.js';
import throwError from '../utils/throwError.js';

export async function getPokemons(req, res) {
    res.json(await game.getCatalog());
}

export async function getPokemon(req, res) {
    const id = Number(req.params.id);
    if (!/^\d+$/.test(req.params.id) || id < 1 || id > maxDatabaseInt) {
        throwError('Identificador de Pokémon inválido.', 400);
    }
    res.json(await game.getPokemon(id));
}
