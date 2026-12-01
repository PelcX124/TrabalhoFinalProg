import { getPokemon } from './api.js';
import { rarityLabels, typeLabels } from './config.js';
import { byId, button, coinIcon, createCard, dexNumber, element, formatNumber, imageSources, packArt, pokemonImage, variantName } from './cards.js';

const rarityOrder = Object.keys(rarityLabels);
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 2 });
const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const searchText = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export const totalCards = inventory => inventory.reduce((sum, card) => sum + card.quantity, 0);

export function renderShop({ packs, cardsPerPack, rollScale }, buyPack) {
    const art = pokemonImage(imageSources(getPokemon(94)), { lazy: false });
    art.id = 'hero-pokemon';
    art.setAttribute('fetchpriority', 'high');
    byId('hero-pokemon').replaceWith(art);
    byId('pack-summary').textContent = cardsPerPack + ' cartas por pacote · Probabilidades por carta';
    byId('pack-grid').replaceChildren(...packs.map(pack => {
        const tile = element('article', 'pack-tile');
        tile.dataset.pack = pack.id;
        const display = element('div', 'pack-display');
        display.append(packArt(pack));
        const info = element('div', 'pack-info');
        const priceLabel = formatNumber(pack.price);
        const buy = button('button pack-buy', undefined, () => buyPack(pack.id),
            'Comprar e abrir pacote ' + pack.name + ' por ' + priceLabel + ' moedas');
        const price = element('span', 'pack-price');
        price.append(coinIcon(), element('span', '', priceLabel));
        buy.append(element('span', '', 'Abrir'), price);
        const odds = element('details', 'pack-odds');
        const entries = Object.entries(pack.odds).map(([rarity, weight]) => [rarityLabels[rarity], percent.format(weight / rollScale)]);
        entries.push(['Shiny', percent.format(pack.shiny / rollScale)]);
        const list = element('dl');
        for (const [label, value] of entries) {
            const row = element('div');
            row.append(element('dt', '', label), element('dd', '', value));
            list.append(row);
        }
        odds.append(element('summary', '', 'Ver chances'), list, element('p', '', 'Shiny é sorteado à parte, após a raridade.'));
        info.append(element('h3', '', pack.name), element('p', 'pack-description', pack.description), buy, odds);
        tile.append(display, info);
        return tile;
    }));
}

export function renderInventory(inventory, showDetails, showSale) {
    const name = searchText(byId('inventory-search').value.trim());
    const rarity = byId('rarity-filter').value;
    const type = byId('type-filter').value;
    const shinyOnly = byId('shiny-filter').checked;
    const sort = byId('sort-cards').value;
    const cards = inventory.map(card => ({ card, pokemon: getPokemon(card.id) }));
    const filtered = cards.filter(({ card, pokemon }) => {
        if (!pokemon) return false;
        if (rarity && pokemon.rarity !== rarity) return false;
        if (type && !pokemon.types.includes(type)) return false;
        if (shinyOnly && !card.shiny) return false;
        return !name || searchText(variantName(pokemon, card.shiny) + ' ' + pokemon.slug).includes(name);
    });
    const byNumber = (first, second) => first.card.id - second.card.id;
    const comparators = {
        id: byNumber,
        name: (first, second) => collator.compare(first.pokemon.name, second.pokemon.name),
        rarity: (first, second) => rarityOrder.indexOf(second.pokemon.rarity) - rarityOrder.indexOf(first.pokemon.rarity),
        value: (first, second) => second.card.saleValue - first.card.saleValue
    };
    filtered.sort((first, second) => comparators[sort](first, second) || byNumber(first, second) || first.card.shiny - second.card.shiny);
    byId('inventory-summary').textContent = formatNumber(totalCards(inventory)) + ' cartas · ' + formatNumber(inventory.length) + ' variantes na coleção';
    const empty = byId('inventory-empty');
    empty.hidden = filtered.length > 0;
    empty.textContent = inventory.length ? 'Nenhuma carta corresponde aos filtros.' : 'Sua coleção está vazia. Abra um pacote na Loja para começar.';
    byId('inventory-grid').replaceChildren(...filtered.map(({ card, pokemon }) => {
        const slot = element('article', 'card-slot');
        slot.append(createCard(pokemon, card, () => showDetails(card.id, card.shiny, card.saleValue)),
            button('button secondary sell-button', 'Vender', () => showSale(card), 'Vender ' + variantName(pokemon, card.shiny)));
        return slot;
    }));
}

export function renderDex(catalog, { discovered, shinyDiscovered }, showDetails) {
    const found = new Set(discovered);
    const shiny = new Set(shinyDiscovered);
    const filter = byId('dex-filter').value;
    const query = searchText(byId('dex-search').value.trim());
    const number = /^#?\d+$/.test(query) ? Number(query.replace('#', '')) : null;
    const visible = catalog.filter(pokemon => {
        if (filter === 'found' && !found.has(pokemon.id)) return false;
        if (filter === 'missing' && found.has(pokemon.id)) return false;
        if (number !== null) return pokemon.id === number;
        return searchText(pokemon.name + ' ' + pokemon.slug).includes(query);
    });
    const progress = byId('dex-progress');
    progress.max = catalog.length;
    progress.value = found.size;
    byId('dex-summary').textContent = found.size + ' de ' + catalog.length + ' espécies descobertas';
    byId('dex-percent').textContent = percent.format(found.size / catalog.length);
    byId('dex-shiny').textContent = shiny.size + (shiny.size === 1
        ? ' espécie com variante shiny descoberta' : ' espécies com variante shiny descoberta');
    byId('dex-empty').hidden = visible.length > 0;
    byId('dex-grid').replaceChildren(...visible.map(({ id }) => {
        const pokemon = getPokemon(id);
        const discovered = found.has(id);
        const card = discovered ? button('dex-entry', undefined, () => showDetails(id, false), 'Ver ' + pokemon.name)
            : element('article', 'dex-entry unknown');
        card.append(element('span', 'dex-number', dexNumber(id)),
            pokemonImage(imageSources(pokemon)), element('strong', '', discovered ? pokemon.name : 'Desconhecido'));
        if (!discovered) card.append(element('span', 'dex-note', 'Não descoberto'));
        if (shiny.has(id)) card.append(element('span', 'dex-note shiny-label', '✦ Shiny descoberto'));
        return card;
    }));
}

export function bindFilters(render) {
    for (const key of rarityOrder) byId('rarity-filter').append(new Option(rarityLabels[key], key));
    for (const [key, label] of Object.entries(typeLabels).sort((first, second) => collator.compare(first[1], second[1]))) {
        byId('type-filter').append(new Option(label, key));
    }
    byId('inventory-filters').addEventListener('submit', event => event.preventDefault());
    for (const id of ['inventory-search', 'dex-search']) byId(id).addEventListener('input', render);
    for (const id of ['rarity-filter', 'type-filter', 'sort-cards', 'shiny-filter', 'dex-filter']) {
        byId(id).addEventListener('change', render);
    }
}
