import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JobBoard } from '../src/core/jobBoard.js';
import { DesignationControl } from '../src/ui/designation.js';
import { jobBias } from '../src/systems/workPriorities.js';
import { makeTerrain, setupColony } from './helpers.js';

globalThis.window ??= { addEventListener: () => {} };

const bias = (priorities) => (job) => jobBias(priorities, job);

test('priorité : claim sert le job prioritaire même plus éloigné', () => {
    const board = new JobBoard();
    board.post({ type: 'dig', target: { x: 1, y: 0 } }); // normal, proche
    board.post({ type: 'dig', target: { x: 10, y: 0 }, priority: 1 }); // urgent, loin

    const claimed = board.claim(1, { x: 0, y: 0 });

    assert.equal(claimed.target.x, 10);
});

test('priorité : à priorité égale, le plus proche est servi', () => {
    const board = new JobBoard();
    board.post({ type: 'dig', target: { x: 5, y: 0 } });
    board.post({ type: 'dig', target: { x: 2, y: 0 } });

    const claimed = board.claim(1, { x: 0, y: 0 });

    assert.equal(claimed.target.x, 2);
});

test('priorité : une gauge de colonie incline le choix vers sa catégorie', () => {
    const board = new JobBoard();
    board.post({ type: 'chop', target: { x: 5, y: 0 } }); // ressource, plus loin
    board.post({ type: 'build', target: { x: 2, y: 0 } }); // construction, plus proche
    const priorities = { food: 0, construction: 0, resource: 2 };

    const claimed = board.claim(1, { x: 0, y: 0 }, bias(priorities));

    assert.equal(claimed.type, 'chop', 'le biais ressources l\'emporte sur la proximité');
});

test('priorité : le biais de gauge ne dépasse pas l\'outil urgent', () => {
    const board = new JobBoard();
    board.post({ type: 'build', target: { x: 1, y: 0 }, priority: 1 }); // urgent, proche
    board.post({ type: 'chop', target: { x: 3, y: 0 } }); // ressources à fond, plus loin
    const priorities = { food: 0, construction: 0, resource: 2 };

    const claimed = board.claim(1, { x: 0, y: 0 }, bias(priorities));

    assert.equal(claimed.type, 'build', 'urgent domine toujours le biais de gauge');
});

test('priorité : un job hors catégorie (haul) ignore les gauges', () => {
    const board = new JobBoard();
    board.post({ type: 'haul', target: { x: 5, y: 0 } }); // neutre, plus loin
    board.post({ type: 'chop', target: { x: 2, y: 0 } }); // ressource, plus proche
    const priorities = { food: 0, construction: 0, resource: -2 };

    // même en dépriorisant les ressources, le chop proche reste choisi : le haul
    // neutre ne reçoit aucun bonus (−2×5 sur chop = −10, mais chop à −2 vs haul à −5)
    const claimed = board.claim(1, { x: 0, y: 0 }, bias(priorities));

    assert.equal(claimed.type, 'haul', 'dépriorisées, les ressources cèdent au job neutre');
});

test('priorité : l\'outil urgent pose des désignations prioritaires', () => {
    const colony = setupColony(makeTerrain(['..#..']));
    const control = new DesignationControl({
        canvas: { addEventListener: () => {} },
        toolbar: { querySelectorAll: () => [], querySelector: () => null },
        world: colony.world,
        terrain: colony.terrain,
        jobBoard: colony.jobBoard,
        stockpiles: colony.stockpiles,
        farms: colony.farms,
        fishingSpots: colony.fishingSpots,
        graves: colony.graves,
        tileSize: 20,
    });

    control.mode = 'designate';
    control.urgent = true;
    control.apply({ x: 2, y: 0 }); // mur

    const job = colony.jobBoard.jobs.find((j) => j.type === 'dig');
    assert.equal(job.priority, 1);
});
