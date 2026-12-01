import { rarityValues, rollScale, statColumns } from './config.js';

export const cardKey = (id, shiny) => id + (shiny ? '-shiny' : '-normal');

export const attributeTotal = pokemon => Object.values(pokemon.stats).reduce((sum, value) => sum + value, 0);

//Pega todas as informações do pokemon e verifica para ver se é um pokemon válido

export function validPokemon(pokemon) {
    return Number.isSafeInteger(pokemon?.id) && pokemon.id > 0 &&
        typeof pokemon.name === 'string' && pokemon.name.length > 0 &&
        typeof pokemon.slug === 'string' && pokemon.slug.length > 0 &&
        Array.isArray(pokemon.types) && pokemon.types.length > 0 &&
        pokemon.types.every(type => typeof type === 'string') &&
        typeof pokemon.legendary === 'boolean' && typeof pokemon.mythical === 'boolean' &&
        pokemon.sprites && typeof pokemon.sprites === 'object' &&
        Object.keys(statColumns).every(key => Number.isSafeInteger(pokemon.stats?.[key]) && pokemon.stats[key] > 0);
}

export function getRarity(pokemon, total = attributeTotal(pokemon)) {
    if (pokemon.legendary || pokemon.mythical) return 'legendary';
    if (total >= 520) return 'epic';
    if (total >= 450) return 'rare';
    if (total >= 360) return 'uncommon';
    return 'common';
}

//Faz parte do cálculo de valor do pokemon para realizar a venda

export function saleValue(pokemon, shiny) {
    const multiplier = pokemon.legendary || pokemon.mythical ? 1.15 : 1;
    return Math.floor(rarityValues[pokemon.rarity] * multiplier * (shiny ? 3 : 1));
}

//Seleciona uma raridade de acordo com as odds do pack

export function pickRarity(odds, random = Math.random) {
    let draw = Math.floor(random() * rollScale);
    for (const [rarity, weight] of Object.entries(odds)) {
        if (draw < weight) return rarity;
        draw -= weight;
    }
    throw new Error('Distribuição inválida.');
}

//Basicamente retorna os pokemons e sua raridade

export function createPools(catalog) {
    const pools = Object.fromEntries(Object.keys(rarityValues).map(rarity => [rarity, []]));
    for (const pokemon of catalog) pools[pokemon.rarity].push(pokemon);
    return pools;
}

// Faz o sorteio onde ele pega os pokemons de determinada raridade, seleciona um pokemon, faz o sorteio para ver se vai vir shiny e depois retorna o pokemon e se é shiny ou não

export function drawCards(pack, pools, size, random = Math.random) {
    return Array.from({ length: size }, () => {
        const pool = pools[pickRarity(pack.odds, random)];
        const pokemon = pool[Math.floor(random() * pool.length)];
        const shiny = Boolean(pokemon.sprites.shiny || pokemon.sprites.shinyArt) &&
            random() * rollScale < pack.shiny;
        return { pokemon, shiny };
    });
}
