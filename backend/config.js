export const gameConfig = {
    playerId: 1,
    startingCoins: 6500,
    cardsPerPack: 5,
    dailyPack: 'basic'
};

export const rollScale = 10000;

export const rarityValues = { common: 8, uncommon: 16, rare: 46, epic: 115, legendary: 380 };

export const statColumns = {
    hp: 'hp', attack: 'attack', defense: 'defense',
    'special-attack': 'special_attack', 'special-defense': 'special_defense', speed: 'speed'
};

const makePack = (id, name, price, pokemon, description, shiny, [common, uncommon, rare, epic, legendary]) => ({
    id, name, price, pokemon, description, shiny,
    odds: { common, uncommon, rare, epic, legendary }
});

export const packs = [
    makePack('basic', 'Básico', 100, 25, 'Cartas comuns e incomuns.', 50, [7900, 1850, 230, 20, 0]),
    makePack('bronze', 'Bronze', 250, 4, 'Uma pequena chance de raras.', 80, [6600, 2750, 600, 48, 2]),
    makePack('silver', 'Prata', 500, 131, 'Mais chances de cartas raras.', 110, [5100, 3300, 1400, 195, 5]),
    makePack('gold', 'Ouro', 1000, 6, 'Boa chance de cartas épicas.', 160, [3500, 3400, 2400, 675, 25]),
    makePack('diamond', 'Diamante', 2500, 149, 'Mais chances de lendárias.', 230, [2200, 2900, 3200, 1600, 100]),
    makePack('legendary', 'Lendário', 5000, 150, 'A maior chance de lendárias e shiny.', 400, [1200, 2100, 3200, 3000, 500])
];

