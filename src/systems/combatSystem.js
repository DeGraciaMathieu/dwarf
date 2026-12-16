import { EVENTS } from '../events/events.js';
import { kill } from './death.js';
import { gainExperience } from './workEffort.js';
import { brawlTarget, KNOCKOUT_HEALTH } from './brawlSystem.js';

// expérience de combat (J32/J33) gagnée par un nain à chaque coup porté en vrai combat
const STRIKE_EXPERIENCE = 5;

const PROVOKED_TTL = 30;
const WOUND_THRESHOLD = 8;
const BLEED_RATE = 0.3;

export class CombatSystem {
    constructor(jobBoard, corpseDefinition) {
        this.jobBoard = jobBoard;
        this.corpseDefinition = corpseDefinition;
    }

    update(world, eventBus) {
        for (const entityId of world.query('combat')) {
            const combat = world.getComponent(entityId, 'combat');
            if (combat.cooldownRemaining > 0) {
                combat.cooldownRemaining--;
            }
        }

        for (const hostileId of world.query('hostile', 'combat', 'position')) {
            // un prédateur peut avoir tué cet hostile plus tôt dans le même tick
            if (!world.getComponent(hostileId, 'combat')) {
                continue;
            }
            // un prédateur frappe tout être vivant à portée ; un hostile ordinaire, les nains
            const target = world.getComponent(hostileId, 'predator')
                ? this.preyInRange(world, hostileId)
                : this.targetInRange(world, hostileId, 'worker');
            if (target !== undefined) {
                this.strike(world, eventBus, hostileId, target);
            }
        }

        for (const dwarfId of world.query('worker', 'combat', 'position')) {
            // un prédateur peut avoir tué ce nain plus tôt dans le même tick
            if (!world.getComponent(dwarfId, 'combat')) {
                continue;
            }
            const activity = world.getComponent(dwarfId, 'activity')?.type;
            if (activity === 'fight') {
                const target = this.targetInRange(world, dwarfId, 'hostile');
                if (target !== undefined) {
                    this.strike(world, eventBus, dwarfId, target);
                }
            } else if (activity === 'work') {
                // chasse (G22) : le chasseur frappe sa proie dès qu'elle est à portée
                const job = world.getComponent(dwarfId, 'currentJob')?.job;
                if (job?.type === 'hunt' && this.inRange(world, dwarfId, job.targetId)) {
                    this.strike(world, eventBus, dwarfId, job.targetId);
                }
            } else if (activity === 'brawl') {
                // rixe entre nains : au poing, l'arme et l'aura de chef ne comptent pas ;
                // on ne frappe que sa cible de rixe (l'agresseur pour une victime)
                const target = brawlTarget(world, dwarfId);
                if (target !== null && this.inRange(world, dwarfId, target)) {
                    this.strike(world, eventBus, dwarfId, target, { bareFisted: true });
                }
            }
        }
    }

    // cible d'un prédateur : le premier être vivant à portée, sauf lui-même et les prédateurs
    preyInRange(world, attackerId) {
        const position = world.getComponent(attackerId, 'position');
        const range = world.getComponent(attackerId, 'combat').range ?? 1;
        return world.query('health', 'position').find((targetId) => {
            if (targetId === attackerId || world.getComponent(targetId, 'predator')) {
                return false;
            }
            const targetPosition = world.getComponent(targetId, 'position');
            const distance = Math.max(
                Math.abs(targetPosition.x - position.x),
                Math.abs(targetPosition.y - position.y)
            );
            return distance <= range;
        });
    }

    inRange(world, attackerId, targetId) {
        const position = world.getComponent(attackerId, 'position');
        const targetPosition = world.getComponent(targetId, 'position');
        if (!targetPosition || !world.getComponent(targetId, 'health')) {
            return false;
        }
        const range = world.getComponent(attackerId, 'combat').range ?? 1;
        return Math.max(
            Math.abs(targetPosition.x - position.x),
            Math.abs(targetPosition.y - position.y)
        ) <= range;
    }

    targetInRange(world, attackerId, targetTag) {
        const position = world.getComponent(attackerId, 'position');
        const range = world.getComponent(attackerId, 'combat').range ?? 1;
        return world.query(targetTag, 'health', 'position').find((targetId) => {
            if (targetId === attackerId) {
                return false;
            }
            const targetPosition = world.getComponent(targetId, 'position');
            const distance = Math.max(
                Math.abs(targetPosition.x - position.x),
                Math.abs(targetPosition.y - position.y)
            );
            return distance <= range;
        });
    }

    strike(world, eventBus, attackerId, targetId, { bareFisted = false } = {}) {
        const combat = world.getComponent(attackerId, 'combat');
        if (combat.cooldownRemaining > 0) {
            return;
        }
        combat.cooldownRemaining = combat.cooldown;
        const health = world.getComponent(targetId, 'health');
        const damage = bareFisted
            ? combat.damage
            : combat.damage + this.weaponDamage(world, attackerId) + this.commandBonus(world, attackerId)
                + this.combatSkill(world, attackerId);
        if (!bareFisted && world.getComponent(attackerId, 'worker')) {
            gainExperience(world, attackerId, 'train', STRIKE_EXPERIENCE);
        }
        health.value -= Math.max(1, damage - this.armorDefense(world, targetId));
        const isDwarf = world.getComponent(targetId, 'worker') !== undefined;
        if (bareFisted && isDwarf && health.value <= KNOCKOUT_HEALTH) {
            // sonné : la bagarre s'arrête là, pour lui comme pour son adversaire
            health.value = KNOCKOUT_HEALTH;
            world.removeComponent(targetId, 'provoked');
            world.removeComponent(attackerId, 'provoked');
            eventBus.emit(EVENTS.DWARF_KNOCKED_OUT, { entityId: targetId, by: attackerId });
            return;
        }
        if (!isDwarf) {
            if (health.value <= 0) {
                kill(world, eventBus, this.jobBoard, this.corpseDefinition, targetId, {
                    killerId: attackerId,
                });
            }
            return;
        }
        // un nain déjà à terre n'est achevé que si un coup de plus le vide
        if (world.getComponent(targetId, 'injury')) {
            if (health.value <= 0) {
                kill(world, eventBus, this.jobBoard, this.corpseDefinition, targetId, {
                    cause: bareFisted ? 'brawl' : 'combat',
                    killerId: attackerId,
                });
            }
            return;
        }
        // sous le seuil, le nain tombe blessé au lieu de mourir net : il pourra être secouru
        if (health.value <= WOUND_THRESHOLD) {
            if (health.value <= 0) {
                health.value = 1;
            }
            world.addComponent(targetId, 'injury', { bleeding: BLEED_RATE, incapacitated: true });
            eventBus.emit(EVENTS.DWARF_WOUNDED, { entityId: targetId });
            return;
        }
        eventBus.emit(EVENTS.DWARF_INJURED, { entityId: targetId });
        if (bareFisted) {
            // frappé au poing par un pair : la victime rend les coups
            world.addComponent(targetId, 'provoked', { by: attackerId, ttl: PROVOKED_TTL });
        }
    }

    weaponDamage(world, entityId) {
        const equipment = world.getComponent(entityId, 'equipment');
        const weaponId = equipment?.weapon;
        const weapon = weaponId != null ? world.getComponent(weaponId, 'weapon') : null;
        return weapon ? weapon.damage : 0;
    }

    // aptitude de combat (entraînement, J32) : +1 dégât par niveau
    combatSkill(world, entityId) {
        return world.getComponent(entityId, 'skills')?.combat ?? 0;
    }

    armorDefense(world, entityId) {
        const equipment = world.getComponent(entityId, 'equipment');
        const armorId = equipment?.armor;
        const armor = armorId != null ? world.getComponent(armorId, 'armor') : null;
        return armor ? armor.defense : 0;
    }

    // aura de commandement : un chef vivant renforce les frappes des hostiles
    commandBonus(world, attackerId) {
        if (!world.getComponent(attackerId, 'hostile')) {
            return 0;
        }
        let bonus = 0;
        for (const leaderId of world.query('leader', 'health')) {
            bonus = Math.max(bonus, world.getComponent(leaderId, 'leader').damage);
        }
        return bonus;
    }
}
