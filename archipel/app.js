import { terrains, createGame, availableCells, movePlayer, key } from './game.js';

const map = document.querySelector('#map');
const placeButton = document.querySelector('#place');
const feedback = document.querySelector('#feedback');
let game = createGame();
let selected = null;
const radius = 48;
const polygon = Array.from({ length: 6 }, (_, index) => {
    const angle = index * Math.PI / 3;
    return `${Math.cos(angle) * (radius - 2)},${Math.sin(angle) * (radius - 2)}`;
}).join(' ');

function pawn(x, y, color) {
    return `<g transform="translate(${x} ${y})"><ellipse cx="3" cy="7" rx="9" ry="5" fill="#27322730"/><path d="M-6 1 L-5-13 Q0-18 5-13 L6 1 Q0 6-6 1" fill="${color}"/><ellipse cy="-13" rx="5" ry="3" fill="#ffffff25"/></g>`;
}

function tileArt(type) {
    const ground = `<polygon points="${polygon}" transform="translate(0 5)" fill="#756c50"/><polygon points="${polygon}" fill="${terrains[type].color}" stroke="#f5e5b7" stroke-width="2"/>`;
    const flower = (x, y) => `<g transform="translate(${x} ${y})" stroke="#7e995b" stroke-width="2"><path d="M0 7V-4M0 3L-5-1M0 0L5-4"/><circle cy="-5" r="3" fill="#f5de79" stroke="none"/></g>`;
    if (type === 'forest') return ground + `<ellipse cy="14" rx="27" ry="10" fill="#657d4d44"/>` + [[-20, 3], [0, -13], [20, 5]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M0 4V15" stroke="#716345" stroke-width="4"/><path d="M-10 6L0-15L10 6Z" fill="#3f6850"/><path d="M-8-1L0-19L8-1Z" fill="#547e57"/></g>`).join('');
    if (type === 'village') return ground + flower(-24, -10) + flower(22, 2) + `<path d="M-15 20h11v7h-11z" fill="#f8e5bd"/>` + `<path d="M-8 8h16v14H-8Z" fill="#f8e5bd"/><path d="M-12 9L0-3L12 9Z" fill="#a66b4d"/><path d="M-2 15h4v7h-4Z" fill="#8c7958"/>`;
    if (type === 'lake') return ground + `<path d="M-29-5L-23-21L-6-28L14-23L28-8L25 12L11 27L-9 25L-26 13Z" fill="#d7ebce"/><path d="M-24-5L-19-18L-5-23L12-18L23-7L20 10L9 22L-7 20L-21 10Z" fill="#82bdb6"/><path d="M-12-7h13M3 4h12M-11 12h8" stroke="#c4e4d4" stroke-width="2" stroke-linecap="round"/>`;
    return ground + `<path d="M-29 18L-10-20L6 18Z" fill="#797e72"/><path d="M-10-20L6 18H-5Z" fill="#626d63"/><path d="M-17-7L-10-20L-4-6L-10-9Z" fill="#e2dfcd"/><path d="M-3 20L15-13L31 20Z" fill="#929586"/><path d="M15-13L31 20H17Z" fill="#757e73"/>`;
}

function position(q, r) {
    return { x: 340 + radius * 1.5 * q, y: 312 + radius * Math.sqrt(3) * (r + q / 2) };
}

function renderBoard() {
    const neighbors = availableCells(game);
    map.innerHTML = [...game.board.values()].sort((a, b) => position(a.q, a.r).y - position(b.q, b.r).y).map(tile => {
        const { q, r } = tile;
        const { x, y } = position(q, r);
        const discovered = game.discovered.has(key(q, r));
        const reachable = neighbors.some(cell => cell.q === q && cell.r === r);
        const isSelected = selected?.q === q && selected?.r === r;
        const isPlayer = game.player.q === q && game.player.r === r;
        const label = discovered ? terrains[tile.type].name : 'Terre inconnue';
        const art = discovered ? tileArt(tile.type) : `<polygon points="${polygon}" fill="#bfd0ab" stroke="#d4dfbb" stroke-width="1"/><text text-anchor="middle" y="5" fill="#8da58a" font-size="17">${reachable ? '?' : '·'}</text>`;
        return `<g transform="translate(${x} ${y})" ${reachable ? `class="destination" tabindex="0" role="button" aria-label="${label} : se déplacer" aria-pressed="${isSelected}" data-q="${q}" data-r="${r}"` : `aria-label="${label}${isPlayer ? ', votre position' : ''}"`}>${art}${reachable ? `<polygon class="reachable-ring" points="${polygon}"/>` : ''}${isSelected ? `<polygon class="selected-ring" points="${polygon}"/>` : ''}${isPlayer ? `<ellipse cy="12" rx="15" ry="9" fill="#fff4cb"/>${pawn(0, 5, '#bd644b')}` : ''}</g>`;
    }).join('');
}

function render() {
    renderBoard();
    const count = game.discovered.size;
    const finished = count === game.board.size;
    const type = game.board.get(key(game.player.q, game.player.r)).type;
    document.querySelector('#score').textContent = count;
    document.querySelector('#placement-count').textContent = `${String(count).padStart(2, '0')} / 37 CASES`;
    document.querySelector('#remaining').textContent = `${37 - count} cases à découvrir`;
    document.querySelector('#tile-caption').textContent = finished ? 'L’ÎLE EST EXPLORÉE' : 'VOUS ÊTES ICI';
    document.querySelector('#tile-preview').innerHTML = `<g transform="translate(90 74) scale(1.25)">${tileArt(type)}${pawn(0, 6, '#bd644b')}</g>`;
    document.querySelector('#tile-name').textContent = terrains[type].name;
    document.querySelector('#tile-description').textContent = terrains[type].description;
    document.querySelector('#board-hint').textContent = finished ? 'Toute l’île est découverte !' : 'Votre pion : corail · Cases voisines : pointillées';
    placeButton.disabled = !selected;
    placeButton.innerHTML = selected ? 'Explorer cette case <span>→</span>' : 'Choisir une destination <span>↗</span>';
}

function selectCell(target) {
    const cell = target.closest('.destination');
    if (!cell) return;
    selected = { q: Number(cell.dataset.q), r: Number(cell.dataset.r) };
    const known = game.discovered.has(key(selected.q, selected.r));
    feedback.textContent = known ? 'Un chemin connu. Confirmez pour vous déplacer.' : 'Une terre inconnue… Confirmez pour la découvrir.';
    render();
}

map.addEventListener('click', event => selectCell(event.target));
map.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    selectCell(event.target);
    placeButton.focus();
});

placeButton.addEventListener('click', () => {
    if (!selected) return;
    const wasKnown = game.discovered.has(key(selected.q, selected.r));
    if (!movePlayer(game, selected.q, selected.r)) return;
    selected = null;
    const terrain = terrains[game.board.get(key(game.player.q, game.player.r)).type];
    feedback.textContent = game.discovered.size === 37 ? 'Bravo ! Vous avez découvert chaque recoin de l’île.' : wasKnown ? `Vous retrouvez ${terrain.name.toLowerCase()}. Poursuivez votre chemin.` : `${terrain.name} se dévoile. ${terrain.description}`;
    render();
});

document.querySelector('#new-game').addEventListener('click', () => {
    game = createGame();
    selected = null;
    feedback.textContent = 'Une nouvelle île vous attend. Touchez une case voisine.';
    render();
});

const rules = document.querySelector('#rules');
document.querySelector('#help').addEventListener('click', () => rules.showModal());
rules.querySelectorAll('.close').forEach(button => button.addEventListener('click', () => rules.close()));
render();
