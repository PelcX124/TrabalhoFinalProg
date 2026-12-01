import { rarityLabels } from './config.js';

const official = new Map();

async function request(path, body) {
    const options = { cache: 'no-store', signal: AbortSignal.timeout(20000) };

    if (body !== undefined) {
        options.method = 'POST';
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
    }
//alysson goat da prog
    const response = await fetch(`https://trabalhofinalprog.onrender.com/api${path}`, options).catch(() => {
        throw new Error('Não foi possível acessar o servidor do jogo.');
    });

    const data = await response.json().catch(() => null);
    
    if (!response.ok) {
        const error = new Error(data?.message || 'O servidor do jogo está indisponível.');
        error.status = response.status;
        throw error;
    }
    if (!data) throw new Error('O servidor retornou uma resposta inválida.');

    return data;
}

function spriteUrl(value) {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch {
        return null;
    }
}

function remember(pokemon, id = pokemon?.id) {
    if (!Number.isSafeInteger(id) || id <= 0 || pokemon?.id !== id ||
        typeof pokemon.name !== 'string' || !Array.isArray(pokemon.types) ||
        !pokemon.stats || !pokemon.sprites || !Object.hasOwn(rarityLabels, pokemon.rarity)) {
        throw new Error('O servidor retornou um Pokémon inválido.');
    }
    const sprites = Object.fromEntries(['normal', 'shiny', 'art', 'shinyArt'].map(key => [key, spriteUrl(pokemon.sprites[key])]));
    const entry = { ...pokemon, sprites };
    official.set(entry.id, entry);
    return entry;
}

export async function loadCatalog() {
    const list = await request('/pokemons');
    if (!Array.isArray(list)) throw new Error('O servidor retornou um catálogo inválido.');
    if (!list.length) throw new Error('O catálogo está vazio. Importe os Pokémon no backend.');
    official.clear();
    return list.map(pokemon => remember(pokemon));
}

export function getPokemon(id) {
    return official.get(id);
}

export async function refreshPokemon(id) {
    return remember(await request(`/pokemons/${id}`), id);
}

async function openPack(path, body) {
    const result = await request(path, body);
    for (const card of result.opening.cards) remember(card.pokemon, card.id);
    return result;
}

export const gameApi = {
    getProgress: () => request('/player'),
    getPacks: () => request('/packs'),
    getDaily: () => request('/daily'),
    buyPack: packId => openPack('/packs/open', { packId }),
    sellCard: (pokemonId, isShiny, quantity) => request('/inventory/sell', { pokemonId, isShiny, quantity }),
    claimDaily: () => openPack('/daily/claim', {}),
    reset: () => request('/player/reset', { confirm: true })
};

