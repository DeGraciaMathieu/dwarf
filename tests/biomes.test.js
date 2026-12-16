import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRandom } from '../src/core/random.js';
import { generateTerrain, largestWalkableRegion } from '../src/core/terrain.js';
import { chooseEmbarkSite } from '../src/systems/embarkSetup.js';
import { spawnFromDefinition } from '../src/core/spawn.js';
import { serializeGame, restoreGame } from '../src/save.js';
import { RandomEventSystem } from '../src/systems/randomEventSystem.js';
import { EVENTS, data, openTerrain, makeTerrain, setupColony, addDwarf, addBrewery, eventDefinitions } from './helpers.js';

const biomes = JSON.parse(readFileSync(new URL('../src/data/biomes.json', import.meta.url)));
const SEEDS = ['urist', 'bofur', 'dolgrin', 'kili', 'thror', 'balin'];

const generate = (biome, seed) =>
    generateTerrain(80, 50, data.tiles, createRandom(seed), biomes[biome].generation);

function census(terrain) {
    const counts = {};
    for (const row of terrain.tiles) {
        for (const kind of row) {
            counts[kind] = (counts[kind] ?? 0) + 1;
        }
    }
    return counts;
}

// moyenne d'un type de tuile sur plusieurs cartes d'un biome
const average = (biome, kind) =>
    SEEDS.reduce((total, seed) => total + (census(generate(biome, seed))[kind] ?? 0), 0) / SEEDS.length;

for (const biome of Object.keys(biomes)) {
    test(`biome ${biome} : chaque carte est jouable (surface connexe, eau, roche, site de débarquement)`, () => {
        for (const seed of SEEDS) {
            const terrain = generate(biome, seed);
            const region = largestWalkableRegion(terrain);
            const floors = census(terrain).floor;
            assert.ok(region.length / floors >= 0.7, `${seed} : surface d un seul tenant`);
            const site = chooseEmbarkSite(terrain, region, createRandom(seed));
            assert.ok(site.tiles.length >= 25, `${seed} : de la place pour débarquer`);
            const near = (kinds) => region.some(({ x, y }) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) =>
                kinds.includes(terrain.get(x + dx, y + dy)))));
            assert.ok(near(['water']), `${seed} : de l eau à boire`);
            assert.ok(near(['wall', 'ore', 'gem']), `${seed} : de la roche à creuser`);
        }
    });
}

test('biomes : des paysages reconnaissables', () => {
    assert.ok(average('forest', 'tree') > 2 * average('temperate', 'tree'), 'la forêt est boisée');
    assert.ok(average('arid', 'tree') < average('temperate', 'tree') / 2, 'le plateau est presque nu');
    assert.ok(average('frozen', 'water') > 1.5 * average('temperate', 'water'), 'la toundra regorge d eau');
    assert.equal(average('temperate', 'gem'), 0, 'pas de gemmes en vallée tempérée');
    assert.ok(average('arid', 'gem') > 0, 'des gemmes dans la roche du plateau');
});

test('gemme : creusée, elle lâche une pierre précieuse que la caravane paie cher', () => {
    const colony = setupColony(makeTerrain(['......#']));
    addDwarf(colony.world, 0, 0);
    colony.terrain.set(6, 0, 'gem');
    colony.jobBoard.post({ type: 'dig', target: { x: 6, y: 0 } });
    colony.run(40);
    assert.equal(colony.terrain.get(6, 0), 'floor');
    const [gem] = colony.world.query('tradeGood', 'position');
    assert.ok(gem !== undefined, 'une gemme au sol');
    assert.equal(colony.world.getComponent(gem, 'tradeGood').value, data.items.gem.components.tradeGood.value);
});

function wheatField() {
    const colony = setupColony(openTerrain(8, 3));
    addDwarf(colony.world, 1, 1);
    colony.farms.add(5, 1, 'wheat');
    return colony;
}

test('blé : un champ de blé se sème, mûrit et se récolte en blé', () => {
    const colony = wheatField();
    const harvested = colony.collect(EVENTS.CROP_HARVESTED);
    colony.run(10);
    const [crop] = colony.world.query('crop');
    assert.equal(colony.world.getComponent(crop, 'crop').plant, 'wheat');
    colony.run(data.plants.wheat.growthTicks + 40);
    assert.ok(harvested.length >= 1);
    assert.ok(colony.world.query('brewable', 'cookable').some((id) =>
        colony.world.getComponent(id, 'renderable').glyph === data.items.wheat.glyph), 'du blé récolté');
});

test('blé : il se brasse en bière', () => {
    const colony = setupColony(openTerrain(10, 3));
    addDwarf(colony.world, 1, 1);
    addBrewery(colony.world, 8, 1);
    spawnFromDefinition(colony.world, data.items.wheat, { x: 4, y: 1 });
    colony.jobBoard.post({ type: 'craft', recipe: 'beer', target: { x: 8, y: 1 } });
    colony.run(60);
    assert.equal(colony.world.query('drink').length, 1);
});

test('blé : une culture en cours survit à la sauvegarde et donne toujours du blé', () => {
    const colony = wheatField();
    colony.run(10);
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));
    const reloaded = setupColony(openTerrain(8, 3));
    restoreGame(reloaded, snapshot);
    reloaded.run(data.plants.wheat.growthTicks + 40);
    assert.ok(reloaded.world.query('brewable', 'cookable').some((id) =>
        reloaded.world.getComponent(id, 'renderable').glyph === data.items.wheat.glyph));
});

test('événement « récolte abondante » : chaque culture mûrit avec sa propre apparence', () => {
    const colony = setupColony(openTerrain(8, 3));
    addDwarf(colony.world, 1, 1);
    colony.farms.add(4, 1, 'wheat');
    colony.farms.add(6, 1);
    colony.run(20);
    const events = new RandomEventSystem(colony.terrain, data.events, eventDefinitions(), () => 0);
    events.harvestBoon(colony.world, colony.bus);
    const glyphs = colony.world.query('crop').map((id) => colony.world.getComponent(id, 'renderable').glyph).sort();
    assert.deepEqual(glyphs, [data.plants.mushroom.mature.glyph, data.plants.wheat.mature.glyph].sort());
});
