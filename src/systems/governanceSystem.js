import { EVENTS } from '../events/events.js';
import { missingRequirement } from './recipeGate.js';

const MIN_POPULATION_FOR_CHIEF = 3;
const FIRST_MANDATE_DELAY = 1200;
const MANDATE_INTERVAL = 1800;
const MANDATE_DURATION = 1200;
const RETRY_DELAY = 300;
const MIN_QUANTITY = 2;
const MAX_QUANTITY = 4;

// Gouvernance (J35). Un chef unique — le nain le plus sociable, nommé dès que la
// colonie compte assez de monde, remplacé s'il meurt — émet périodiquement un mandat :
// « N pièces de plus de telle recette avant l'échéance ». Le mandat relève
// temporairement la cible de l'objectif de production correspondant
// (`objective.mandate`), que l'intendant réconcilie sans connaître la notion de
// mandat. À l'échéance (ou dès la cible atteinte), le verdict touche le moral de tous.
// État : singleton `governance {countdown, mandate}` (sauvegardé) ; `objective.mandate`
// en est un reflet réécrit à chaque tick.
export class GovernanceSystem {
    constructor(objectives, recipes, random = Math.random) {
        this.objectives = objectives;
        this.recipes = recipes;
        this.random = random;
    }

    update(world, eventBus) {
        const chiefId = this.ensureChief(world, eventBus);
        const state = this.stateOf(world);
        if (state.mandate) {
            this.followMandate(world, eventBus, state);
        } else if (chiefId !== undefined && --state.countdown <= 0) {
            this.issueMandate(world, eventBus, state, chiefId);
        }
        this.reflect(state);
    }

    ensureChief(world, eventBus) {
        const current = world.query('chief', 'worker')[0];
        if (current !== undefined) {
            return current;
        }
        const workers = world.query('worker', 'identity');
        if (workers.length < MIN_POPULATION_FOR_CHIEF) {
            return undefined;
        }
        const sociability = (id) => world.getComponent(id, 'personality')?.sociability ?? 0;
        const chiefId = workers.reduce((best, id) => (sociability(id) > sociability(best) ? id : best));
        world.addComponent(chiefId, 'chief', {});
        eventBus.emit(EVENTS.CHIEF_APPOINTED, { entityId: chiefId });
        return chiefId;
    }

    // une recette déjà réalisable : son atelier existe et ses paliers sont franchis
    feasibleObjectives(world) {
        return this.objectives.filter((objective) => {
            const recipe = this.recipes[objective.recipe];
            if (!recipe?.consumable || missingRequirement(world, recipe)) {
                return false;
            }
            return world.query('workshop', 'position').some(
                (id) => !recipe.workshop || world.getComponent(id, 'workshop').type === recipe.workshop
            );
        });
    }

    issueMandate(world, eventBus, state, chiefId) {
        const candidates = this.feasibleObjectives(world);
        if (candidates.length === 0) {
            state.countdown = RETRY_DELAY;
            return;
        }
        const objective = candidates[Math.floor(this.random() * candidates.length)];
        const quantity = MIN_QUANTITY + Math.floor(this.random() * (MAX_QUANTITY - MIN_QUANTITY + 1));
        const stock = objective.status?.stock ?? 0;
        state.mandate = { recipe: objective.recipe, quantity, target: stock + quantity, ticksLeft: MANDATE_DURATION };
        eventBus.emit(EVENTS.MANDATE_ISSUED, {
            chiefId,
            label: this.recipes[objective.recipe].label,
            quantity,
            ticks: MANDATE_DURATION,
        });
    }

    followMandate(world, eventBus, state) {
        const { mandate } = state;
        const objective = this.objectives.find((entry) => entry.recipe === mandate.recipe);
        mandate.ticksLeft--;
        const fulfilled = (objective?.status?.stock ?? 0) >= mandate.target;
        if (!fulfilled && mandate.ticksLeft > 0) {
            return;
        }
        const label = this.recipes[mandate.recipe]?.label ?? mandate.recipe;
        eventBus.emit(fulfilled ? EVENTS.MANDATE_FULFILLED : EVENTS.MANDATE_FAILED, { label, quantity: mandate.quantity });
        state.mandate = null;
        state.countdown = MANDATE_INTERVAL;
    }

    // reflet du mandat sur les objectifs : réécrit chaque tick (auto-réparable)
    reflect(state) {
        for (const objective of this.objectives) {
            if (state.mandate?.recipe === objective.recipe) {
                objective.mandate = { target: state.mandate.target, ticksLeft: state.mandate.ticksLeft };
            } else {
                delete objective.mandate;
            }
        }
    }

    stateOf(world) {
        const existing = world.query('governance')[0];
        if (existing !== undefined) {
            return world.getComponent(existing, 'governance');
        }
        const stateId = world.createEntity();
        const state = { countdown: FIRST_MANDATE_DELAY, mandate: null };
        world.addComponent(stateId, 'governance', state);
        return state;
    }
}
