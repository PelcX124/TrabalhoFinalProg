import { getPokemon, refreshPokemon } from './api.js';
import { rarityLabels, statLabels, typeLabels } from './config.js';

const numbers = new Intl.NumberFormat('pt-BR');
const colors = {
    normal: '#a4aabd', fire: '#fc8b64', water: '#78b9ff', electric: '#ffe16a',
    grass: '#95dc99', ice: '#9eebf0', fighting: '#e6998d', poison: '#c493df',
    ground: '#d4ac7e', flying: '#a7bbfc', psychic: '#f9a2cf', bug: '#bbd575',
    rock: '#c6b28c', ghost: '#ab97ed', dragon: '#a4a7ff', dark: '#ac99a5',
    steel: '#afc0cc', fairy: '#f5b8dc'
};

export const formatNumber = value => numbers.format(value);
export const dexNumber = id => '#' + String(id).padStart(3, '0');
export const variantName = (pokemon, shiny) => pokemon.name + (shiny ? ' Shiny' : '');
export const byId = id => document.getElementById(id);
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const openingDialog = byId('opening-dialog');
const detailDialog = byId('detail-dialog');
let opening;
let revealTimer;
let currentDetail;

export function element(tag, className = '', content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

export function button(className, content, action, label) {
    const control = element('button', className, content);
    control.type = 'button';
    if (label) control.setAttribute('aria-label', label);
    control.addEventListener('click', action);
    return control;
}

export function coinIcon() {
    const icon = element('span', 'coin', '◆');
    icon.setAttribute('aria-hidden', 'true');
    return icon;
}

export function pokemonImage(sources, { lazy = true } = {}) {
    const image = element('img');
    image.alt = '';
    image.decoding = 'async';
    if (lazy) image.loading = 'lazy';
    const candidates = [...new Set(sources)];
    const fallback = element('span', 'sprite-fallback', '◈');
    fallback.setAttribute('aria-hidden', 'true');
    if (!candidates.length) return fallback;
    image.addEventListener('error', () => {
        if (candidates.length) image.src = candidates.shift();
        else image.replaceWith(fallback);
    });
    image.src = candidates.shift();
    return image;
}

export function imageSources(pokemon, isShiny = false) {
    if (!pokemon) return [];
    const { art, normal, shinyArt, shiny } = pokemon.sprites;
    return (isShiny ? [shinyArt, shiny] : [art, normal]).filter(Boolean);
}

export function packArt(pack) {
    const wrapper = element('div', 'pack-foil');
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.append(
        element('span', 'foil-mark', 'KANTO'),
        pokemonImage(imageSources(getPokemon(pack.pokemon))),
        element('span', 'foil-name', pack.name)
    );
    return wrapper;
}

function typesList(types) {
    const list = element('span', 'types');
    for (const type of types) list.append(element('span', 'type-pill', typeLabels[type] ?? type));
    return list;
}

function cardArt(pokemon, shiny, className) {
    const art = element('span', className);
    art.style.setProperty('--type-color', colors[pokemon.types[0]] ?? colors.normal);
    art.append(pokemonImage(imageSources(pokemon, shiny), { lazy: className !== 'detail-art' }));
    return art;
}

export function createCard(pokemon, card, openDetails) {
    const { rarity } = pokemon;
    const name = variantName(pokemon, card.shiny);
    const control = button('pokemon-card rarity-' + rarity + (card.shiny ? ' shiny' : ''),
        undefined, openDetails, 'Ver detalhes de ' + name + (card.quantity ? ', ' + card.quantity + ' unidades' : ''));
    const top = element('span', 'card-top');
    top.append(element('span', '', dexNumber(pokemon.id)), element('span', '', pokemon.stats.hp + ' HP'));
    const stats = element('span', 'card-attributes');
    stats.append(element('span', '', 'ATQ ' + pokemon.stats.attack), element('span', '', 'DEF ' + pokemon.stats.defense));
    const bottom = element('span', 'card-bottom');
    bottom.append(element('span', 'card-rarity', rarityLabels[rarity]));
    if (card.shiny) bottom.append(element('span', 'shiny-label', '✦ Shiny'));
    const value = element('span', 'card-value');
    value.append(element('span', '', formatNumber(card.saleValue) + ' moedas'));
    if (card.quantity) value.append(element('span', '', '×' + formatNumber(card.quantity)));
    control.append(top, cardArt(pokemon, card.shiny, 'card-sprite'), element('span', 'card-name', pokemon.name),
        typesList(pokemon.types), bottom, stats, value);
    if (card.isNew) control.append(element('span', 'new-discovery', 'Nova descoberta'));
    return control;
}

function createDetails(pokemon, shiny, saleValue) {
    const content = document.createDocumentFragment();
    const { rarity } = pokemon;
    const meta = element('div', 'detail-meta rarity-' + rarity);
    meta.append(typesList(pokemon.types), element('strong', 'card-rarity', rarityLabels[rarity] + (shiny ? ' · ✦ Shiny' : '')));
    if (pokemon.legendary || pokemon.mythical) {
        meta.append(element('span', 'muted', pokemon.mythical ? 'Espécie mítica' : 'Espécie lendária'));
    }
    const stats = element('dl', 'detail-stats');
    for (const [key, label] of Object.entries(statLabels)) {
        const value = pokemon.stats[key];
        const row = element('div');
        const meter = element('progress');
        meter.value = value;
        meter.max = Math.max(255, value);
        meter.setAttribute('aria-hidden', 'true');
        const data = element('dd');
        data.append(meter, element('strong', '', value));
        row.append(element('dt', '', label), data);
        stats.append(row);
    }
    content.append(cardArt(pokemon, shiny, 'detail-art'), meta, element('p', 'eyebrow', 'Atributos base · PokéAPI'),
        stats, element('p', '', 'Total de atributos: ' + pokemon.totalStats));
    if (saleValue !== undefined) content.append(element('p', 'muted', 'Valor de venda no jogo: ' + formatNumber(saleValue) + ' moedas'));
    return content;
}

function drawDetail(pokemon, shiny, value) {
    byId('detail-number').textContent = 'Pokédex ' + dexNumber(pokemon.id);
    byId('detail-title').textContent = variantName(pokemon, shiny);
    byId('detail-content').replaceChildren(createDetails(pokemon, shiny, value));
}

export async function showDetails(id, shiny, value) {
    const pokemon = getPokemon(id);
    if (!pokemon || detailDialog.open) return;
    const request = refreshPokemon(id);
    currentDetail = request;
    drawDetail(pokemon, shiny, value);
    const status = byId('detail-status');
    status.textContent = 'Consultando o catálogo…';
    detailDialog.showModal();
    try {
        const updated = await request;
        if (currentDetail !== request || !detailDialog.open) return;
        drawDetail(updated, shiny, value);
        status.textContent = '';
    } catch {
        if (currentDetail === request && detailDialog.open) status.textContent = 'Exibindo os últimos dados recebidos do servidor.';
    }
}

export function showOpening(result, pack, onClose) {
    opening = { cards: result.cards, shown: 0, onClose };
    const stage = byId('opening-stage');
    stage.dataset.pack = pack.id;
    stage.replaceChildren(packArt(pack));
    stage.hidden = false;
    byId('opening-cards').replaceChildren();
    byId('opening-kicker').textContent = result.daily ? 'Recompensa diária' : 'Compra concluída';
    byId('opening-title').textContent = 'Pacote ' + pack.name;
    byId('opening-status').textContent = 'Abrindo pacote…';
    byId('reveal-all').hidden = false;
    byId('finish-opening').hidden = true;
    openingDialog.showModal();
    if (reducedMotion.matches) revealAll();
    else revealTimer = setTimeout(revealNext, 620);
}

function revealNext(schedule = true) {
    const card = opening?.cards[opening.shown];
    if (!card) return;
    opening.shown += 1;
    const pokemon = getPokemon(card.id) ?? card.pokemon;
    const slot = element('div', 'card-slot');
    slot.append(createCard(pokemon, card, () => showDetails(card.id, card.shiny, card.saleValue)));
    byId('opening-stage').hidden = true;
    byId('opening-cards').append(slot);
    if (opening.shown < opening.cards.length) {
        byId('opening-status').textContent = opening.shown + ' de ' + opening.cards.length + ' cartas reveladas';
        if (schedule) revealTimer = setTimeout(revealNext, 230);
        return;
    }
    const discoveries = opening.cards.filter(card => card.isNew).length;
    const shiny = opening.cards.filter(card => card.shiny).length;
    const status = [opening.cards.length + ' cartas adicionadas ao inventário'];
    if (discoveries) status.push(discoveries === 1 ? '1 nova descoberta' : discoveries + ' novas descobertas');
    if (shiny) status.push(shiny + (shiny === 1 ? ' carta shiny' : ' cartas shiny'));
    byId('opening-status').textContent = status.join(' · ') + '.';
    const focused = document.activeElement === byId('reveal-all');
    byId('reveal-all').hidden = true;
    byId('finish-opening').hidden = false;
    if (focused) byId('finish-opening').focus();
}

function revealAll() {
    clearTimeout(revealTimer);
    while (opening && opening.shown < opening.cards.length) revealNext(false);
}

function finishOpening() {
    clearTimeout(revealTimer);
    const onClose = opening?.onClose;
    opening = null;
    openingDialog.close();
    onClose?.();
}

export function bindCardDialogs() {
    byId('reveal-all').addEventListener('click', revealAll);
    byId('finish-opening').addEventListener('click', finishOpening);
    openingDialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (opening && opening.shown < opening.cards.length) revealAll();
        else finishOpening();
    });
    detailDialog.addEventListener('close', () => {
        if (!detailDialog.open) currentDetail = null;
    });
}
