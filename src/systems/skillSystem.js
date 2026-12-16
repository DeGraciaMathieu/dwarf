import { EVENTS } from '../events/events.js';
import { levelForExperience } from './workEffort.js';

// Progression des aptitudes (J33) : convertit l'XP accumulée par la pratique en
// niveaux de `skills`. Un niveau ne redescend jamais (un spécialiste de naissance
// garde son avance) et reste plafonné. Le gain de vitesse est porté tel quel par
// `workEffort` (skillFactor), sans code de vitesse supplémentaire.
export class SkillSystem {
    update(world, eventBus) {
        for (const entityId of world.query('experience', 'skills')) {
            const experience = world.getComponent(entityId, 'experience');
            const skills = world.getComponent(entityId, 'skills');
            for (const [category, xp] of Object.entries(experience)) {
                const level = levelForExperience(xp);
                if (level > (skills[category] ?? 0)) {
                    skills[category] = level;
                    eventBus.emit(EVENTS.DWARF_LEVELED_UP, { entityId, skill: category, level });
                }
            }
        }
    }
}
