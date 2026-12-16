export const COLS = 6;
export const ROWS = 7;
export const ODDS = [0.5, 1, 1.5, 2, 3, 4, 5];
export const LABELS = ['1:2', '1:1', '3:2', '2:1', '3:1', '4:1', '5:1'];
export const TABLE = [
    ['AL', 'AL', 'AL', 'NE', 'NE', 'DR', 'DR'],
    ['AL', 'AL', 'NE', 'NE', 'DR', 'DR', 'DL'],
    ['AL', 'NE', 'NE', 'DR', 'DR', 'DL', 'DL'],
    ['NE', 'NE', 'DR', 'DR', 'DL', 'DL', 'DE'],
    ['NE', 'DR', 'DR', 'DL', 'DL', 'DE', 'DE'],
    ['DR', 'DR', 'DL', 'DL', 'DE', 'DE', 'DE'],
];
export const RESULTS = { AL: 'Attaquants : −1 force chacun', NE: 'Aucun effet', DR: 'Défenseur : retraite', DL: 'Défenseur : −1 force', DE: 'Défenseur éliminé' };
export const key = (q, r) => `${q},${r}`;
export const distance = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
export function createGame() {
    const woods = ['0,2', '1,2', '4,2', '5,2', '0,4', '1,5', '4,4', '5,5'];
    const hills = ['2,2', '3,3', '2,4'];
    const cells = [];
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const terrain = hills.includes(key(col, row)) ? 'hill' : woods.includes(key(col, row)) ? 'forest' : 'plain';
            cells.push({ q: col - Math.floor(row / 2), r: row, col, terrain });
        }
    }
    const specifications = [
        ['a1', 0, 1, 0, 4, '01', 'infantry'], ['a2', 0, 3, 0, 4, '02', 'infantry'],
        ['a3', 0, 2, 1, 6, '03', 'armor'], ['a4', 0, 4, 1, 3, '04', 'infantry'],
        ['b1', 1, 1, 6, 4, '11', 'infantry'], ['b2', 1, 3, 6, 4, '12', 'infantry'],
        ['b3', 1, 2, 5, 6, '13', 'armor'], ['b4', 1, 4, 5, 3, '14', 'infantry'],
    ];
    const units = specifications.map(([id, side, col, r, strength, name, type]) => ({ id, side, q: col - Math.floor(r / 2), r, strength, name, type, moved: false, attacked: false }));
    return { cells, units, side: 0, round: 1, phase: 'move', winner: null };
}
export function movesFor(game, unit) {
    if (unit.moved || unit.side !== game.side || game.phase !== 'move') return new Map();
    const costs = new Map([[key(unit.q, unit.r), 0]]);
    const queue = [unit];
    while (queue.length) {
        const current = queue.shift();
        for (const cell of game.cells.filter(cell => distance(current, cell) === 1)) {
            if (game.units.some(other => other !== unit && distance(other, cell) === 0)) continue;
            const cost = costs.get(key(current.q, current.r)) + (cell.terrain === 'plain' ? 1 : 2);
            const cellKey = key(cell.q, cell.r);
            if (cost > 3 || cost >= (costs.get(cellKey) ?? Infinity)) continue;
            costs.set(cellKey, cost);
            queue.push(cell);
        }
    }
    costs.delete(key(unit.q, unit.r));
    return costs;
}
export function combatPreview(game, attackers, defender) {
    const attack = attackers.reduce((sum, unit) => sum + unit.strength, 0);
    const ratio = attack / defender.strength;
    const base = Math.max(0, ODDS.findLastIndex(odds => odds <= ratio));
    const terrain = game.cells.find(cell => distance(cell, defender) === 0).terrain;
    const shift = terrain === 'plain' ? 0 : -1;
    return { attack, defense: defender.strength, base, shift, column: Math.max(0, base + shift), terrain };
}
export function resolveCombat(game, attackers, defender, die) {
    if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error('Dé invalide');
    if (game.phase !== 'combat' || !attackers.length || defender.side === game.side || attackers.some(unit => unit.side !== game.side || unit.attacked || distance(unit, defender) !== 1)) throw new Error('Attaque invalide');
    const preview = combatPreview(game, attackers, defender);
    const result = TABLE[die - 1][preview.column];
    let retreatBlocked = false;
    attackers.forEach(unit => { unit.attacked = true; });
    if (result === 'AL') attackers.forEach(unit => { unit.strength--; });
    if (result === 'DL') defender.strength--;
    if (result === 'DE') defender.strength = 0;
    if (result === 'DR') {
        const retreat = game.cells.filter(cell => distance(cell, defender) === 1 && !game.units.some(unit => distance(unit, cell) === 0) && attackers.every(unit => distance(unit, cell) > 1))
            .sort((a, b) => defender.side === 0 ? a.r - b.r : b.r - a.r)[0];
        if (retreat) { defender.q = retreat.q; defender.r = retreat.r; }
        else { defender.strength--; retreatBlocked = true; }
    }
    game.units = game.units.filter(unit => unit.strength > 0);
    if (!game.units.some(unit => unit.side !== game.side)) game.winner = game.side;
    if (!game.units.some(unit => unit.side === game.side)) game.winner = 1 - game.side;
    return { ...preview, result, die, retreatBlocked };
}
export function endPhase(game) {
    if (game.winner !== null) return;
    if (game.phase === 'move') { game.phase = 'combat'; return; }
    if (game.side === 1) {
        if (game.round === 6) {
            const holder = game.units.find(unit => unit.q === 2 && unit.r === 3);
            game.winner = holder ? holder.side : 'draw';
            return;
        }
        game.round++;
    }
    game.side = 1 - game.side;
    game.phase = 'move';
    game.units.filter(unit => unit.side === game.side).forEach(unit => { unit.moved = false; unit.attacked = false; });
}
