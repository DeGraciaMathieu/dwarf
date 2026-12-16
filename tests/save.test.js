import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeGame, restoreGame, SAVE_VERSION } from '../src/save.js';
import { defaultPriorities } from '../src/systems/workPriorities.js';
import { defaultObjectives } from '../src/systems/stewardSystem.js';
import {
    EVENTS,
    openTerrain,
    setupColony,
    addDwarf,
    addGoblin,
    addLog,
    addBread,
    addBed,
    entitiesAt,
} from './helpers.js';

const roundTrip = (game) => JSON.parse(JSON.stringify(serializeGame(game)));

test('sauvegarde : aller-retour complet de l état durable', () => {
    const colony = setupColony(openTerrain(20, 5));
    const dwarf = addDwarf(colony.world, 3, 2, { name: 'Urist', hunger: 42, morale: 55 });
    addBread(colony.world, 8, 1);
    colony.stockpiles.add(15, 4);
    colony.farms.add(10, 2);
    colony.terrain.set(5, 0, 'wall');
    colony.jobBoard.post({ type: 'dig', target: { x: 5, y: 0 } });
    colony.jobBoard.post({ type: 'build', ghost: '#', target: { x: 7, y: 3 } });

    const snapshot = roundTrip(colony);

    colony.world.destroyEntity(dwarf);
    colony.terrain.set(5, 0, 'floor');
    colony.jobBoard.jobs = [];
    colony.stockpiles.tiles.clear();

    restoreGame(colony, snapshot);
    assert.equal(colony.world.getComponent(dwarf, 'identity').name, 'Urist');
    assert.equal(colony.world.getComponent(dwarf, 'hunger').value, 42);
    assert.equal(colony.world.getComponent(dwarf, 'morale').value, 55);
    assert.equal(colony.terrain.get(5, 0), 'wall');
    assert.equal(colony.stockpiles.has(15, 4), true);
    assert.equal(colony.farms.has(10, 2), true);
    assert.equal(colony.jobBoard.jobs.length, 2);
    assert.ok(colony.jobBoard.jobs.every((job) => job.claimedBy === null));
});

test('sauvegarde : l objet porté retrouve une position au sol', () => {
    const colony = setupColony(openTerrain(20, 3));
    addDwarf(colony.world, 0, 0);
    colony.stockpiles.add(18, 2);
    const log = addLog(colony.world, 10, 0);
    colony.run(15);
    assert.equal(colony.world.getComponent(log, 'position'), undefined, 'la bûche doit être portée');

    const snapshot = roundTrip(colony);
    restoreGame(colony, snapshot);
    assert.notEqual(colony.world.getComponent(log, 'position'), undefined);

    const stored = colony.collect(EVENTS.ITEM_STORED);
    colony.run(80);
    assert.equal(entitiesAt(colony.world, 'item', 18, 2).length, 1);
    assert.ok(stored.length >= 1, 'le transport doit reprendre après chargement');
});

test('sauvegarde : les composants volatils sont purgés puis reconstruits', () => {
    const colony = setupColony(openTerrain(20, 3));
    const dwarf = addDwarf(colony.world, 5, 1, { fatigue: 100 });
    colony.run(5);
    assert.notEqual(colony.world.getComponent(dwarf, 'sleeping'), undefined, 'il doit dormir');

    const snapshot = roundTrip(colony);
    restoreGame(colony, snapshot);
    for (const volatile of ['activity', 'currentJob', 'foodTarget', 'bedTarget']) {
        assert.equal(colony.world.getComponent(dwarf, volatile), undefined, volatile);
    }
    assert.notEqual(
        colony.world.getComponent(dwarf, 'sleeping'),
        undefined,
        'l hystérésis du sommeil survit à la sauvegarde'
    );
    const woke = colony.collect(EVENTS.DWARF_WOKE);
    colony.run(30);
    assert.equal(colony.world.getComponent(dwarf, 'fatigue').value, 0, 'il finit sa nuit');
    assert.equal(woke.length, 1);
});

test('sauvegarde : nextEntityId restauré, pas de collision d identifiants', () => {
    const colony = setupColony(openTerrain(10, 3));
    const dwarf = addDwarf(colony.world, 2, 1);
    const snapshot = roundTrip(colony);

    restoreGame(colony, snapshot);
    const fresh = colony.world.createEntity();
    assert.notEqual(fresh, dwarf);
    assert.equal(colony.world.getComponent(fresh, 'identity'), undefined);
});

test('sauvegarde : la colonie reprend sa vie après restauration', () => {
    const colony = setupColony(openTerrain(20, 5));
    addDwarf(colony.world, 2, 2, { hungerRate: 1 });
    addDwarf(colony.world, 4, 2, { hungerRate: 1 });
    addGoblin(colony.world, 18, 4);
    colony.farms.add(10, 2);
    colony.farms.add(11, 2);
    colony.stockpiles.add(15, 1);
    addBread(colony.world, 6, 1);
    addBread(colony.world, 7, 1);
    colony.run(100);

    const snapshot = roundTrip(colony);
    restoreGame(colony, snapshot);

    const meals = colony.collect(EVENTS.DWARF_ATE);
    colony.run(400);
    assert.equal(colony.world.query('worker').length, 2);
    assert.ok(meals.length > 0, 'la boucle de nourriture doit reprendre');
});

function colonyWithSettings(terrain = openTerrain(20, 5), options = {}) {
    const settings = { priorities: defaultPriorities(), objectives: defaultObjectives() };
    const colony = setupColony(terrain, { ...options, priorities: settings.priorities, objectives: settings.objectives });
    return { ...colony, settings };
}

test('sauvegarde : les priorités de travail et les objectifs de production survivent au chargement', () => {
    const colony = colonyWithSettings();
    colony.settings.priorities.food = 2;
    colony.settings.priorities.resource = -1;
    colony.settings.objectives.find((objective) => objective.recipe === 'beer').target = 5;
    const snapshot = roundTrip(colony);

    colony.settings.priorities.food = 0;
    colony.settings.priorities.resource = 0;
    colony.settings.objectives.forEach((objective) => { objective.target = 0; });
    restoreGame(colony, snapshot);

    assert.equal(colony.settings.priorities.food, 2);
    assert.equal(colony.settings.priorities.resource, -1);
    assert.equal(colony.settings.objectives.find((objective) => objective.recipe === 'beer').target, 5);
});

test('sauvegarde : l intendance reprend l objectif restauré (les systèmes gardent la même référence)', () => {
    const colony = colonyWithSettings();
    addDwarf(colony.world, 2, 2);
    const snapshot = roundTrip(colony);
    snapshot.settings.objectives.find((objective) => objective.recipe === 'beer').target = 3;
    restoreGame(colony, snapshot);
    colony.run(1);
    const beerJobs = colony.jobBoard.jobs.filter((job) => job.recipe === 'beer');
    const beer = colony.settings.objectives.find((objective) => objective.recipe === 'beer');
    assert.ok(beer.status, 'l objectif restauré est réconcilié par le steward');
    assert.ok(beerJobs.length > 0 || beer.status.blocker, 'brassage posté ou blocage expliqué');
});

test('sauvegarde : graine et durée de partie sont rendues au chargement', () => {
    const colony = colonyWithSettings();
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony, { seed: 'urist', tick: 1234 })));
    const meta = restoreGame(colony, snapshot);
    assert.deepEqual(meta, { seed: 'urist', tick: 1234 });
});

test('sauvegarde : le calendrier d immigration n est pas remis à zéro par un chargement', () => {
    const colony = setupColony(openTerrain(30, 10), { migrants: true });
    for (let i = 0; i < 3; i++) {
        addDwarf(colony.world, 5 + i, 5, { name: `Fondateur${i}` });
        addBed(colony.world, 20 + i, 5);
    }
    for (let i = 0; i < 10; i++) {
        addBread(colony.world, 10 + (i % 5), 4 + Math.floor(i / 5));
    }
    colony.run(850);
    const snapshot = roundTrip(colony);

    const reloaded = setupColony(openTerrain(30, 10), { migrants: true });
    restoreGame(reloaded, snapshot);
    const arrivals = reloaded.collect(EVENTS.MIGRANT_ARRIVED);
    reloaded.run(60);
    assert.ok(arrivals.length > 0, 'les migrants arrivent à l échéance prévue avant la sauvegarde');
});

test('sauvegarde : une sauvegarde v1 (sans réglages) se charge sans perdre les réglages courants', () => {
    const colony = colonyWithSettings();
    const dwarf = addDwarf(colony.world, 3, 2, { name: 'Urist' });
    const snapshot = roundTrip(colony);
    delete snapshot.settings;
    delete snapshot.meta;
    snapshot.version = 1;
    colony.settings.priorities.food = 1;

    const meta = restoreGame(colony, snapshot);
    assert.equal(colony.world.getComponent(dwarf, 'identity').name, 'Urist');
    assert.equal(colony.settings.priorities.food, 1);
    assert.deepEqual(meta, {});
});

test('sauvegarde : un format plus récent que le jeu est refusé sans corrompre la partie', () => {
    const colony = colonyWithSettings();
    const dwarf = addDwarf(colony.world, 3, 2, { name: 'Urist' });
    const snapshot = roundTrip(colony);
    snapshot.version = SAVE_VERSION + 1;
    assert.throws(() => restoreGame(colony, snapshot), /plus récent/);
    assert.equal(colony.world.getComponent(dwarf, 'identity').name, 'Urist');
});

test('sauvegarde : le réglage d immigration survit au chargement', () => {
    const settings = { priorities: defaultPriorities(), objectives: defaultObjectives(), immigration: { open: true, cap: 12 } };
    const colony = { ...setupColony(openTerrain(10, 3), { migrants: true, immigration: settings.immigration }), settings };
    settings.immigration.open = false;
    settings.immigration.cap = 6;
    const snapshot = roundTrip(colony);
    settings.immigration.open = true;
    settings.immigration.cap = 12;
    restoreGame(colony, snapshot);
    assert.deepEqual(settings.immigration, { open: false, cap: 6 });
});

test('sauvegarde : une partie sur une carte d une autre taille se recharge avec ses dimensions', () => {
    const small = setupColony(openTerrain(40, 25));
    addDwarf(small.world, 30, 20, { name: 'Ancien' });
    const snapshot = roundTrip(small);

    const big = setupColony(openTerrain(80, 50));
    restoreGame(big, snapshot);
    assert.equal(big.terrain.width, 40);
    assert.equal(big.terrain.height, 25);
    big.run(20);
    assert.equal(big.world.query('worker').length, 1, 'la simulation reprend sans erreur');
});
