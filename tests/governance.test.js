import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeGame, restoreGame } from '../src/save.js';
import { defaultObjectives } from '../src/systems/stewardSystem.js';
import { EVENTS, openTerrain, setupColony, addDwarf, addBrewery, addMushroom } from './helpers.js';

// colonie gouvernée : `random = 0` → le premier objectif réalisable (la bière, si une
// brasserie existe) et la plus petite quantité (2)
function governedColony({ dwarves = 3, brewery = true, mushrooms = 6 } = {}) {
    const objectives = defaultObjectives();
    const colony = setupColony(openTerrain(16, 6), { objectives, governance: true, random: () => 0 });
    const ids = [];
    for (let i = 0; i < dwarves; i++) {
        ids.push(addDwarf(colony.world, 1 + i, 1, { name: `Nain${i}`, sociability: 0.2 + i * 0.2 }));
    }
    if (brewery) {
        addBrewery(colony.world, 12, 3);
    }
    for (let i = 0; i < mushrooms; i++) {
        addMushroom(colony.world, 4 + i, 4);
    }
    return { colony, objectives, ids };
}

// avance le calendrier : le prochain tick émet un mandat
function dueNow(colony) {
    colony.run(1);
    const id = colony.world.query('governance')[0];
    colony.world.getComponent(id, 'governance').countdown = 1;
}

const thoughtsOf = (colony, id) => colony.world.getComponent(id, 'thoughts').list.map((thought) => thought.type);

test('gouvernance : le nain le plus sociable devient chef, et un successeur remplace un chef mort', () => {
    const { colony, ids } = governedColony({ dwarves: 4 });
    const appointed = colony.collect(EVENTS.CHIEF_APPOINTED);
    colony.run(1);
    assert.deepEqual(appointed, [{ entityId: ids[3] }]);
    colony.world.destroyEntity(ids[3]);
    colony.run(1);
    assert.deepEqual(appointed.at(-1), { entityId: ids[2] }, 'le suivant en sociabilité');
});

test('gouvernance : sans chef (colonie trop petite), aucun mandat', () => {
    const { colony } = governedColony({ dwarves: 2 });
    const issued = colony.collect(EVENTS.MANDATE_ISSUED);
    colony.run(1300);
    assert.equal(issued.length, 0);
    assert.equal(colony.world.query('chief').length, 0);
});

test('mandat : le chef exige des bières, l intendant les fait brasser, le mandat est honoré', () => {
    const { colony, objectives, ids } = governedColony();
    const issued = colony.collect(EVENTS.MANDATE_ISSUED);
    const fulfilled = colony.collect(EVENTS.MANDATE_FULFILLED);
    dueNow(colony);
    colony.run(1);
    assert.equal(issued.length, 1);
    assert.equal(issued[0].label, 'une bière');
    assert.equal(issued[0].quantity, 2);
    const beer = objectives.find((objective) => objective.recipe === 'beer');
    assert.equal(beer.target, 0, 'la cible du joueur est intacte');
    assert.ok(beer.mandate, 'le mandat relève la cible');
    colony.run(2);
    assert.ok(colony.jobBoard.jobs.some((job) => job.recipe === 'beer'), 'des brassages sont postés');

    colony.run(400);
    assert.equal(fulfilled.length, 1);
    assert.equal(beer.mandate, undefined, 'mandat retiré une fois rempli');
    assert.ok(ids.every((id) => thoughtsOf(colony, id).includes('mandateFulfilled')), 'toute la colonie est satisfaite');
});

test('mandat : faute d ingrédient, il échoue à l échéance et le moral collectif baisse', () => {
    const { colony, ids } = governedColony({ mushrooms: 0 });
    const failed = colony.collect(EVENTS.MANDATE_FAILED);
    dueNow(colony);
    colony.run(2);
    const before = ids.map((id) => colony.world.getComponent(id, 'morale').value);
    colony.run(1200);
    assert.equal(failed.length, 1);
    assert.ok(ids.every((id) => thoughtsOf(colony, id).includes('mandateFailed')));
    const after = ids.map((id) => colony.world.getComponent(id, 'morale').value);
    assert.ok(after.every((value, i) => value < before[i] + 1e-9), 'le moral ne monte pas');
});

test('mandat : sans atelier pour aucune recette, le chef attend', () => {
    const { colony } = governedColony({ brewery: false });
    const issued = colony.collect(EVENTS.MANDATE_ISSUED);
    dueNow(colony);
    colony.run(50);
    assert.equal(issued.length, 0);
    assert.equal(colony.world.query('chief').length, 1, 'il y a bien un chef');
});

test('mandat : un mandat en cours survit à la sauvegarde', () => {
    const { colony, objectives } = governedColony({ mushrooms: 0 });
    dueNow(colony);
    colony.run(10);
    const settings = { priorities: { food: 0, construction: 0, resource: 0 }, objectives };
    const snapshot = JSON.parse(JSON.stringify(serializeGame({ ...colony, settings })));

    const reloadedObjectives = defaultObjectives();
    const reloaded = setupColony(openTerrain(16, 6), { objectives: reloadedObjectives, governance: true, random: () => 0 });
    restoreGame({ ...reloaded, settings: { priorities: {}, objectives: reloadedObjectives } }, snapshot);
    const failed = reloaded.collect(EVENTS.MANDATE_FAILED);
    reloaded.run(2);
    assert.ok(reloadedObjectives.find((objective) => objective.recipe === 'beer').mandate, 'le mandat est toujours là');
    assert.equal(reloaded.world.query('chief').length, 1, 'le même chef');
    reloaded.run(1200);
    assert.equal(failed.length, 1);
});
