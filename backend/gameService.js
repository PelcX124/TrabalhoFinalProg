import { gameConfig, packs, rollScale } from './config.js';
import { database, maxDatabaseInt } from './lib/prisma.js';
import { serializePokemon } from './lib/pokemon.js';
import throwError from './utils/throwError.js';
import { cardKey, createPools, drawCards, saleValue, validPokemon } from './gameRules.js';

const playerId = BigInt(gameConfig.playerId);
const playerWhere = { id: playerId };
const playerCards = { jogador_id: playerId };
const transactionOptions = { maxWait: 5000, timeout: 15000 };

//Verificar se a caixa do daily pode ser adquirida, compara o tempo do servidor com o dia da última aquisição

export function dailyAvailability(lastClaim, now) {
    const serverTime = now.toISOString();
    const day = lastClaim?.toISOString().slice(0, 10) ?? null;
    const available = !day || day < serverTime.slice(0, 10);
    const next = available ? null : new Date(`${day}T00:00:00Z`);
    if (next) next.setUTCDate(next.getUTCDate() + 1);
    return { available, lastClaim: day, nextAt: next?.toISOString() ?? null, serverTime };
}

//Ler o progresso do jogador, com o histórico de pokemons pegos, quantos shinys foram descobertos e quais são além de quantas cartas abertas e vendas;

function readShinyDiscoveries(player) {
    const saved = player.game_progress?.shinyDiscovered;
    return Array.isArray(saved) ? saved.filter(id => Number.isSafeInteger(id) && id > 0) : [];
}

//Verificar a descoberta de um pokemon shiny e botar em ordem de descobrimento

function shinyDiscoveries(saved, owned) {
    return [...new Set([...saved, ...owned])].sort((a, b) => a - b);
}

//Retorna os detalhes da carta de um pokemon incluindo nome, id, se é shiny, os status, etc.

function cardDetails(pokemon, isShiny) {
    const { art, normal, shinyArt, shiny } = pokemon.sprites;
    return {
        pokemonId: pokemon.id, name: pokemon.name, image: isShiny ? shinyArt ?? shiny : art ?? normal,
        pokemon, isShiny, rarity: pokemon.rarity, saleValue: saleValue(pokemon, isShiny)
    };
}

//Função para procurar um jogador

async function readPlayer(client) {
    const player = await client.jogador.findUnique({ where: playerWhere });
    if (!player) throwError('Jogador padrão indisponível.', 404);
    return player;
}

//Ler todas as descobertas do pokemon na pokedex e retornar elas.

async function readDiscoveries(client) {
    const rows = await client.pokedex.findMany({
        where: playerCards, select: { pokemon_id: true }, orderBy: { pokemon_id: 'asc' }
    });
    return rows.map(row => row.pokemon_id);
}



function readTransaction(run) {
    return database().$transaction(run, { ...transactionOptions, isolationLevel: 'RepeatableRead' });
}



function updatePlayer(run) {
    return database().$transaction(async client => {
        const locked = await client.$queryRaw`SELECT id FROM public.jogador WHERE id = ${playerId} FOR UPDATE`;
        if (!locked.length) throwError('Jogador padrão indisponível.', 404);
        return run(client, await readPlayer(client));
    }, { ...transactionOptions, isolationLevel: 'ReadCommitted' });
}

//Garantir que todo novo jogador vire o player padrão

export function ensureDefaultPlayer(client = database()) {
    return client.jogador.upsert({
        where: playerWhere,
        update: {},
        create: { ...playerWhere, nome: 'Jogador', coins: gameConfig.startingCoins }
    });
}

//Pegar todo o catalogo de pokemons e os seus detalhes

export async function getCatalog(client = database()) {
    const rows = await client.pokemons.findMany({ orderBy: { id: 'asc' } });
    return rows.map(serializePokemon);
}

//Pegar um pokemon específico do banco de dados

export async function getPokemon(id, client = database()) {
    const row = await client.pokemons.findUnique({ where: { id } });
    if (!row) throwError('Pokémon indisponível.', 404);
    return serializePokemon(row);
}

//Pegar o inventário do player e os detalhes de cada carta

export async function getInventory(client = database()) {
    const rows = await client.inventario.findMany({
        where: playerCards, orderBy: { id: 'asc' }, include: { pokemons: true }
    });
    const cards = new Map();
    for (const row of rows) {
        const key = cardKey(row.pokemon_id, row.is_shiny);
        const card = cards.get(key) ?? { ...cardDetails(serializePokemon(row.pokemons), row.is_shiny), quantity: 0 };
        card.quantity += row.quantidade;
        cards.set(key, card);
    }
    return [...cards.values()].filter(card => card.quantity > 0);
}

//Juntar todos os dados de player, inventário, cartas, dailypack, progresso etc. e enviar pro frontend

async function snapshot(client, player, now = new Date()) {
    const cards = await getInventory(client);
    const inventory = Object.fromEntries(cards.map(({ pokemonId: id, isShiny: shiny, quantity, saleValue }) =>
        [cardKey(id, shiny), { id, shiny, quantity, saleValue }]));
    const discovered = await readDiscoveries(client);
    const ownedShinies = cards.filter(card => card.isShiny).map(card => card.pokemonId);
    const shinyDiscovered = shinyDiscoveries(readShinyDiscoveries(player), ownedShinies);
    return {
        id: Number(player.id), name: player.nome, coins: player.coins,
        progress: { coins: player.coins, inventory, discovered, shinyDiscovered },
        daily: dailyAvailability(player.last_daily_claim, now)
    };
}

export function getPlayer() {
    return readTransaction(async client => snapshot(client, await readPlayer(client)));
}

//Pegar a pokedex do player para ver os pokemons achados

export function getPokedex() {
    return readTransaction(async client => {
        const saved = readShinyDiscoveries(await readPlayer(client));
        const discovered = await readDiscoveries(client);
        const shinyCards = await client.inventario.findMany({
            where: { ...playerCards, is_shiny: true, quantidade: { gt: 0 } }, select: { pokemon_id: true }
        });
        return { discovered, shinyDiscovered: shinyDiscoveries(saved, shinyCards.map(card => card.pokemon_id)) };
    });
}

// Pegar packs do arquivo config.js e a quantidade de cartas que é 5 pra cada

export function getPacks() {
    return { cardsPerPack: gameConfig.cardsPerPack, rollScale, packs };
}

// Ver se o player pode pegar o dailypack
export async function getDaily() {
    const player = await readPlayer(database());
    return dailyAvailability(player.last_daily_claim, new Date());
}

// Função para o jogador adquirir o dailypack

export function claimDaily() {
    return openPack(gameConfig.dailyPack, true);
}



async function addAwards(client, cards) {
    const awards = new Map();
    for (const card of cards) {
        const key = cardKey(card.id, card.shiny);
        const award = awards.get(key) ?? { ...playerCards, pokemon_id: card.id, is_shiny: card.shiny, quantidade: 0 };
        award.quantidade += 1;
        awards.set(key, award);
    }
    for (const { quantidade, ...where } of awards.values()) {
        const existing = await client.inventario.findFirst({ where, orderBy: { id: 'asc' } });
        if (existing) {
            await client.inventario.update({ where: { id: existing.id }, data: { quantidade: { increment: quantidade } } });
        } else {
            await client.inventario.create({ data: { ...where, quantidade } });
        }
    }
}

//Função que abre o pack, verifica se o pack existe, verifica se é o dailypack ou não e outras verificações sobre. Depois pega todos os pokemons e cria o "Pools" verificando se 
//É um pokemon válido para cada, depois vê todos os descobertos, faz o sorteio com o drawCards e verificações. Se tiver novos, ele coloca na pokedex
//Depois apenas atualiza o jogador e retorna o pacote, as cartas e toda a snapshot do player, pokedex, inventário, etc.

export function openPack(id, daily = false) {
    const pack = packs.find(pack => pack.id === id);
    if (!pack) throwError('Pacote indisponível.', 404);

    return updatePlayer(async (client, player) => {
        const now = new Date();
        if (daily && !dailyAvailability(player.last_daily_claim, now).available) {
            throwError('O pacote diário já foi resgatado.', 409);
        }
        if (!daily && player.coins < pack.price) {
            throwError('Saldo insuficiente para comprar este pacote.', 409);
        }

        const pools = createPools((await getCatalog(client)).filter(pokemon => validPokemon(pokemon)));
        if (Object.entries(pack.odds).some(([rarity, weight]) => weight > 0 && !pools[rarity].length)) {
            throwError('O catálogo ainda não possui todas as raridades do pacote.', 503);
        }

        const discovered = new Set(await readDiscoveries(client));
        const shinyDiscovered = new Set(readShinyDiscoveries(player));
        const cards = drawCards(pack, pools, gameConfig.cardsPerPack).map(({ pokemon, shiny }) => {
            const isNew = !discovered.has(pokemon.id);
            discovered.add(pokemon.id);
            if (shiny) shinyDiscovered.add(pokemon.id);
            return { id: pokemon.id, shiny, isNew, ...cardDetails(pokemon, shiny) };
        });
        await addAwards(client, cards);
        const discoveries = cards.filter(card => card.isNew).map(card => ({ ...playerCards, pokemon_id: card.id }));
        if (discoveries.length) await client.pokedex.createMany({ data: discoveries });

        const opening = { packId: pack.id, daily, cards };
        const reward = daily ? { last_daily_claim: new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`) }
            : { coins: { decrement: pack.price } };
        const updated = await client.jogador.update({
            where: playerWhere, data: { ...reward, game_progress: { shinyDiscovered: [...shinyDiscovered] } }
        });
        return { opening, ...await snapshot(client, updated, now) };
    });
}

//Função quando vender a carta, pega o pokemon, a quantidade e se é shiny, faz as verificações dos três. Pega o pokemon do inventário, verifica se o player tem a quantidade, depois
//Calcula o preço, tira do inventário do player a quantidade de pokemons necessária, coloca as moedas , verifica o shiny e atualiza o progresso e depois retorna todo o player atualizado.

export function sellCard({ pokemonId, isShiny, quantity }) {
    if (!Number.isInteger(pokemonId) || pokemonId < 1 || pokemonId > maxDatabaseInt || typeof isShiny !== 'boolean') {
        throwError('Carta inválida.', 400);
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxDatabaseInt) {
        throwError('Quantidade inválida.', 400);
    }
    return updatePlayer(async (client, player) => {
        const rows = await client.inventario.findMany({
            where: { ...playerCards, pokemon_id: pokemonId, is_shiny: isShiny }, orderBy: { id: 'asc' }
        });
        const available = rows.reduce((sum, row) => sum + row.quantidade, 0);
        if (quantity > available) throwError('Quantidade indisponível para venda.', 409);

        const earned = saleValue(await getPokemon(pokemonId, client), isShiny) * quantity;
        if (earned + player.coins > maxDatabaseInt) {
            throwError('O saldo ultrapassaria o limite de moedas.', 409);
        }

        let remaining = quantity;
        for (const row of rows) {
            if (!remaining) break;
            const where = { id: row.id };
            const taken = Math.min(row.quantidade, remaining);
            if (taken === row.quantidade) await client.inventario.delete({ where });
            else await client.inventario.update({ where, data: { quantidade: { decrement: taken } } });
            remaining -= taken;
        }
        await client.pokedex.createMany({
            data: { ...playerCards, pokemon_id: pokemonId }, skipDuplicates: true
        });
        const data = { coins: { increment: earned } };
        if (isShiny) {
            const shinyDiscovered = new Set(readShinyDiscoveries(player));
            shinyDiscovered.add(pokemonId);
            data.game_progress = { shinyDiscovered: [...shinyDiscovered] };
        }
        const updated = await client.jogador.update({ where: playerWhere, data });
        return { earned, ...await snapshot(client, updated) };
    });
}

//Reseta tudo do player e volta ao padrão e depois retorna o player.

export function resetPlayer() {
    return updatePlayer(async client => {
        await client.inventario.deleteMany({ where: playerCards });
        await client.pokedex.deleteMany({ where: playerCards });
        const player = await client.jogador.update({
            where: playerWhere, data: { coins: gameConfig.startingCoins, game_progress: {} }
        });
        return snapshot(client, player);
    });
}
