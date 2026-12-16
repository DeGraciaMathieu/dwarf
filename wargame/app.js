import { createGame, key, distance, movesFor, combatPreview, resolveCombat, endPhase, LABELS, TABLE, RESULTS } from './rules.js';

import { sound, toggleSound, animate, pulse, rollDie, marker } from './feedback.js';

const $ = selector => document.querySelector(selector);
const camps = ['Corps Nord', 'Corps Sud'];
const terrainNames = { plain: 'Plaine', forest: 'Forêt', hill: 'Hauteur' };
let game = createGame();
let selected = [];
let target = null;
let feedback = '';
let busy = false;
const center = cell => ({ x: 65 + (cell.q + cell.r / 2) * 86, y: 64 + cell.r * 75 });
const polygon = (x, y) => Array.from({ length: 6 }, (_, i) => { const angle = (60 * i - 30) * Math.PI / 180; return `${x + 49 * Math.cos(angle)},${y + 49 * Math.sin(angle)}`; }).join(' ');
const selectedUnits = () => game.units.filter(unit => selected.includes(unit.id));

function renderMap() {
    const active = selectedUnits();
    const moves = active.length === 1 ? movesFor(game, active[0]) : new Map();
    const cells = game.cells.map(cell => {
        const { x, y } = center(cell);
        const unit = game.units.find(unit => distance(unit, cell) === 0);
        const reachable = moves.has(key(cell.q, cell.r));
        const attackable = game.phase === 'combat' && active.length && unit && unit.side !== game.side && active.every(attacker => distance(attacker, unit) === 1);
        const objective = cell.q === 2 && cell.r === 3;
        let decoration = '';
        if (cell.terrain === 'forest') decoration = [-16, 0, 16].map((dx, i) => `<path d="M${x + dx - 9} ${y + 10 - i % 2 * 12}l9 -20 9 20z" fill="#89957c" opacity=".7"/>`).join('');
        if (cell.terrain === 'hill') decoration = `<path d="M${x - 30} ${y + 16}q30 -48 60 0M${x - 23} ${y + 21}q23 -37 46 0M${x - 13} ${y + 23}q13 -23 26 0" fill="none" stroke="#ab9c7a" stroke-width="1.3"/>`;
        if (objective) decoration += `<path d="M${x} ${y - 21}v29m0 -29h17l-5 6 5 6h-17" fill="#b98a48" stroke="#806336" stroke-width="2"/>`;
        const label = unit ? `${camps[unit.side]}, unité ${unit.name}, force ${unit.strength}` : `${terrainNames[cell.terrain]}, ${cell.col + 1}-${cell.r + 1}${objective ? ', objectif' : ''}${reachable ? ', accessible' : ''}`;
        return `<g class="hex ${reachable ? 'reachable' : ''} ${attackable ? 'attackable' : ''}" data-q="${cell.q}" data-r="${cell.r}" role="button" tabindex="0" aria-label="${label}"><polygon points="${polygon(x, y)}" class="hex-fill ${cell.terrain}"/>${decoration}<text x="${x - 26}" y="${y - 25}" class="coordinate">${cell.col + 1}${String(cell.r + 1).padStart(2, '0')}</text>${reachable ? `<circle cx="${x}" cy="${y}" r="5" class="move-dot"/>` : ''}${unit ? counter(unit, x, y) : ''}</g>`;
    }).join('');
    $('#map').innerHTML = `<defs><pattern id="grain" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="3" r=".6" fill="#766a50" opacity=".12"/></pattern></defs><text x="310" y="18" class="map-label" text-anchor="middle">VERS LE FRONT NORD</text>${cells}<text x="310" y="594" class="map-label" text-anchor="middle">VERS LE FRONT SUD</text><rect width="620" height="650" fill="url(#grain)" pointer-events="none"/>`;
}
function counter(unit, x, y) {
    const chosen = selected.includes(unit.id);
    const targeted = target === unit.id;
    const spent = game.phase === 'move' ? unit.moved : unit.attacked;
    return `<g data-unit="${unit.id}" class="counter side-${unit.side} ${chosen ? 'selected' : ''} ${targeted ? 'targeted' : ''}"><rect class="counter-shadow" x="${x - 28}" y="${y - 25}" width="58" height="58" rx="4"/><rect class="counter-body" x="${x - 29}" y="${y - 29}" width="58" height="58" rx="4"/><text x="${x - 20}" y="${y - 16}" class="unit-number">${unit.name}</text>${spent ? `<circle cx="${x + 20}" cy="${y - 19}" r="3" fill="currentColor"/>` : ''}<rect x="${x - 13}" y="${y - 11}" width="26" height="15" fill="none" stroke="currentColor" stroke-width="1.3"/>${unit.type === 'armor' ? `<ellipse cx="${x}" cy="${y - 3.5}" rx="10" ry="5" fill="none" stroke="currentColor"/>` : `<path d="M${x - 13} ${y - 11}l26 15m0 -15l-26 15" stroke="currentColor" stroke-width="1.3"/>`}<text x="${x}" y="${y + 22}" text-anchor="middle" class="unit-strength">${unit.strength} <tspan class="unit-movement">· 3</tspan></text></g>`;
}
function render() {
    document.body.dataset.side = game.side;
    $('#active-side').textContent = camps[game.side].toUpperCase();
    $('#turn').textContent = `TOUR ${String(game.round).padStart(2, '0')} / 06`;
    const moving = game.phase === 'move';
    $('#phase-title').textContent = moving ? 'Déplacez vos unités.' : 'Engagez le combat.';
    $('#move-step').classList.toggle('current', moving);
    $('#combat-step').classList.toggle('current', !moving);
    $('#next').innerHTML = moving ? 'Passer au combat <span>→</span>' : 'Terminer mon tour <span>→</span>';
    $('#phase-note').textContent = moving ? 'Chaque unité peut se déplacer une fois.' : 'Chaque unité peut attaquer une fois.';
    $('#next').disabled = game.winner !== null;
    const active = selectedUnits();
    const defender = game.units.find(unit => unit.id === target);
    if (game.winner !== null) {
        $('#phase-title').textContent = game.winner === 'draw' ? 'Le col reste disputé.' : `${camps[game.winner]} victorieux.`;
        $('#orders').innerHTML = '<div class="empty-order"><span class="order-symbol">⚑</span><h3>Fin de la bataille</h3><p>Ouvrez les règles « ? » pour commencer une nouvelle partie.</p></div>';
    } else if (defender && active.length) {
        const preview = combatPreview(game, active, defender);
        $('#orders').innerHTML = `<p class="eyebrow">ATTAQUE / UNITÉ ${defender.name}</p><div class="odds-summary"><div><span>FORCES</span><strong>${preview.attack}<small> / ${preview.defense}</small></strong></div><div><span>RAPPORT</span><strong>${LABELS[preview.base]}</strong></div><div><span>SHIFT</span><strong>${preview.shift || '0'}</strong></div></div><p class="terrain-note">${terrainNames[preview.terrain]} ${preview.shift ? '· défense : une colonne à gauche' : '· aucun décalage'}</p><div class="odds-strip">${LABELS.map((label, i) => `<span class="${i === preview.column ? 'chosen' : ''}">${label}</span>`).join('')}</div><button id="attack" class="primary attack-button">Lancer le dé <span>⚄</span></button>`;
        $('#attack').onclick = attack;
    } else if (active.length) {
        $('#orders').innerHTML = `<p class="eyebrow">${active.length === 1 ? `UNITÉ ${active[0].name} / ${active[0].type === 'armor' ? 'BLINDÉS' : 'INFANTERIE'}` : `${active.length} UNITÉS SÉLECTIONNÉES`}</p><div class="unit-readout"><strong>${active.reduce((sum, unit) => sum + unit.strength, 0)}</strong><span>FORCE DE COMBAT<br><b>${moving ? '3 points de mouvement' : 'Attaque groupée possible'}</b></span></div><p class="instruction">${moving ? 'Touchez un hexagone éclairé pour vous y déplacer.' : 'Ajoutez des unités ou touchez un ennemi adjacent à tous les attaquants.'}</p>`;
    } else {
        $('#orders').innerHTML = `<div class="empty-order"><span class="order-symbol">${moving ? '⌖' : '⚔'}</span><h3>Sélectionnez ${moving ? 'une unité' : 'vos attaquants'}</h3><p>${moving ? 'Touchez un pion de votre camp pour afficher ses déplacements possibles.' : 'Touchez vos unités, puis un ennemi adjacent pour préparer une attaque.'}</p><div class="camp-key"><i></i>${camps[game.side]} · ${game.side === 0 ? 'pions bleus' : 'pions rouges'}</div></div>`;
    }
    $('#feedback').textContent = feedback;
    renderMap();
}
async function choose(q, r) {
    if (busy || game.winner !== null) return;
    const unit = game.units.find(unit => unit.q === q && unit.r === r);
    const active = selectedUnits();
    if (unit?.side === game.side) {
        if ((game.phase === 'move' && unit.moved) || (game.phase === 'combat' && unit.attacked)) { feedback = 'Cette unité a déjà agi pendant cette phase.'; sound('error'); render(); pulse($('#feedback')); return; }
        selected = selected.includes(unit.id) ? selected.filter(id => id !== unit.id) : game.phase === 'move' ? [unit.id] : [...selected, unit.id];
        target = null;
        feedback = '';
        sound('select');
    } else if (game.phase === 'move' && active.length && movesFor(game, active[0]).has(key(q, r))) {
        setBusy(true);
        sound('move');
        const origin = center(active[0]);
        const destination = center({ q, r });
        await animate($(`[data-unit="${active[0].id}"]`), [{ transform: 'translate(0, 0)' }, { transform: `translate(${destination.x - origin.x}px, ${destination.y - origin.y}px)` }], 420);
        Object.assign(active[0], { q, r, moved: true });
        setBusy(false);
        feedback = `Unité ${active[0].name} déplacée.`;
        selected = [];
    } else if (game.phase === 'combat' && unit && active.length && active.every(attacker => distance(attacker, unit) === 1)) {
        target = unit.id;
        feedback = '';
        sound('select');
    } else { sound('error'); feedback = game.phase === 'move' ? 'Choisissez une unité disponible ou une case éclairée.' : 'La cible doit être adjacente à chaque unité sélectionnée.'; }
    render();
    if (unit) pulse($(`[data-unit="${unit.id}"]`));
    if (feedback) pulse($('#feedback'));
}
function setBusy(value) {
    busy = value;
    $('#next').disabled = value || game.winner !== null;
    $('#help').disabled = value;
    $('#show-table').disabled = value;
    if ($('#attack')) $('#attack').disabled = value;
    $('#map').setAttribute('aria-busy', String(value));
}
async function attack() {
    if (busy || game.winner !== null) return;
    setBusy(true);
    const defender = game.units.find(unit => unit.id === target);
    const attackers = selectedUnits();
    const before = [...attackers, defender].map(unit => ({ ...unit }));
    const die = Math.floor(Math.random() * 6) + 1;
    await rollDie(die);
    const result = resolveCombat(game, attackers, defender, die);
    sound(result.result === 'NE' ? 'neutral' : result.result === 'DR' && !result.retreatBlocked ? 'retreat' : 'impact');
    await Promise.all(before.map(async previous => {
        const current = game.units.find(unit => unit.id === previous.id);
        const element = $(`[data-unit="${previous.id}"]`);
        const origin = center(previous);
        if (!current) {
            await Promise.all([animate(element, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.65)' }], 500), marker($('#map'), origin, 'ÉLIMINÉ', true)]);
        } else if (current.strength < previous.strength) {
            await Promise.all([animate(element, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)', offset: .2 }, { transform: 'translateX(7px)', offset: .4 }, { transform: 'translateX(-4px)', offset: .6 }, { transform: 'translateX(0)' }]), marker($('#map'), origin, '−1', true)]);
        } else if (distance(previous, current) > 0) {
            const destination = center(current);
            await Promise.all([animate(element, [{ transform: 'translate(0, 0)' }, { transform: `translate(${destination.x - origin.x}px, ${destination.y - origin.y}px)` }], 550), marker($('#map'), origin, 'RETRAITE')]);
        } else if (previous.id === defender.id) {
            await marker($('#map'), origin, 'TIENT BON');
        }
    }));
    feedback = `Dé : ${result.die} · ${LABELS[result.column]} → ${RESULTS[result.result]}${result.retreatBlocked ? ' impossible : −1 force' : ''}.`;
    selected = [];
    target = null;
    setBusy(false);
    render();
    pulse($('#feedback'));
    if (game.winner !== null) sound('victory');
}
$('#map').addEventListener('click', event => { const hex = event.target.closest('[data-q]'); if (hex) choose(Number(hex.dataset.q), Number(hex.dataset.r)); });
$('#map').addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); const hex = event.target.closest('[data-q]'); if (hex) choose(Number(hex.dataset.q), Number(hex.dataset.r)); } });
$('#next').onclick = () => {
    if (busy || game.winner !== null) return;
    const wasCombat = game.phase === 'combat';
    endPhase(game);
    sound(game.winner !== null ? 'victory' : 'phase');
    selected = []; target = null; feedback = '';
    render();
    if (wasCombat && game.winner === null) { $('#handoff-title').textContent = `Au ${camps[game.side]}.`; $('#handoff').showModal(); }
};
$('#help').onclick = () => $('#rules-dialog').showModal();
$('#show-table').onclick = () => $('#table-dialog').showModal();
document.querySelectorAll('.close').forEach(button => { button.onclick = () => button.closest('dialog').close(); });
$('#ready').onclick = () => { sound('select'); $('#handoff').close(); };
$('#sound-toggle').onclick = () => {
    const muted = toggleSound();
    $('#sound-toggle').textContent = muted ? 'Son : non' : 'Son : oui';
    $('#sound-toggle').setAttribute('aria-pressed', String(!muted));
    if (!muted) sound('select');
};
$('#restart').onclick = () => { game = createGame(); selected = []; target = null; feedback = ''; $('#rules-dialog').close(); render(); };
$('#combat-table').innerHTML = `<table><thead><tr><th>Dé</th>${LABELS.map(label => `<th>${label}</th>`).join('')}</tr></thead><tbody>${TABLE.map((row, i) => `<tr><th>${i + 1}</th>${row.map(result => `<td>${result}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
render();
