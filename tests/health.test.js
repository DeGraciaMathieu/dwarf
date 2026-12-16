import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeGame, restoreGame } from '../src/save.js';
import { workEffort } from '../src/systems/workEffort.js';
import { EVENTS, openTerrain, makeTerrain, setupColony, addDwarf, addCorpse, addBed, addBrazier, seasonTicks } from './helpers.js';

const conditionOf = (colony, id) => colony.world.getComponent(id, 'condition');

test('miasmes : à côté d un cadavre putréfié, un nain finit par tomber malade et le ressent', () => {
    const colony = setupColony(openTerrain(10, 3));
    const dwarf = addDwarf(colony.world, 2, 1);
    const corpse = addCorpse(colony.world, 4, 1);
    colony.world.addComponent(corpse, 'rotten', {});
    colony.world.removeComponent(dwarf, 'wander');
    const ill = colony.collect(EVENTS.DWARF_FELL_ILL);
    colony.run(160);
    assert.deepEqual(ill, [{ entityId: dwarf, illness: 'miasma' }]);
    assert.equal(conditionOf(colony, dwarf).type, 'miasma');
    const thoughts = colony.world.getComponent(dwarf, 'thoughts').list.map((thought) => thought.type);
    assert.ok(thoughts.includes('fellIll'));
});

test('miasmes : une exposition brève ne rend pas malade', () => {
    const colony = setupColony(openTerrain(10, 3));
    const dwarf = addDwarf(colony.world, 2, 1);
    const corpse = addCorpse(colony.world, 4, 1);
    colony.world.addComponent(corpse, 'rotten', {});
    colony.run(100);
    colony.world.destroyEntity(corpse);
    colony.run(200);
    assert.equal(conditionOf(colony, dwarf), undefined);
});

test('froid : l hiver loin d un brasero refroidit, près d un brasero non', () => {
    const colony = setupColony(makeTerrain(['..........', '..........']));
    const cold = addDwarf(colony.world, 1, 0);
    const warm = addDwarf(colony.world, 8, 1);
    addBrazier(colony.world, 9, 1);
    for (const id of [cold, warm]) {
        colony.world.removeComponent(id, 'wander');
    }
    seasonTicks(colony.world, 1800);
    colony.run(320);
    assert.equal(conditionOf(colony, cold)?.type, 'chill');
    assert.equal(conditionOf(colony, warm), undefined);
});

test('malnutrition : une faim maintenue au maximum rend malade', () => {
    const colony = setupColony(openTerrain(6, 3));
    const dwarf = addDwarf(colony.world, 2, 1, { hunger: 100, health: 30 });
    colony.world.getComponent(dwarf, 'health').max = 1000;
    colony.world.getComponent(dwarf, 'health').value = 1000;
    colony.run(110);
    assert.equal(conditionOf(colony, dwarf)?.type, 'malnutrition');
});

test('maladie : un malade travaille au ralenti', () => {
    const colony = setupColony(openTerrain(6, 3));
    const healthy = addDwarf(colony.world, 1, 1);
    const sick = addDwarf(colony.world, 3, 1);
    colony.world.addComponent(sick, 'condition', { type: 'chill', severity: 60 });
    assert.ok(workEffort(colony.world, sick, 'dig') < workEffort(colony.world, healthy, 'dig'));
});

test('guérison : elle vient d elle-même, bien plus vite à l infirmerie dans un lit', () => {
    const ticksToRecover = (setup) => {
        const colony = setupColony(openTerrain(8, 3));
        const dwarf = addDwarf(colony.world, 3, 1, { fatigue: 0 });
        colony.world.removeComponent(dwarf, 'wander');
        colony.world.addComponent(dwarf, 'condition', { type: 'chill', severity: 60 });
        setup(colony, dwarf);
        const recovered = colony.collect(EVENTS.DWARF_RECOVERED);
        let ticks = 0;
        while (recovered.length === 0 && ticks < 2000) {
            colony.run(1);
            ticks++;
        }
        assert.equal(conditionOf(colony, dwarf), undefined, 'composant retiré une fois guéri');
        return ticks;
    };
    const alone = ticksToRecover(() => {});
    const infirmary = ticksToRecover((colony) => colony.infirmary.add(3, 1));
    const bedded = ticksToRecover((colony, dwarf) => {
        colony.infirmary.add(3, 1);
        addBed(colony.world, 3, 1);
        colony.world.addComponent(dwarf, 'sleeping', {});
        colony.world.getComponent(dwarf, 'fatigue').value = 120;
        colony.world.getComponent(dwarf, 'fatigue').recovery = 0;
    });
    assert.ok(infirmary < alone / 2, `infirmerie ${infirmary} < seul ${alone}`);
    assert.ok(bedded < infirmary, `lit ${bedded} < infirmerie ${infirmary}`);
});

test('séquelle : une blessure grave soignée à l infirmerie peut laisser une trace permanente', () => {
    const colony = setupColony(openTerrain(8, 3), { random: () => 0 });
    const wounded = addDwarf(colony.world, 5, 1, { health: 5 });
    colony.world.addComponent(wounded, 'injury', { bleeding: 0, incapacitated: true });
    colony.infirmary.add(5, 1);
    addDwarf(colony.world, 1, 1, { name: 'Soigneur' });
    const healed = colony.collect(EVENTS.DWARF_HEALED);
    const scars = colony.collect(EVENTS.DWARF_SCARRED);
    colony.run(60);
    assert.equal(healed.length, 1, 'soigné par un camarade');
    assert.equal(scars.length, 1);
    assert.ok(workEffort(colony.world, wounded, 'dig') < 1, 'la séquelle pèse sur le travail');
    colony.run(3000);
    assert.ok(colony.world.getComponent(wounded, 'scar'), 'elle ne guérit pas');
});

test('santé : maladie, exposition et séquelle survivent à la sauvegarde', () => {
    const colony = setupColony(openTerrain(8, 3));
    const dwarf = addDwarf(colony.world, 3, 1);
    colony.world.addComponent(dwarf, 'condition', { type: 'miasma', severity: 42 });
    colony.world.addComponent(dwarf, 'scar', { label: 'jambe raide' });
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));
    colony.world.removeComponent(dwarf, 'condition');
    colony.world.removeComponent(dwarf, 'scar');
    restoreGame(colony, snapshot);
    assert.equal(conditionOf(colony, dwarf).severity, 42);
    assert.equal(colony.world.getComponent(dwarf, 'scar').label, 'jambe raide');
});
