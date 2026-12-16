export const terrains = {
    forest: { name: 'La forêt', description: 'Les pins murmurent au-dessus du sentier.', color: '#8eaa6b' },
    village: { name: 'Le village', description: 'Quelques maisons au soleil, face à la mer.', color: '#e8ce8d' },
    lake: { name: 'Le lac', description: 'L’eau calme vous ouvre un passage.', color: '#ded49c' },
    mountain: { name: 'La montagne', description: 'De là-haut, l’horizon semble sans fin.', color: '#aaa08c' },
};

const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const key = (q, r) => `${q},${r}`;

export function createGame() {
    const types = Object.keys(terrains);
    const board = new Map();
    for (let q = -3; q <= 3; q++) {
        for (let r = -3; r <= 3; r++) {
            if (Math.abs(q + r) > 3) continue;
            board.set(key(q, r), { q, r, type: types[Math.floor(Math.random() * types.length)] });
        }
    }
    board.get('0,0').type = 'village';
    return { board, discovered: new Set(['0,0']), player: { q: 0, r: 0 } };
}

export function availableCells(game) {
    return directions.map(([dq, dr]) => ({ q: game.player.q + dq, r: game.player.r + dr }))
        .filter(({ q, r }) => game.board.has(key(q, r)));
}

export function movePlayer(game, q, r) {
    if (!availableCells(game).some(cell => cell.q === q && cell.r === r)) return false;
    game.player = { q, r };
    game.discovered.add(key(q, r));
    return true;
}
