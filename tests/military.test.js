import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnFromDefinition } from '../src/core/spawn.js';
import { serializeGame, restoreGame } from '../src/save.js';
import { defaultMilitary } from '../src/systems/militarySystem.js';
import { EVENTS, data, openTerrain, makeTerrain, setupColony, addDwarf, addGoblin } from './helpers.js';

const skills = (combat = 0) => ({ mining: 0, woodcutting: 0, crafting: 0, building: 0, farming: 0, fishing: 0, combat });

function militaryColony(terrain = openTerrain(24, 8)) {
    const military = defaultMilitary();
    const colony = setupColony(terrain, { military });
    return { colony, military };
}

const activityOf = (colony, id) => colony.world.getComponent(id, 'activity')?.type;

test('milice : face à un gobelin, le civil peureux fuit, le soldat tient et se bat', () => {
    const { colony, military } = militaryColony();
    const civilian = addDwarf(colony.world, 6, 2, { courage: 1.5, bravery: 0 });
    const soldier = addDwarf(colony.world, 6, 5, { courage: 1.5, bravery: 0 });
    military.soldiers.push(soldier);
    addGoblin(colony.world, 10, 3);
    const fled = colony.collect(EVENTS.DWARF_FLED);
    colony.run(2);
    assert.equal(activityOf(colony, civilian), 'flee');
    assert.equal(activityOf(colony, soldier), 'fight');
    assert.ok(fled.every((event) => event.entityId !== soldier), 'un soldat ne fuit jamais');
});

test('milice : un soldat engage l ennemi de plus loin qu un civil courageux', () => {
    const { colony, military } = militaryColony(openTerrain(30, 3));
    const brave = addDwarf(colony.world, 2, 0);
    const soldier = addDwarf(colony.world, 2, 2);
    military.soldiers.push(soldier);
    const goblin = addGoblin(colony.world, 13, 1);
    colony.world.getComponent(goblin, 'hostile').visionRange = 0; // reste sur place
    colony.run(1);
    assert.notEqual(activityOf(colony, brave), 'fight', 'à 11 cases, le civil ne s en mêle pas');
    assert.equal(activityOf(colony, soldier), 'fight', 'le soldat part au contact');
});

test('milice : enrôlement et renvoi sont annoncés, et le registre survit à la sauvegarde', () => {
    const { colony, military } = militaryColony();
    const dwarf = addDwarf(colony.world, 3, 3, { name: 'Thror' });
    const enlisted = colony.collect(EVENTS.SOLDIER_ENLISTED);
    const discharged = colony.collect(EVENTS.SOLDIER_DISCHARGED);
    military.soldiers.push(dwarf);
    military.onDuty = true;
    colony.run(1);
    assert.deepEqual(enlisted, [{ entityId: dwarf }]);

    const settings = { priorities: { food: 0, construction: 0, resource: 0 }, objectives: [], military };
    const snapshot = JSON.parse(JSON.stringify(serializeGame({ ...colony, settings })));
    military.soldiers = [];
    military.onDuty = false;
    restoreGame({ ...colony, settings }, snapshot);
    assert.deepEqual(settings.military, { soldiers: [dwarf], onDuty: true });

    settings.military.soldiers = [];
    colony.run(1);
    assert.deepEqual(discharged, [{ entityId: dwarf }]);
    assert.equal(colony.world.getComponent(dwarf, 'soldier'), undefined);
});

test('caserne : au poste, les soldats rejoignent chacun leur case et s entraînent', () => {
    const { colony, military } = militaryColony();
    const a = addDwarf(colony.world, 1, 1, { skills: skills() });
    const b = addDwarf(colony.world, 1, 6, { skills: skills() });
    const civilian = addDwarf(colony.world, 2, 3, { skills: skills() });
    military.soldiers.push(a, b);
    military.onDuty = true;
    colony.barracks.add(18, 3);
    colony.barracks.add(19, 3);
    colony.run(400);
    const positions = [a, b].map((id) => colony.world.getComponent(id, 'position'));
    assert.ok(positions.every(({ x, y }) => colony.barracks.has(x, y)), 'les soldats sont à la caserne');
    assert.notDeepEqual(positions[0], positions[1], 'chacun sa case');
    assert.ok(colony.world.getComponent(a, 'skills').combat >= 1, 'l entraînement fait progresser');
    assert.equal(colony.world.getComponent(civilian, 'skills').combat, 0, 'le civil ne s entraîne pas');
});

test('caserne : sans caserne ou hors service, les soldats vaquent à leurs occupations', () => {
    const { colony, military } = militaryColony();
    const soldier = addDwarf(colony.world, 3, 3);
    military.soldiers.push(soldier);
    military.onDuty = true;
    colony.run(3);
    assert.notEqual(activityOf(colony, soldier), 'garrison', 'pas de caserne : pas de rassemblement');
    colony.barracks.add(10, 3);
    colony.run(2);
    assert.equal(activityOf(colony, soldier), 'garrison');
    military.onDuty = false;
    colony.run(2);
    assert.notEqual(activityOf(colony, soldier), 'garrison');
});

test('entraînement : un soldat aguerri abat un gobelin plus vite qu une recrue', () => {
    const ticksToKill = (combat) => {
        const { colony, military } = militaryColony(openTerrain(8, 3));
        const soldier = addDwarf(colony.world, 1, 1, { skills: skills(combat) });
        military.soldiers.push(soldier);
        const goblin = addGoblin(colony.world, 3, 1, { health: 40 });
        colony.world.getComponent(goblin, 'combat').damage = 0;
        const slain = colony.collect(EVENTS.GOBLIN_SLAIN);
        let ticks = 0;
        while (slain.length === 0 && ticks < 500) {
            colony.run(1);
            ticks++;
        }
        return ticks;
    };
    assert.ok(ticksToKill(4) < ticksToKill(0));
});

test('milice : un soldat mort quitte le registre', () => {
    const { colony, military } = militaryColony();
    const soldier = addDwarf(colony.world, 3, 3);
    military.soldiers.push(soldier);
    colony.run(1);
    colony.world.destroyEntity(soldier);
    colony.run(1);
    assert.deepEqual(military.soldiers, []);
});

// couloir : le gobelin (vision 8) charge le nain à travers la case piégée
function trapCorridor({ goblinHealth }) {
    const colony = setupColony(makeTerrain(['............']));
    const dwarf = addDwarf(colony.world, 1, 0);
    const goblin = addGoblin(colony.world, 8, 0, { health: goblinHealth });
    colony.terrain.set(5, 0, 'trap');
    return { colony, dwarf, goblin };
}

test('piège : un gobelin qui marche dessus est frappé, le piège se désarme', () => {
    const { colony, goblin } = trapCorridor({ goblinHealth: 30 });
    const sprung = colony.collect(EVENTS.TRAP_SPRUNG);
    colony.run(6);
    assert.deepEqual(sprung, [{ x: 5, y: 0, killed: false }]);
    assert.ok(colony.world.getComponent(goblin, 'health').value <= 30 - 12);
    assert.equal(colony.terrain.get(5, 0), 'floor', 'à usage unique');
});

test('piège : il peut tuer', () => {
    const { colony } = trapCorridor({ goblinHealth: 10 });
    const sprung = colony.collect(EVENTS.TRAP_SPRUNG);
    const slain = colony.collect(EVENTS.GOBLIN_SLAIN);
    colony.run(6);
    assert.deepEqual(sprung, [{ x: 5, y: 0, killed: true }]);
    assert.equal(slain.length, 1, 'le gobelin périt sur les pointes');
});

test('piège : un nain passe dessus sans le déclencher', () => {
    const colony = setupColony(makeTerrain(['............']));
    const dwarf = addDwarf(colony.world, 0, 0);
    colony.terrain.set(1, 0, 'trap');
    colony.terrain.set(11, 0, 'wall');
    colony.jobBoard.post({ type: 'dig', target: { x: 11, y: 0 } });
    const sprung = colony.collect(EVENTS.TRAP_SPRUNG);
    colony.run(40);
    assert.equal(colony.terrain.get(11, 0), 'floor', 'le nain a traversé pour creuser');
    assert.equal(colony.terrain.get(1, 0), 'trap');
    assert.equal(sprung.length, 0);
    assert.equal(colony.world.getComponent(dwarf, 'health').value, 30);
});

test('piège : fabriqué à la menuiserie, il s installe comme une porte', () => {
    const colony = setupColony(openTerrain(14, 3));
    addDwarf(colony.world, 1, 1);
    spawnFromDefinition(colony.world, data.items.workshop, { x: 5, y: 1 });
    spawnFromDefinition(colony.world, data.items.log, { x: 3, y: 1 });
    colony.jobBoard.post({ type: 'craft', recipe: 'trap', ghost: '^', target: { x: 11, y: 1 } });
    colony.run(150);
    assert.equal(colony.terrain.get(11, 1), 'trap');
});
