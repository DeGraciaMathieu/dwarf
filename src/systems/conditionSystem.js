import { EVENTS } from '../events/events.js';
import { isWinter } from './seasonSystem.js';

// Santé durable (J34). Deux familles :
// - maladies temporaires (`condition {type, severity}`) nées d'une exposition prolongée
//   à une cause déjà présente dans le monde ; l'exposition est un compteur durable
//   (`exposure`) qui monte tant que la cause agit et redescend sinon ;
// - séquelle permanente (`scar {label}`) qu'une blessure grave peut laisser une fois soignée.
// La maladie se résorbe d'elle-même, plus vite à l'infirmerie, et plus vite encore en
// dormant dans un lit. Effets : effort de travail réduit (workEffort) et pensée négative.
export const ILLNESSES = {
    miasma: { label: 'fièvre des miasmes', exposure: 150 },
    chill: { label: 'refroidissement', exposure: 300 },
    malnutrition: { label: 'malnutrition', exposure: 100 },
};
const ROT_RANGE = 4;
const ONSET_SEVERITY = 60;
const BASE_RECOVERY = 0.1;
const INFIRMARY_RECOVERY = 4; // multiplicateur à l'infirmerie
const SCAR_CHANCE = 0.5;
const SCARS = ['jambe raide', 'bras affaibli', 'souffle court'];

export class ConditionSystem {
    constructor(eventBus, infirmary, random = Math.random) {
        this.infirmary = infirmary;
        this.random = random;
        this.healed = [];
        // une blessure grave soignée peut laisser une trace
        eventBus.on(EVENTS.DWARF_HEALED, ({ entityId }) => this.healed.push(entityId));
    }

    update(world, eventBus) {
        this.leaveScars(world, eventBus);
        const winter = isWinter(world);
        const rotten = world.query('rotten', 'position').map((id) => world.getComponent(id, 'position'));
        const braziers = world.query('comfort', 'position').map((id) => ({
            position: world.getComponent(id, 'position'),
            range: world.getComponent(id, 'comfort').range,
        }));
        for (const id of world.query('worker', 'position')) {
            const position = world.getComponent(id, 'position');
            const causes = {
                miasma: rotten.some((corpse) => distance(corpse, position) <= ROT_RANGE),
                chill: winter && !braziers.some((source) => distance(source.position, position) <= source.range),
                malnutrition: this.starving(world, id),
            };
            const condition = world.getComponent(id, 'condition');
            if (condition) {
                this.recover(world, eventBus, id, condition, position);
            }
            this.expose(world, eventBus, id, causes);
        }
    }

    starving(world, id) {
        const hunger = world.getComponent(id, 'hunger');
        return Boolean(hunger && hunger.value >= hunger.max);
    }

    expose(world, eventBus, id, causes) {
        let exposure = world.getComponent(id, 'exposure');
        if (!exposure) {
            exposure = {};
            world.addComponent(id, 'exposure', exposure);
        }
        for (const [type, active] of Object.entries(causes)) {
            exposure[type] = Math.max(0, (exposure[type] ?? 0) + (active ? 1 : -1));
            if (exposure[type] >= ILLNESSES[type].exposure && !world.getComponent(id, 'condition')) {
                world.addComponent(id, 'condition', { type, severity: ONSET_SEVERITY });
                exposure[type] = 0;
                eventBus.emit(EVENTS.DWARF_FELL_ILL, { entityId: id, illness: type });
            }
        }
    }

    recover(world, eventBus, id, condition, position) {
        let rate = BASE_RECOVERY;
        if (this.infirmary?.has(position.x, position.y)) {
            rate *= INFIRMARY_RECOVERY;
        }
        if (world.getComponent(id, 'sleeping')) {
            const bed = world.query('bed', 'position').find((bedId) => {
                const bedPosition = world.getComponent(bedId, 'position');
                return bedPosition.x === position.x && bedPosition.y === position.y;
            });
            if (bed !== undefined) {
                rate *= world.getComponent(bed, 'bed').recoveryMultiplier ?? 1;
            }
        }
        condition.severity -= rate;
        if (condition.severity <= 0) {
            world.removeComponent(id, 'condition');
            eventBus.emit(EVENTS.DWARF_RECOVERED, { entityId: id, illness: condition.type });
        }
    }

    leaveScars(world, eventBus) {
        for (const id of this.healed) {
            if (!world.getComponent(id, 'worker') || world.getComponent(id, 'scar')) {
                continue;
            }
            if (this.random() < SCAR_CHANCE) {
                const label = SCARS[Math.floor(this.random() * SCARS.length)];
                world.addComponent(id, 'scar', { label });
                eventBus.emit(EVENTS.DWARF_SCARRED, { entityId: id, label });
            }
        }
        this.healed = [];
    }
}

function distance(a, b) {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
