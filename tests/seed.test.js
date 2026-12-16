import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../src/core/random.js';
import { generateTerrain, largestWalkableRegion } from '../src/core/terrain.js';
import { populateColony } from '../src/systems/embarkSetup.js';
import { serializeGame } from '../src/save.js';
import { defaultObjectives } from '../src/systems/stewardSystem.js';
import { data, setupColony, eventDefinitions, EVENTS } from './helpers.js';

const embarkConfig = () => ({
    profile: data.embark.profiles.find((profile) => profile.default) ?? data.embark.profiles[0],
    difficulty: data.embark.difficulties.find((difficulty) => difficulty.default) ?? data.embark.difficulties[0],
});

// une partie complète (carte, embarquement, vagues, migrants, événements) tirée d'une graine
function seededGame(seed, { sated = false } = {}) {
    const random = createRandom(seed);
    const terrain = generateTerrain(40, 25, data.tiles, random);
    const colony = setupColony(terrain, {
        goblinSpawner: true,
        migrants: true,
        wildlife: true,
        caravan: data.caravan,
        objectives: defaultObjectives(),
        governance: true,
        randomEvents: { table: data.events, definitions: eventDefinitions() },
        random,
    });
    const region = largestWalkableRegion(terrain);
    const randomTile = () => region[Math.floor(random() * region.length)];
    populateColony(colony.world, { dwarf: data.creatures.dwarf, items: data.items }, embarkConfig(), randomTile, random);
    if (sated) {
        // besoins figés : la colonie vit, travaille, socialise et se bat tout du long
        for (const id of colony.world.query('worker')) {
            for (const need of ['hunger', 'thirst', 'fatigue']) {
                colony.world.getComponent(id, need).rate = 0;
            }
        }
    }
    colony.random = random;
    return colony;
}

test('graine : même graine → même carte, graine différente → autre carte', () => {
    const a = generateTerrain(40, 25, data.tiles, createRandom('montagne'));
    const b = generateTerrain(40, 25, data.tiles, createRandom('montagne'));
    const c = generateTerrain(40, 25, data.tiles, createRandom('colline'));
    assert.deepEqual(a.tiles, b.tiles);
    assert.notDeepEqual(a.tiles, c.tiles);
});

test('graine : la génération à graine ne perturbe pas le hasard global', () => {
    const before = Math.random;
    generateTerrain(40, 25, data.tiles, createRandom(42));
    assert.equal(Math.random, before);
    // une génération sans graine reste possible après une génération à graine
    const free = generateTerrain(40, 25, data.tiles);
    assert.equal(free.tiles.length, 25);
});

test('graine : une partie entière se rejoue à l identique (embarquement, vagues, migrants, événements)', () => {
    const first = seededGame('urist');
    const second = seededGame('urist');
    const firstDeaths = first.collect(EVENTS.DWARF_DIED);
    const secondDeaths = second.collect(EVENTS.DWARF_DIED);
    first.run(3000);
    second.run(3000);
    assert.deepEqual(serializeGame(first), serializeGame(second));
    assert.deepEqual(firstDeaths, secondDeaths);
});

test('graine : deux graines donnent deux colonies distinctes', () => {
    const names = (colony) => colony.world
        .query('identity', 'position')
        .map((id) => JSON.stringify(colony.world.getComponent(id, 'position')))
        .join('|');
    assert.notEqual(names(seededGame('urist')), names(seededGame('bofur')));
});

test('graine : une partie sauvegardée puis rechargée poursuit exactement la même histoire', async () => {
    const { restoreGame } = await import('../src/save.js');
    const TOTAL = 1500;
    const reference = seededGame('dolgrin', { sated: true });
    reference.run(TOTAL);
    assert.ok(reference.world.query('worker').length > 0, 'la colonie de référence est vivante');
    const expected = serializeGame(reference);

    // même départ, sauvegarde en cours de route avec l'état du hasard, rechargement dans
    // une partie neuve (autre graine : seul l'état restauré doit compter)
    for (const saveAt of [137, 700, 1111]) {
        const first = seededGame('dolgrin', { sated: true });
        first.run(saveAt);
        const snapshot = JSON.parse(JSON.stringify(serializeGame(first, { rngState: first.random.getState() })));
        const second = seededGame('autre', { sated: true });
        const meta = restoreGame(second, snapshot);
        second.random.setState(meta.rngState);
        second.run(TOTAL - saveAt);
        assert.deepEqual(serializeGame(second), expected, `rechargée au tick ${saveAt}`);
    }
});
