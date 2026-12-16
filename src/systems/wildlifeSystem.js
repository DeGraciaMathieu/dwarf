import { EVENTS } from '../events/events.js';
import { spawnFromDefinition } from '../core/spawn.js';
import { randomEdgeTile } from '../core/terrain.js';
import { isWinter } from './seasonSystem.js';

const CHECK_INTERVAL = 300;
// une bête pour TILES_PER_ANIMAL cases de carte (80×50 → 8), au moins 2
const TILES_PER_ANIMAL = 500;
const MIN_POPULATION = 2;

// Faune (G22) : maintient une petite population de gibier en surface. Les bêtes
// arrivent par les bords (jamais en hiver), jusqu'à un plafond proportionnel à la
// taille de la carte ; la première harde est là dès le premier tick. Calendrier
// sur une entité-composant singleton `wildlife` (sérialisée).
export class WildlifeSystem {
    constructor(terrain, gameDefinitions, random = Math.random) {
        this.terrain = terrain;
        this.gameDefinitions = gameDefinitions;
        this.random = random;
    }

    update(world, eventBus) {
        const state = this.stateOf(world);
        state.ticks++;
        if (state.ticks < state.nextCheck) {
            return;
        }
        state.nextCheck = state.ticks + CHECK_INTERVAL;
        if (isWinter(world) || this.gameDefinitions.length === 0) {
            return;
        }
        const missing = this.capacity() - world.query('game').length;
        // un arrivant par rendez-vous, sauf au tout premier où la harde initiale s'installe
        const arrivals = state.ticks === 1 ? missing : Math.min(1, missing);
        for (let i = 0; i < arrivals; i++) {
            const tile = randomEdgeTile(this.terrain, {}, this.random);
            if (!tile) {
                return;
            }
            const definition = this.gameDefinitions[Math.floor(this.random() * this.gameDefinitions.length)];
            spawnFromDefinition(world, definition, tile);
            if (state.ticks > 1) {
                eventBus.emit(EVENTS.WILDLIFE_ARRIVED, { label: definition.label });
            }
        }
    }

    capacity() {
        return Math.max(MIN_POPULATION, Math.floor((this.terrain.width * this.terrain.height) / TILES_PER_ANIMAL));
    }

    stateOf(world) {
        const existing = world.query('wildlife')[0];
        if (existing !== undefined) {
            return world.getComponent(existing, 'wildlife');
        }
        const stateId = world.createEntity();
        const state = { ticks: 0, nextCheck: 1 };
        world.addComponent(stateId, 'wildlife', state);
        return state;
    }
}

// toutes les créatures de gibier déclarées dans creatures.json (composant `game`)
export function gameDefinitions(creatures) {
    return Object.values(creatures).filter((definition) => definition.components?.game);
}
