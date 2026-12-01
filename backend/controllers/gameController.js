import * as game from '../gameService.js';
import throwError from '../utils/throwError.js';

function validateFields(body, fields) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== fields.length ||
        !fields.every(field => Object.hasOwn(body, field))) {
        throwError('Parâmetros inválidos.', 400);
    }
}

export function getPacks(req, res) {
    res.json(game.getPacks());
}

export async function buyPack(req, res) {
    validateFields(req.body, ['packId']);
    const { packId } = req.body;
    if (typeof packId !== 'string' || !packId.trim()) throwError('Pacote inválido.', 400);
    res.json(await game.openPack(packId));
}

export async function sellCard(req, res) {
    validateFields(req.body, ['pokemonId', 'isShiny', 'quantity']);
    res.json(await game.sellCard(req.body));
}

export async function getDaily(req, res) {
    res.json(await game.getDaily());
}

export async function claimDaily(req, res) {
    validateFields(req.body ?? {}, []);
    res.json(await game.claimDaily());
}
