import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnFromDefinition } from '../src/core/spawn.js';
import { restoreGame, serializeGame } from '../src/save.js';
import {
    EVENTS,
    data,
    openTerrain,
    setupColony,
    addDwarf,
    addOre,
    addBrewery,
    addMushroom,
} from './helpers.js';

const artisan = (crafting) => ({ mining: 0, woodcutting: 0, crafting, building: 0, farming: 0, fishing: 0 });
const baseDamage = data.items.sword.components.weapon.damage;

// une forge, du minerai et un forgeron ; `random` pilote le tirage du chef-d'œuvre
function forgeSword({ crafting, random }) {
    const colony = setupColony(openTerrain(20, 3), { random });
    const smith = addDwarf(colony.world, 0, 0, { name: 'Dolgrin', skills: artisan(crafting) });
    spawnFromDefinition(colony.world, data.items.forge, { x: 8, y: 1 });
    addOre(colony.world, 3, 0);
    colony.jobBoard.post({ type: 'craft', recipe: 'sword', ghost: '/', target: { x: 15, y: 1 } });
    return { colony, smith };
}

test('chef-d œuvre : un maître forgeron qui se surpasse forge une épée de maître', () => {
    const { colony, smith } = forgeSword({ crafting: 5, random: () => 0 });
    const masterworks = colony.collect(EVENTS.MASTERWORK_CRAFTED);
    const moraleBefore = colony.world.getComponent(smith, 'morale').value;
    colony.run(120);

    assert.equal(masterworks.length, 1);
    assert.equal(masterworks[0].entityId, smith);
    const [sword] = colony.world.query('weapon', 'masterwork');
    assert.ok(sword !== undefined, 'la pièce est marquée chef-d œuvre');
    assert.ok(colony.world.getComponent(sword, 'weapon').damage > baseDamage, 'dégâts majorés');
    assert.equal(colony.world.getComponent(sword, 'masterwork').maker, 'Dolgrin');
    const thoughts = colony.world.getComponent(smith, 'thoughts').list.map((thought) => thought.type);
    assert.ok(thoughts.includes('masterwork'), 'l artisan en tire de la fierté');
    assert.ok(colony.world.getComponent(smith, 'morale').value >= moraleBefore);
});

test('chef-d œuvre : un artisan peu qualifié n en produit jamais, même avec un tirage parfait', () => {
    const { colony } = forgeSword({ crafting: 2, random: () => 0 });
    const masterworks = colony.collect(EVENTS.MASTERWORK_CRAFTED);
    colony.run(260);
    assert.equal(colony.world.query('weapon').length, 1, 'l épée est bien forgée');
    assert.equal(masterworks.length, 0);
    assert.equal(colony.world.query('masterwork').length, 0);
    const [sword] = colony.world.query('weapon');
    assert.equal(colony.world.getComponent(sword, 'weapon').damage, baseDamage);
});

test('chef-d œuvre : un tirage raté donne une pièce ordinaire', () => {
    const { colony } = forgeSword({ crafting: 5, random: () => 0.99 });
    colony.run(120);
    assert.equal(colony.world.query('weapon').length, 1);
    assert.equal(colony.world.query('masterwork').length, 0);
});

test('chef-d œuvre : la bière ne devient jamais un chef-d œuvre', () => {
    const colony = setupColony(openTerrain(10, 5), { random: () => 0 });
    addDwarf(colony.world, 1, 2, { skills: artisan(5) });
    addBrewery(colony.world, 7, 2);
    addMushroom(colony.world, 3, 2);
    colony.jobBoard.post({ type: 'craft', recipe: 'beer', target: { x: 7, y: 2 } });
    const brewed = colony.collect(EVENTS.ITEM_CRAFTED);
    const masterworks = colony.collect(EVENTS.MASTERWORK_CRAFTED);
    colony.run(60);
    assert.equal(brewed.length, 1);
    assert.equal(masterworks.length, 0);
});

test('chef-d œuvre : la chronique le consigne avec son auteur, et il survit à la sauvegarde', () => {
    const { colony } = forgeSword({ crafting: 5, random: () => 0 });
    colony.run(120);
    const chronicleId = colony.world.query('chronicle')[0];
    const chronicle = colony.world.getComponent(chronicleId, 'chronicle');
    assert.equal(chronicle.masterworks, 1);
    assert.deepEqual(chronicle.masterworksLog, [{ label: 'une épée', maker: 'Dolgrin' }]);

    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));
    colony.world.components.clear();
    restoreGame(colony, snapshot);
    const [sword] = colony.world.query('weapon', 'masterwork');
    assert.ok(colony.world.getComponent(sword, 'weapon').damage > baseDamage);
});

test('chef-d œuvre : une sauvegarde v2 voit ses anciens « chefs-d œuvre » requalifiés en pièces fabriquées', () => {
    const colony = setupColony(openTerrain(10, 3));
    addDwarf(colony.world, 1, 1);
    colony.run(2);
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));
    snapshot.version = 2;
    const [id] = Object.keys(snapshot.components.chronicle);
    Object.assign(snapshot.components.chronicle[id], { masterworks: 7, masterworksLog: [{ label: 'une bière' }] });

    restoreGame(colony, snapshot);
    const chronicle = colony.world.getComponent(Number(id), 'chronicle');
    assert.equal(chronicle.crafted, 7);
    assert.equal(chronicle.masterworks, 0);
    assert.deepEqual(chronicle.masterworksLog, []);
});
