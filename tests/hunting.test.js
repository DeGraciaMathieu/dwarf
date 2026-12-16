import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnFromDefinition } from '../src/core/spawn.js';
import { serializeGame, restoreGame } from '../src/save.js';
import {
    EVENTS,
    data,
    openTerrain,
    makeTerrain,
    setupColony,
    addDwarf,
    addGoblin,
    addKitchen,
    seasonTicks,
} from './helpers.js';

const addDeer = (world, x, y) => spawnFromDefinition(world, data.creatures.deer, { x, y });

// zone de chasse couvrant toute la carte
function paintHuntingGrounds(colony) {
    for (let y = 0; y < colony.terrain.height; y++) {
        for (let x = 0; x < colony.terrain.width; x++) {
            colony.huntingGrounds.add(x, y);
        }
    }
}

test('chasse : sans zone de chasse, le gibier vit en paix et n attaque personne', () => {
    const colony = setupColony(openTerrain(12, 6));
    const dwarf = addDwarf(colony.world, 2, 2);
    const deer = addDeer(colony.world, 6, 3);
    const injuries = colony.collect(EVENTS.DWARF_INJURED);
    colony.run(200);
    assert.equal(colony.world.getComponent(deer, 'health').value, 8, 'le cerf est intact');
    assert.equal(injuries.length, 0, 'le cerf ne blesse personne');
    assert.equal(colony.jobBoard.jobs.filter((job) => job.type === 'hunt').length, 0);
    assert.ok(colony.world.getComponent(dwarf, 'health'));
});

test('chasse : les gobelins ignorent le gibier et visent toujours les nains', () => {
    const colony = setupColony(openTerrain(10, 3));
    addDwarf(colony.world, 1, 1);
    const deer = addDeer(colony.world, 6, 1);
    colony.world.removeComponent(deer, 'wander');
    addGoblin(colony.world, 7, 1);
    const hits = colony.collect(EVENTS.DWARF_INJURED);
    const wounded = colony.collect(EVENTS.DWARF_WOUNDED);
    colony.run(120);
    assert.ok(hits.length + wounded.length > 0, 'le gobelin s en prend au nain');
    assert.equal(colony.world.getComponent(deer, 'health').value, 8, 'le gibier n est pas une cible');
});

test('chasse : dans la zone de chasse, un nain traque le cerf, l abat et laisse une carcasse', () => {
    const colony = setupColony(openTerrain(14, 8));
    const hunter = addDwarf(colony.world, 1, 1, { name: 'Kili' });
    addDeer(colony.world, 10, 5);
    paintHuntingGrounds(colony);
    const kills = colony.collect(EVENTS.ANIMAL_KILLED);
    colony.run(300);
    assert.equal(kills.length, 1);
    assert.deepEqual(kills[0], { killerId: hunter, label: 'un cerf' });
    assert.equal(colony.world.query('game').length, 0);
    assert.equal(colony.world.query('carcass').length, 1, 'une carcasse reste à ramasser');
    assert.equal(colony.jobBoard.jobs.filter((job) => job.type === 'hunt').length, 0, 'plus de job de chasse');
});

test('chasse : un nain armé abat plus vite son gibier', () => {
    const ticksToKill = (armed) => {
        const colony = setupColony(openTerrain(6, 3));
        const hunter = addDwarf(colony.world, 1, 1);
        if (armed) {
            const sword = spawnFromDefinition(colony.world, data.items.sword, { x: 0, y: 0 });
            colony.world.removeComponent(sword, 'position');
            colony.world.getComponent(hunter, 'equipment').weapon = sword;
        }
        const deer = addDeer(colony.world, 2, 1);
        colony.world.removeComponent(deer, 'wander');
        paintHuntingGrounds(colony);
        const kills = colony.collect(EVENTS.ANIMAL_KILLED);
        let ticks = 0;
        while (kills.length === 0 && ticks < 300) {
            colony.run(1);
            ticks++;
        }
        return ticks;
    };
    assert.ok(ticksToKill(true) < ticksToKill(false));
});

test('chasse : une bête qui quitte la zone avant d être prise en chasse n est plus traquée', () => {
    const colony = setupColony(openTerrain(12, 4));
    const deer = addDeer(colony.world, 2, 1);
    colony.world.removeComponent(deer, 'wander');
    colony.huntingGrounds.add(2, 1);
    colony.run(1);
    assert.equal(colony.jobBoard.jobs.filter((job) => job.type === 'hunt').length, 1);
    Object.assign(colony.world.getComponent(deer, 'position'), { x: 9, y: 2 });
    colony.run(1);
    assert.equal(colony.jobBoard.jobs.filter((job) => job.type === 'hunt').length, 0);
});

test('chasse : une proie inaccessible ne bloque pas le chasseur, qui la retente quand elle bouge', () => {
    // le cerf est sur un îlot coupé par la rivière ; le nain n y a pas accès
    const colony = setupColony(makeTerrain([
        '.....~...',
        '.....~...',
        '.....~...',
    ]));
    addDwarf(colony.world, 1, 1);
    addDeer(colony.world, 7, 1);
    paintHuntingGrounds(colony);
    const kills = colony.collect(EVENTS.ANIMAL_KILLED);
    colony.run(150);
    assert.equal(kills.length, 0);
    const job = colony.jobBoard.jobs.find((entry) => entry.type === 'hunt');
    assert.ok(job, 'le job subsiste, en attente');
    // un pont est jeté : la proie redevient accessible et finit abattue
    for (let y = 0; y < 3; y++) {
        colony.terrain.set(5, y, 'bridge');
    }
    colony.run(300);
    assert.equal(kills.length, 1);
});

test('découpe : à la cuisine, une carcasse donne trois viandes et un cuir', () => {
    const colony = setupColony(openTerrain(12, 4));
    addDwarf(colony.world, 1, 1);
    addKitchen(colony.world, 9, 2);
    spawnFromDefinition(colony.world, data.creatures.deer.components.game.carcass, { x: 4, y: 1 });
    const crafted = colony.collect(EVENTS.ITEM_CRAFTED);
    colony.run(120);
    assert.deepEqual(crafted.map(({ label }) => label), ['une carcasse découpée']);
    assert.equal(colony.world.query('carcass').length, 0);
    assert.equal(colony.world.query('food', 'cookable').length, 3, 'trois pièces de viande');
    assert.equal(colony.world.query('leather').length, 1);
});

test('découpe : sans cuisine, la carcasse attend', () => {
    const colony = setupColony(openTerrain(12, 4));
    addDwarf(colony.world, 1, 1);
    spawnFromDefinition(colony.world, data.creatures.deer.components.game.carcass, { x: 4, y: 1 });
    colony.run(120);
    assert.equal(colony.world.query('carcass').length, 1);
    assert.equal(colony.jobBoard.jobs.filter((job) => job.recipe === 'butcher').length, 0);
});

test('viande : un nain affamé la mange, et la cuisine en fait un plat', () => {
    const hungry = setupColony(openTerrain(8, 3));
    addDwarf(hungry.world, 1, 1, { hunger: 90 });
    spawnFromDefinition(hungry.world, data.items.meat, { x: 5, y: 1 });
    const ate = hungry.collect(EVENTS.DWARF_ATE);
    hungry.run(40);
    assert.equal(ate.length, 1);

    const cook = setupColony(openTerrain(10, 3));
    addDwarf(cook.world, 1, 1);
    addKitchen(cook.world, 8, 1);
    spawnFromDefinition(cook.world, data.items.meat, { x: 4, y: 1 });
    cook.jobBoard.post({ type: 'craft', recipe: 'meal', target: { x: 8, y: 1 } });
    cook.run(80);
    assert.equal(cook.world.query('cooked').length, 1, 'un plat cuisiné à partir de viande');
});

test('cuir : la menuiserie en tire une armure de cuir que les nains enfilent', () => {
    const colony = setupColony(openTerrain(12, 3));
    const dwarf = addDwarf(colony.world, 1, 1);
    spawnFromDefinition(colony.world, data.items.workshop, { x: 9, y: 1 });
    spawnFromDefinition(colony.world, data.items.leather, { x: 4, y: 1 });
    colony.jobBoard.post({ type: 'craft', recipe: 'leatherArmor', target: { x: 9, y: 1 } });
    colony.run(200);
    const armorId = colony.world.getComponent(dwarf, 'equipment').armor;
    assert.ok(armorId !== undefined && armorId !== null, 'le nain porte une armure');
    assert.equal(colony.world.getComponent(armorId, 'armor').defense, data.items.leatherArmor.components.armor.defense);
});

test('faune : une harde s installe, se renouvelle hors de l hiver, et son calendrier est sauvegardé', () => {
    const colony = setupColony(openTerrain(50, 20), { wildlife: true, random: () => 0.3 });
    addDwarf(colony.world, 25, 10);
    colony.run(1);
    assert.equal(colony.world.query('game').length, 2, 'harde initiale à la mesure de la carte');

    for (const id of colony.world.query('game')) {
        colony.world.destroyEntity(id);
    }
    const arrivals = colony.collect(EVENTS.WILDLIFE_ARRIVED);
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));
    const reloaded = setupColony(openTerrain(50, 20), { wildlife: true, random: () => 0.3 });
    restoreGame(reloaded, snapshot);
    const reloadedArrivals = reloaded.collect(EVENTS.WILDLIFE_ARRIVED);
    reloaded.run(300);
    assert.equal(reloadedArrivals.length, 1, 'un arrivant au rendez-vous suivant, pas une nouvelle harde');
    assert.equal(arrivals.length, 0);

    seasonTicks(reloaded.world, 1800); // hiver
    for (const id of reloaded.world.query('game')) {
        reloaded.world.destroyEntity(id);
    }
    reloaded.run(500); // l'hiver dure 600 ticks
    assert.equal(reloaded.world.query('game').length, 0, 'pas de gibier qui arrive en hiver');
});

test('priorités : la chasse compte comme un travail de nourriture', async () => {
    const { jobBias } = await import('../src/systems/workPriorities.js');
    assert.ok(jobBias({ food: 2, construction: 0, resource: 0 }, { type: 'hunt' }) > 0);
});
