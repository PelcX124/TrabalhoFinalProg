import * as game from '../gameService.js';
import throwError from '../utils/throwError.js';

export async function getPlayer(req, res) {
    res.json(await game.getPlayer());
}

export async function getInventory(req, res) {
    res.json(await game.getInventory());
}

export async function getPokedex(req, res) {
    res.json(await game.getPokedex());
}

export async function resetPlayer(req, res) {
    if (req.body?.confirm !== true || Object.keys(req.body).length !== 1) {
        throwError('Confirme a reinicialização do jogo.', 400);
    }
    res.json(await game.resetPlayer());
}
