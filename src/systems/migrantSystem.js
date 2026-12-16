import { EVENTS } from '../events/events.js';
import { spawnFromDefinition } from '../core/spawn.js';
import { randomEdgeTile } from '../core/terrain.js';
import { assignAptitude } from './workEffort.js';
import { assignPersonality } from './socializeSystem.js';
import { isWinter } from './seasonSystem.js';

const FIRST_CHECK_TICK = 900;
const CHECK_INTERVAL = 600;
export const MAX_POPULATION = 12;

// réglage du joueur (C12) : accueil ouvert/fermé et plafond de population souhaité,
// lu à chaque rendez-vous, écrit uniquement par l'UI, sauvegardé avec la partie
export function defaultImmigration() {
    return { open: true, cap: MAX_POPULATION };
}

export class MigrantSystem {
    constructor(terrain, dwarfDefinition, random = Math.random, settings = defaultImmigration()) {
        this.terrain = terrain;
        this.dwarfDefinition = dwarfDefinition;
        this.random = random;
        this.settings = settings;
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
        const cap = Math.min(MAX_POPULATION, Math.max(1, this.settings.cap));
        if (population === 0 || population >= cap) {
            return;
        }
        const foodStock = world.query('food', 'position').length;
        if (foodStock <= population) {
            // la colonie n'attire personne : on le dit, pour que le joueur sache pourquoi
            eventBus.emit(EVENTS.MIGRANTS_TURNED_AWAY, { reason: 'famine' });
            return;
        }
        if (!this.settings.open) {
            eventBus.emit(EVENTS.MIGRANTS_TURNED_AWAY, { reason: 'closed' });
            return;
        }
        const beds = world.query('bed', 'position').length;
        const arrivals = Math.min(beds >= population ? 2 : 1, cap - population);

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
