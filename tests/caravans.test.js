import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnFromDefinition } from '../src/core/spawn.js';
import { serializeGame, restoreGame } from '../src/save.js';
import { EVENTS, data, openTerrain, setupColony, addDwarf, seasonTicks } from './helpers.js';

// calendrier resserré pour les scénarios ; offres et prix réels de caravan.json
const table = (overrides = {}) => ({ ...data.caravan, firstVisit: 10, interval: 200, stay: 60, retryDelay: 30, ...overrides });

function tradingColony({ depot = true, caravan = table() } = {}) {
    const colony = setupColony(openTerrain(24, 6), { caravan, random: () => 0.5 });
    const dwarf = addDwarf(colony.world, 3, 3);
    if (depot) {
        for (let x = 10; x <= 12; x++) {
            colony.stockpiles.add(x, 3, 'trade');
        }
    }
    return { colony, dwarf };
}

const addGood = (world, item, x, y) => spawnFromDefinition(world, data.items[item], { x, y });
// un nain déjà armé et cuirassé : toute arme/armure libre est un surplus
function equipFully(world, dwarf) {
    const equipment = world.getComponent(dwarf, 'equipment');
    for (const [slot, item] of [['weapon', 'axe'], ['armor', 'plate']]) {
        const id = addGood(world, item, 0, 0);
        world.removeComponent(id, 'position');
        equipment[slot] = id;
    }
}

test('caravane : le marchand rejoint le comptoir, achète la marchandise et laisse un assortiment de valeur égale', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    const sword = addGood(colony.world, 'sword', 11, 3);
    const arrivals = colony.collect(EVENTS.CARAVAN_ARRIVED);
    const trades = colony.collect(EVENTS.TRADE_COMPLETED);
    colony.run(60);
    assert.equal(arrivals.length, 1);
    assert.equal(trades.length, 1);
    assert.equal(colony.world.getComponent(sword, 'tradeGood'), undefined, 'l épée est partie');
    const { sold, value, bought } = trades[0];
    assert.deepEqual({ sold, value }, { sold: 1, value: data.items.sword.components.tradeGood.value });
    const spent = Object.entries(bought).reduce((total, [label, count]) =>
        total + count * data.caravan.offers.find((offer) => offer.label === label).price, 0);
    assert.ok(spent <= value && value - spent < Math.min(...data.caravan.offers.map((offer) => offer.price)), 'crédit dépensé au mieux');
    assert.ok(Object.keys(bought).length > 1, 'un assortiment plutôt qu un seul produit');
    assert.ok(colony.world.query('ore').length >= 1, 'du minerai pour la forge');
});

test('étal : le surplus d équipement est porté au comptoir, pas celui dont un nain a besoin', () => {
    const { colony, dwarf } = tradingColony({ caravan: table({ firstVisit: 10_000 }) });
    const sword = addGood(colony.world, 'sword', 20, 1);
    colony.run(80);
    // le nain est désarmé : l'épée n'est pas un surplus, il s'en équipe
    assert.equal(colony.world.getComponent(dwarf, 'equipment').weapon, sword);

    const spare = addGood(colony.world, 'spear', 20, 1);
    equipFully(colony.world, dwarf);
    colony.run(80);
    const position = colony.world.getComponent(spare, 'position');
    assert.ok(position && colony.stockpiles.list().some((tile) =>
        tile.kind === 'trade' && tile.x === position.x && tile.y === position.y), 'la lance attend au comptoir');
});

test('caravane : sans comptoir, elle passe au large et revient tenter sa chance', () => {
    const { colony, dwarf } = tradingColony({ depot: false });
    equipFully(colony.world, dwarf);
    const missed = colony.collect(EVENTS.CARAVAN_MISSED);
    const arrivals = colony.collect(EVENTS.CARAVAN_ARRIVED);
    colony.run(20);
    assert.deepEqual(missed, [{ reason: 'no-depot' }]);
    assert.equal(colony.world.query('merchant').length, 0);
    colony.stockpiles.add(10, 3, 'trade');
    colony.run(40);
    assert.equal(arrivals.length, 1, 'au retour suivant, le comptoir l accueille');
});

test('caravane : à la fin de sa visite le marchand repart, sans job orphelin, les invendus restent', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    const left = colony.collect(EVENTS.CARAVAN_LEFT);
    colony.run(120);
    assert.deepEqual(left, [{ reason: 'done', sold: 0, earned: 0 }]);
    assert.equal(colony.world.query('merchant').length, 0);
    const late = addGood(colony.world, 'mail', 10, 3);
    colony.run(30);
    assert.ok(colony.world.getComponent(late, 'position'), 'arrivée après le départ : la cotte attend la prochaine caravane');
    const orphans = colony.jobBoard.jobs.filter((job) => job.itemId !== undefined && !colony.world.getComponent(job.itemId, 'position'));
    assert.equal(orphans.filter((job) => job.claimedBy === null).length, 0);
});

test('caravane : les visites se succèdent au rythme prévu', () => {
    const { colony, dwarf } = tradingColony({ caravan: table({ interval: 100, stay: 20 }) });
    equipFully(colony.world, dwarf);
    const arrivals = colony.collect(EVENTS.CARAVAN_ARRIVED);
    colony.run(10 + 3 * 130);
    assert.ok(arrivals.length >= 3 && arrivals.length <= 4, `${arrivals.length} visites`);
});

test('caravane : un chef-d œuvre se vend trois fois son prix', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    const sword = addGood(colony.world, 'sword', 11, 3);
    colony.world.addComponent(sword, 'masterwork', { maker: 'Dolgrin' });
    const trades = colony.collect(EVENTS.TRADE_COMPLETED);
    colony.run(60);
    assert.equal(trades[0].value, data.items.sword.components.tradeGood.value * data.caravan.masterworkMultiplier);
});

test('caravane : une visite en cours survit à la sauvegarde', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    addGood(colony.world, 'shield', 12, 3);
    colony.run(13); // le marchand est en chemin
    assert.equal(colony.world.query('merchant').length, 1);
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));

    const reloaded = setupColony(openTerrain(24, 6), { caravan: table(), random: () => 0.5 });
    restoreGame(reloaded, snapshot);
    const trades = reloaded.collect(EVENTS.TRADE_COMPLETED);
    reloaded.run(60);
    assert.equal(trades.length, 1, 'le marchand reprend sa route et commerce');
});

test('caravane : si le marchand périt, la visite tourne court proprement', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    const left = colony.collect(EVENTS.CARAVAN_LEFT);
    colony.run(12);
    const [merchant] = colony.world.query('merchant');
    colony.world.destroyEntity(merchant);
    colony.run(5);
    assert.deepEqual(left.map((event) => event.reason), ['lost']);
    const arrivals = colony.collect(EVENTS.CARAVAN_ARRIVED);
    colony.run(220);
    assert.equal(arrivals.length, 1, 'une autre caravane viendra');
});

test('caravane : pas de visite en hiver', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    seasonTicks(colony.world, 1800);
    const arrivals = colony.collect(EVENTS.CARAVAN_ARRIVED);
    colony.run(400);
    assert.equal(arrivals.length, 0);
});

test('comptoir : les biens reçus en échange ne l encombrent pas, ils sont rangés ailleurs', () => {
    const { colony, dwarf } = tradingColony();
    equipFully(colony.world, dwarf);
    colony.stockpiles.add(2, 1);
    colony.stockpiles.add(3, 1);
    colony.stockpiles.add(4, 1);
    colony.stockpiles.add(5, 1);
    colony.stockpiles.add(6, 1);
    addGood(colony.world, 'sword', 11, 3);
    colony.run(200);
    const onDepot = colony.world.query('item', 'position').filter((id) => {
        const { x, y } = colony.world.getComponent(id, 'position');
        return colony.stockpiles.kindAt(x, y) === 'trade';
    });
    assert.equal(onDepot.length, 0, 'le comptoir est dégagé pour la prochaine caravane');
    assert.ok(colony.world.query('ore', 'position').some((id) => colony.world.getComponent(id, 'position').y === 1));
});
