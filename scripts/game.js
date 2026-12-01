import { gameApi as api, getPokemon, loadCatalog } from './api.js';
import { bindCardDialogs, byId, element, formatNumber, reducedMotion, showDetails, showOpening, variantName } from './cards.js';
import { bindFilters, renderDex, renderInventory, renderShop, totalCards } from './views.js';

const sections = ['shop', 'inventory', 'pokedex'];
const openingDialog = byId('opening-dialog');
const saleDialog = byId('sale-dialog');
const resetDialog = byId('reset-dialog');
const saleQuantity = byId('sale-quantity');
let catalog = [];
let packs = [];
let view = 'shop';
let state;
let daily;
let dailyReceivedAt;
let nextDailyCheck = 0;
let sale;
let connecting = false;
let busy = false;
let needsSync = false;
let progressRefresh;
let welcomeProgressRequest;

function notice(message, error = false) {
    const current = element('p', 'notice' + (error ? ' error' : ''), message);
    const notices = byId('notices');
    notices.append(current);
    if (notices.children.length > 3) notices.firstElementChild.remove();
    setTimeout(() => current.remove(), 5000);
}

function connectionStatus(message, retry = false) {
    const status = byId('catalog-status');
    status.textContent = message;
    status.hidden = !message;
    byId('retry-catalog').hidden = !retry;
}

function actionsBlocked() {
    return !state || busy || needsSync || openingDialog.open;
}

function applyProgress(snapshot) {
    state = { ...snapshot.progress, inventory: Object.values(snapshot.progress.inventory) };
    daily = snapshot.daily;
    dailyReceivedAt = performance.now();
    needsSync = false;
    connectionStatus('');
    render();
}

async function connect() {
    if (state) {
        if (needsSync) {
            connectionStatus('Atualizando progresso…');
            await refreshProgress();
        }
        return;
    }
    if (connecting) return;
    connecting = true;
    connectionStatus('Carregando catálogo e progresso…');
    byId('game-content').setAttribute('aria-busy', 'true');
    try {
        const [species, shop, player] = await Promise.all([
            loadCatalog(),
            api.getPacks(),
            welcomeProgressRequest ?? api.getProgress()
        ]);
        catalog = species;
        packs = shop.packs;
        renderShop(shop, buyPack);
        applyProgress(player);
    } catch (error) {
        connectionStatus(error.message, true);
    } finally {
        connecting = false;
        byId('game-content').setAttribute('aria-busy', 'false');
    }
}

async function refreshProgress() {
    if (!state || busy || progressRefresh) return;
    const request = api.getProgress();
    progressRefresh = request;
    try {
        const snapshot = await request;
        if (progressRefresh === request) applyProgress(snapshot);
    } catch (error) {
        if (progressRefresh === request && needsSync) connectionStatus(error.message, true);
    } finally {
        if (progressRefresh === request) progressRefresh = null;
    }
}

async function performAction(request, onSuccess, onError = error => notice(error.message, true)) {
    if (actionsBlocked()) return;
    busy = true;
    progressRefresh = null;
    byId('game-content').setAttribute('aria-busy', 'true');
    syncControls();
    try {
        const snapshot = await request();
        applyProgress(snapshot);
        onSuccess(snapshot);
    } catch (error) {
        onError(error);
        try {
            applyProgress(await api.getProgress());
        } catch {
            needsSync = true;
            connectionStatus('Não foi possível confirmar o progresso. Tente atualizar antes de fazer outra operação.', true);
        }
    } finally {
        busy = false;
        byId('game-content').setAttribute('aria-busy', 'false');
        syncControls();
    }
}

function buyPack(packId) {
    if (!packId && !daily?.available) return;
    return performAction(() => packId ? api.buyPack(packId) : api.claimDaily(), ({ opening }) => {
        const pack = packs.find(pack => pack.id === opening.packId);
        showOpening(opening, pack, () => {
            navigate('shop', false);
            const trigger = packId ? document.querySelector('.pack-tile[data-pack="' + packId + '"] .pack-buy') : byId('daily-button');
            if (trigger && !trigger.disabled) trigger.focus();
            else byId('shop-title').focus({ preventScroll: true });
        });
    });
}

function updateDaily() {
    const blocked = actionsBlocked();
    const clock = byId('daily-clock');
    byId('daily-button').disabled = blocked || !daily?.available;
    if (!daily || daily.available) {
        clock.textContent = daily ? 'Disponível · grátis' : 'Aguardando servidor';
        return;
    }
    const now = performance.now();
    const remaining = Date.parse(daily.nextAt) - Date.parse(daily.serverTime) - (now - dailyReceivedAt);
    if (!(remaining > 0)) {
        clock.textContent = 'Verificando disponibilidade…';
        if (!blocked && now >= nextDailyCheck) {
            nextDailyCheck = now + 15000;
            refreshDaily(daily);
        }
        return;
    }
    const seconds = Math.ceil(remaining / 1000);
    const count = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map(value => String(value).padStart(2, '0')).join(':');
    clock.textContent = 'Em ' + count;
}

async function refreshDaily(previous) {
    const current = await api.getDaily().catch(() => null);
    if (!current || daily !== previous || busy || needsSync) return;
    daily = current;
    dailyReceivedAt = performance.now();
    updateDaily();
}

function ownedCard(id, shiny) {
    return state.inventory.find(card => card.id === id && card.shiny === shiny);
}

function openDetails(id, shiny, value = ownedCard(id, shiny)?.saleValue) {
    return showDetails(id, shiny, value);
}

function updateSale() {
    if (!sale || !saleDialog.open) return;
    const card = ownedCard(sale.id, sale.shiny);
    const available = card?.quantity ?? 0;
    const value = card?.saleValue ?? sale.saleValue;
    saleQuantity.max = available;
    byId('sale-info').textContent = formatNumber(available) + ' disponíveis · ' + formatNumber(value) + ' moedas por unidade';
    const quantity = saleQuantity.valueAsNumber;
    const valid = saleQuantity.validity.valid && Number.isSafeInteger(quantity);
    byId('sale-total').textContent = 'Total estimado: ' + formatNumber(valid ? quantity * value : 0) + ' moedas';
    byId('confirm-sale').disabled = !valid || actionsBlocked();
}

function showSale(card) {
    if (actionsBlocked()) return;
    sale = card;
    byId('sale-pokemon').textContent = variantName(getPokemon(card.id), card.shiny);
    saleQuantity.value = '1';
    byId('sale-error').textContent = '';
    saleDialog.showModal();
    updateSale();
    saleQuantity.focus();
}

function confirmSale(event) {
    event.preventDefault();
    if (!sale || !saleDialog.open || actionsBlocked() || !event.currentTarget.reportValidity()) return;
    const { id, shiny } = sale;
    const quantity = saleQuantity.valueAsNumber;
    return performAction(() => api.sellCard(id, shiny, quantity), ({ earned }) => {
        saleDialog.close();
        byId('inventory-title').focus({ preventScroll: true });
        notice('Venda concluída. Você recebeu ' + formatNumber(earned) + ' moedas.');
    }, error => {
        if (saleDialog.open) byId('sale-error').textContent = error.message;
        else notice(error.message, true);
    });
}

function resetProgress() {
    return performAction(api.reset, () => {
        resetDialog.close();
        navigate('shop');
        notice('Progresso reiniciado.');
    }, error => {
        resetDialog.close();
        notice(error.message, true);
    });
}

function syncControls() {
    const blocked = actionsBlocked();
    for (const control of document.querySelectorAll('.pack-buy, .sell-button, #reset-game, #confirm-reset')) {
        control.disabled = blocked;
    }
    updateSale();
    updateDaily();
}

function render() {
    if (state) {
        byId('player-coins').textContent = formatNumber(state.coins);
        byId('player-cards').textContent = formatNumber(totalCards(state.inventory));
        byId('player-discovered').textContent = formatNumber(state.discovered.length) + '/' + formatNumber(catalog.length);
        if (view === 'inventory') renderInventory(state.inventory, openDetails, showSale);
        if (view === 'pokedex') renderDex(catalog, state, openDetails);
    }
    syncControls();
}

function navigate(next, focus = true) {
    view = next;
    for (const id of sections) byId(id).hidden = id !== next;
    for (const control of document.querySelectorAll('[data-view]')) {
        if (control.dataset.view === next) control.setAttribute('aria-current', 'page');
        else control.removeAttribute('aria-current');
    }
    render();
    if (focus) {
        byId(next + '-title').focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
}

function enterGame() {
    if (byId('welcome').hidden) return;
    byId('welcome').hidden = true;
    byId('game').hidden = false;
    document.querySelector('.skip-link').hidden = false;
    navigate('shop');
    setInterval(updateDaily, 1000);
    connect();
}

async function checkSavedProgress() {
    welcomeProgressRequest = api.getProgress();
    try {
        const { progress } = await welcomeProgressRequest;
        const hasProgress = progress.discovered.length > 0 || Object.keys(progress.inventory).length > 0;
        if (!byId('welcome').hidden) byId('continue-game').hidden = !hasProgress;
    } catch (error) {
        if (!byId('welcome').hidden) byId('welcome-status').textContent = error.message;
    } finally {
        welcomeProgressRequest = null;
    }
}

byId('start-game').addEventListener('click', enterGame);
byId('continue-game').addEventListener('click', enterGame);
byId('retry-catalog').addEventListener('click', connect);
byId('toggle-menu').addEventListener('click', event => {
    const expanded = byId('sidebar').classList.toggle('expanded');
    event.currentTarget.setAttribute('aria-expanded', String(expanded));
    event.currentTarget.setAttribute('aria-label', expanded ? 'Recolher menu' : 'Expandir menu');
});
for (const control of document.querySelectorAll('[data-view]')) {
    control.addEventListener('click', () => navigate(control.dataset.view));
}
byId('browse-packs').addEventListener('click', () => {
    byId('packs-title').focus({ preventScroll: true });
    byId('shop-packs').scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
});
byId('daily-button').addEventListener('click', () => buyPack());
for (const control of document.querySelectorAll('[data-close]')) {
    control.addEventListener('click', () => byId(control.dataset.close).close());
}
saleDialog.addEventListener('close', () => {
    if (!saleDialog.open) sale = null;
});
saleQuantity.addEventListener('input', updateSale);
byId('sale-form').addEventListener('submit', confirmSale);
byId('reset-game').addEventListener('click', () => resetDialog.showModal());
byId('confirm-reset').addEventListener('click', resetProgress);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshProgress();
});
bindFilters(render);
bindCardDialogs();
syncControls();
checkSavedProgress();
