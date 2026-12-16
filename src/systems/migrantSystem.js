import { EVENTS } from '../events/events.js';
import { spawnFromDefinition } from '../core/spawn.js';
import { randomEdgeTile } from '../core/terrain.js';
import { assignAptitude } from './workEffort.js';
import { assignPersonality } from './socializeSystem.js';
import { isWinter } from './seasonSystem.js';

const FIRST_CHECK_TICK = 900;
const CHECK_INTERVAL = 600;
const MAX_POPULATION = 12;

export class MigrantSystem {
    constructor(terrain, dwarfDefinition, random = Math.random) {
        this.terrain = terrain;
        this.dwarfDefinition = dwarfDefinition;
        this.random = random;
    }

    update(world, eventBus) {
        const state = this.stateOf(world);
        state.ticks++;
        if (state.ticks < state.nextCheck) {
            return;
        }
        state.nextCheck = state.ticks + CHECK_INTERVAL;

        // les caravanes ne passent pas l'hiver : aucune arrivée tant qu'il gèle
        if (isWinter(world)) {
            return;
        }

        const population = world.query('worker').length;
        if (population === 0 || population >= MAX_POPULATION) {
            return;
        }
        const foodStock = world.query('food', 'position').length;
        if (foodStock <= population) {
            return;
        }
        const beds = world.query('bed', 'position').length;
        const arrivals = Math.min(beds >= population ? 2 : 1, MAX_POPULATION - population);

        for (let i = 0; i < arrivals; i++) {
            const tile = randomEdgeTile(this.terrain, {}, this.random);
            if (!tile) {
                return;
            }
            const migrantId = spawnFromDefinition(world, this.dwarfDefinition, tile);
            const name = this.pickName(world);
            world.addComponent(migrantId, 'identity', { name });
            assignAptitude(world, migrantId, this.random);
            assignPersonality(world, migrantId, this.random);
            eventBus.emit(EVENTS.MIGRANT_ARRIVED, { entityId: migrantId, name });
        }
    }

    // calendrier des arrivées sur une entité-composant singleton : sérialisé avec le
    // monde, il survit au chargement d'une partie
    stateOf(world) {
        const existing = world.query('immigration')[0];
        if (existing !== undefined) {
            return world.getComponent(existing, 'immigration');
        }
        const stateId = world.createEntity();
        const state = { ticks: 0, nextCheck: FIRST_CHECK_TICK };
        world.addComponent(stateId, 'immigration', state);
        return state;
    }

    pickName(world) {
        const used = new Set(
            world.query('identity').map((id) => world.getComponent(id, 'identity').name)
        );
        const names = this.dwarfDefinition.names;
        const available = names.filter((name) => !used.has(name));
        if (available.length > 0) {
            return available[Math.floor(this.random() * available.length)];
        }
        return `${names[Math.floor(this.random() * names.length)]} II`;
    }
}
