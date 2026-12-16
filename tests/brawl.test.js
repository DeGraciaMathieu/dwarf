import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/core/world.js';
import { EventBus } from '../src/core/eventBus.js';
import { JobBoard } from '../src/core/jobBoard.js';
import { CombatSystem } from '../src/systems/combatSystem.js';
import { EVENTS, data, openTerrain, setupColony, addDwarf } from './helpers.js';

test('rixe : un nain ivre cherche la bagarre et sa victime riposte', () => {
    const colony = setupColony(openTerrain(12, 3));
    const drunkard = addDwarf(colony.world, 5, 1, { name: 'Bofur' });
    const victim = addDwarf(colony.world, 6, 1, { name: 'Urist' });
    colony.world.addComponent(drunkard, 'intoxication', { value: 100 });

    colony.run(8);

    assert.ok(colony.world.getComponent(drunkard, 'drunk'), 'l\'ivrogne est saoul');
    assert.ok(colony.world.getComponent(victim, 'health').value < 30, 'la victime a pris des coups');
    assert.ok(
        colony.world.getComponent(drunkard, 'health').value < 30,
        'la victime a rendu les coups (riposte)'
    );
});

test('rixe : les coups sont donnés à mains nues (arme ignorée) et provoquent la riposte', () => {
    const world = new World();
    const combat = new CombatSystem(new JobBoard(), data.items.corpse);
    const attacker = world.createEntity();
    world.addComponent(attacker, 'worker', {});
    world.addComponent(attacker, 'position', { x: 0, y: 0 });
    world.addComponent(attacker, 'health', { value: 30, max: 30 });
    world.addComponent(attacker, 'combat', { damage: 4, cooldown: 5 });
    world.addComponent(attacker, 'activity', { type: 'brawl' });
    const sword = world.createEntity();
    world.addComponent(sword, 'weapon', { damage: 6 });
    world.addComponent(attacker, 'equipment', { weapon: sword });

    const target = world.createEntity();
    world.addComponent(target, 'worker', {});
    world.addComponent(target, 'position', { x: 1, y: 0 });
    world.addComponent(target, 'health', { value: 30, max: 30 });
    world.addComponent(target, 'combat', { damage: 4, cooldown: 5 });

    combat.update(world, new EventBus());

    // dégâts de base (4) seulement — l'épée (+6) ne compte pas au poing
    assert.equal(world.getComponent(target, 'health').value, 26);
    const provoked = world.getComponent(target, 'provoked');
    assert.ok(provoked);
    assert.equal(provoked.by, attacker);
});

test('rixe : la victime ne rend les coups qu à son agresseur, les voisins sont épargnés', () => {
    const colony = setupColony(openTerrain(12, 3));
    const drunkard = addDwarf(colony.world, 5, 1, { name: 'Bofur', temper: 1 });
    const victim = addDwarf(colony.world, 6, 1, { name: 'Urist' });
    const bystander = addDwarf(colony.world, 7, 1, { name: 'Dagna' });
    colony.world.getComponent(bystander, 'position').y = 1;
    colony.world.addComponent(drunkard, 'intoxication', { value: 100 });
    colony.world.addComponent(victim, 'provoked', { by: drunkard, ttl: 30 });
    colony.run(12);
    assert.equal(colony.world.getComponent(bystander, 'health').value, 30, 'le voisin n a pas pris de coup perdu');
});

test('rixe : une bagarre d ivrognes ne tue ni ne blesse gravement personne', () => {
    const colony = setupColony(openTerrain(10, 4));
    const brawlers = [];
    for (let i = 0; i < 5; i++) {
        brawlers.push(addDwarf(colony.world, 3 + (i % 3), 1 + Math.floor(i / 3), { temper: 1 }));
    }
    for (const id of brawlers.slice(0, 3)) {
        colony.world.addComponent(id, 'intoxication', { value: 100 });
    }
    const deaths = colony.collect(EVENTS.DWARF_DIED);
    const wounds = colony.collect(EVENTS.DWARF_WOUNDED);
    const knockouts = colony.collect(EVENTS.DWARF_KNOCKED_OUT);
    colony.run(400);
    assert.equal(deaths.length, 0);
    assert.equal(wounds.length, 0);
    assert.ok(knockouts.length > 0, 'des nains ont été sonnés');
    assert.ok(brawlers.every((id) => colony.world.getComponent(id, 'health').value >= 9));
});
