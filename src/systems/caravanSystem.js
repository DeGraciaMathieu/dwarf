import { EVENTS } from '../events/events.js';
import { spawnFromDefinition } from '../core/spawn.js';
import { randomEdgeTile } from '../core/terrain.js';
import { findPath } from '../core/pathfinding.js';
import { isWinter } from './seasonSystem.js';

const GEAR_SLOTS = { weapon: 'weapon', armor: 'armor' };

// Caravanes et troc (G23). Deux volets :
// 1. l'étal : tant qu'un comptoir (stockage typé `trade`) a de la place, le surplus
//    d'équipement (arme/armure qu'aucun nain ne réclame) y est porté par des jobs
//    `haul` à destination imposée ;
// 2. la visite : à intervalle régulier un marchand arrive par un bord, marche jusqu'au
//    comptoir, y reste un temps limité et achète tout ce qui s'y trouve (troc direct :
//    la valeur des marchandises, lue dans `tradeGood.value`, est aussitôt convertie
//    en biens bruts tirés de `caravan.json`, déposés à ses pieds), puis repart.
// L'état (compte à rebours, visite en cours) vit dans l'entité-composant singleton
// `caravan` : sérialisé, auto-réparable (marchand disparu → visite close).
export class CaravanSystem {
    constructor(terrain, jobBoard, stockpiles, { table, merchant, items }, random = Math.random) {
        this.terrain = terrain;
        this.jobBoard = jobBoard;
        this.stockpiles = stockpiles;
        this.table = table;
        this.merchantDefinition = merchant;
        this.items = items;
        this.random = random;
    }

    update(world, eventBus) {
        this.stockShelf(world);
        const state = this.stateOf(world);
        if (state.visit) {
            this.runVisit(world, eventBus, state);
            return;
        }
        state.countdown--;
        if (state.countdown > 0) {
            return;
        }
        this.tryArrive(world, eventBus, state);
    }

    depotTiles() {
        return this.stockpiles
            .list()
            .filter(({ x, y, kind }) => kind === 'trade' && this.terrain.isWalkable(x, y));
    }

    // --- l'étal ---------------------------------------------------------------

    stockShelf(world) {
        const depot = this.depotTiles();
        if (depot.length === 0) {
            return;
        }
        const occupied = new Set();
        for (const itemId of world.query('tradeGood', 'position')) {
            const { x, y } = world.getComponent(itemId, 'position');
            occupied.add(`${x},${y}`);
        }
        for (const itemId of world.query('item', 'position')) {
            const { x, y } = world.getComponent(itemId, 'position');
            occupied.add(`${x},${y}`);
        }
        const busyItems = new Set();
        for (const job of this.jobBoard.jobs) {
            if (job.itemId !== undefined) {
                busyItems.add(job.itemId);
            }
            if (job.type === 'haul' && job.destination) {
                occupied.add(`${job.destination.x},${job.destination.y}`);
            }
        }
        const freeTiles = depot.filter(({ x, y }) => !occupied.has(`${x},${y}`));
        if (freeTiles.length === 0) {
            return;
        }
        for (const itemId of world.query('tradeGood', 'position')) {
            if (freeTiles.length === 0) {
                return;
            }
            const position = world.getComponent(itemId, 'position');
            if (busyItems.has(itemId) || this.isOnDepot(position) || this.stillNeeded(world, itemId)) {
                continue;
            }
            const destination = freeTiles.shift();
            this.jobBoard.post({
                type: 'haul',
                itemId,
                target: { x: position.x, y: position.y },
                destination: { x: destination.x, y: destination.y },
            });
        }
    }

    isOnDepot({ x, y }) {
        return this.depotTiles().some((tile) => tile.x === x && tile.y === y);
    }

    // une arme/armure n'est pas un surplus tant qu'un nain a l'emplacement vide
    stillNeeded(world, itemId) {
        const slot = Object.keys(GEAR_SLOTS).find((component) => world.getComponent(itemId, component));
        if (!slot) {
            return false;
        }
        return world.query('worker', 'equipment').some((workerId) => {
            const equipped = world.getComponent(workerId, 'equipment')[GEAR_SLOTS[slot]];
            return equipped === undefined || equipped === null;
        });
    }

    // --- la visite ------------------------------------------------------------

    tryArrive(world, eventBus, state) {
        if (world.query('worker').length === 0) {
            state.countdown = this.table.interval;
            return;
        }
        // les caravanes ne voyagent pas l'hiver : elles retentent un peu plus tard
        if (isWinter(world)) {
            state.countdown = this.table.retryDelay;
            return;
        }
        const depot = this.depotTiles();
        if (depot.length === 0) {
            state.countdown = this.table.retryDelay;
            eventBus.emit(EVENTS.CARAVAN_MISSED, { reason: 'no-depot' });
            return;
        }
        const start = randomEdgeTile(this.terrain, {}, this.random);
        const path = start ? this.pathToDepot(start, depot) : null;
        if (!path) {
            state.countdown = this.table.retryDelay;
            eventBus.emit(EVENTS.CARAVAN_MISSED, { reason: 'unreachable' });
            return;
        }
        const merchantId = spawnFromDefinition(world, this.merchantDefinition, start);
        state.visit = { merchantId, phase: 'arriving', path, ticksLeft: this.table.stay, credit: 0, sold: 0, earned: 0 };
        eventBus.emit(EVENTS.CARAVAN_ARRIVED, { merchantId });
    }

    pathToDepot(from, depot) {
        let best = null;
        for (const tile of depot) {
            const path = findPath(this.terrain, from, tile);
            if (path && (!best || path.length < best.length)) {
                best = path;
            }
        }
        return best;
    }

    runVisit(world, eventBus, state) {
        const { visit } = state;
        const position = world.getComponent(visit.merchantId, 'position');
        if (!position) {
            // le marchand a péri en route (prédateur…) : la visite tourne court
            this.endVisit(state, eventBus, 'lost');
            return;
        }
        if (visit.phase === 'arriving') {
            this.walk(world, visit, position);
            return;
        }
        this.trade(world, eventBus, visit, position);
        visit.ticksLeft--;
        if (visit.ticksLeft <= 0) {
            world.destroyEntity(visit.merchantId);
            this.endVisit(state, eventBus, 'done');
        }
    }

    walk(world, visit, position) {
        const next = visit.path?.[0];
        if (next && !this.terrain.isWalkable(next.x, next.y)) {
            visit.path = this.pathToDepot(position, this.depotTiles());
        }
        if (!visit.path) {
            visit.phase = 'trading';
            return;
        }
        const step = visit.path.shift();
        if (step) {
            position.x = step.x;
            position.y = step.y;
        }
        if (visit.path.length === 0) {
            visit.phase = 'trading';
        }
    }

    trade(world, eventBus, visit, position) {
        let sold = 0;
        let value = 0;
        for (const itemId of world.query('tradeGood', 'position')) {
            if (!this.isOnDepot(world.getComponent(itemId, 'position'))) {
                continue;
            }
            const multiplier = world.getComponent(itemId, 'masterwork') ? this.table.masterworkMultiplier : 1;
            value += world.getComponent(itemId, 'tradeGood').value * multiplier;
            sold++;
            world.destroyEntity(itemId);
        }
        if (sold === 0) {
            return;
        }
        visit.credit += value;
        visit.sold += sold;
        visit.earned += value;
        const bought = this.spend(world, visit, position);
        eventBus.emit(EVENTS.TRADE_COMPLETED, { sold, value, bought });
    }

    // troc direct : le crédit est dépensé tout de suite, une marchandise de chaque
    // sorte à tour de rôle, pour rapporter un assortiment plutôt qu'un seul produit
    spend(world, visit, position) {
        const bought = {};
        const offers = this.table.offers;
        const cheapest = Math.min(...offers.map((offer) => offer.price));
        while (visit.credit >= cheapest) {
            for (const offer of offers) {
                if (visit.credit < offer.price) {
                    continue;
                }
                spawnFromDefinition(world, this.items[offer.item], position);
                visit.credit -= offer.price;
                bought[offer.label] = (bought[offer.label] ?? 0) + 1;
            }
        }
        return bought;
    }

    endVisit(state, eventBus, reason) {
        const { sold, earned } = state.visit;
        state.visit = null;
        state.countdown = this.table.interval;
        eventBus.emit(EVENTS.CARAVAN_LEFT, { reason, sold, earned });
    }

    stateOf(world) {
        const existing = world.query('caravan')[0];
        if (existing !== undefined) {
            return world.getComponent(existing, 'caravan');
        }
        const stateId = world.createEntity();
        const state = { countdown: this.table.firstVisit, visit: null };
        world.addComponent(stateId, 'caravan', state);
        return state;
    }
}

// lecture seule (HUD) : la caravane est-elle là, sinon dans combien de ticks
export function caravanStatus(world) {
    const id = world.query('caravan')[0];
    if (id === undefined) {
        return null;
    }
    const state = world.getComponent(id, 'caravan');
    return state.visit
        ? { present: true, phase: state.visit.phase, ticksLeft: state.visit.ticksLeft }
        : { present: false, countdown: state.countdown };
}
