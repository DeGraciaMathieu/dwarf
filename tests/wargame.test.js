import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, movesFor, combatPreview, resolveCombat, endPhase, key } from '../wargame/rules.js';

test('wargame: déplacements limités par le terrain et les pions', () => {
    const game = createGame();
    const unit = game.units[0];
    const moves = movesFor(game, unit);
    assert.equal(moves.has(key(game.units[2].q, game.units[2].r)), false);
    assert.equal(moves.has(key(0, 2)), true);
    assert.equal(moves.has(key(0, 3)), false);
    unit.moved = true;
    assert.equal(movesFor(game, unit).size, 0);
});

test('wargame: rapport arrondi vers le bas puis décalé par la hauteur', () => {
    const game = createGame();
    const defender = game.units[4];
    Object.assign(defender, { q: 2, r: 3, strength: 4 });
    const preview = combatPreview(game, [{ strength: 11 }], defender);
    assert.equal(preview.base, 3);
    assert.equal(preview.shift, -1);
    assert.equal(preview.column, 2);
    assert.equal(combatPreview(game, [{ strength: 1 }], defender).column, 0);
});

test('wargame: combat groupé, élimination et interdiction de rejouer', () => {
    const game = createGame();
    game.phase = 'combat';
    const [a, b] = game.units;
    const defender = game.units[4];
    Object.assign(a, { q: 1, r: 1, strength: 6 });
    Object.assign(b, { q: 2, r: 0, strength: 6 });
    Object.assign(defender, { q: 2, r: 1, strength: 3 });
    const result = resolveCombat(game, [a, b], defender, 6);
    assert.equal(result.result, 'DE');
    assert.equal(game.units.includes(defender), false);
    assert.ok(a.attacked && b.attacked);
    assert.throws(() => resolveCombat(game, [a], game.units[4], 3));
});

test('wargame: alternance IGO-UGO et victoire à la fin du sixième tour', () => {
    const game = createGame();
    endPhase(game);
    assert.equal(game.phase, 'combat');
    endPhase(game);
    assert.equal(game.side, 1);
    assert.equal(game.round, 1);
    endPhase(game);
    endPhase(game);
    assert.equal(game.round, 2);
    assert.equal(game.side, 0);
    Object.assign(game, { round: 6, side: 1, phase: 'combat' });
    Object.assign(game.units[0], { q: 2, r: 3 });
    endPhase(game);
    assert.equal(game.winner, 0);
});
