const LOW_MORALE_EFFORT = 0.5;
const DRUNK_EFFORT = 0.5;
// santé durable (J34) : un malade travaille au ralenti, une séquelle pèse un peu
const ILL_EFFORT = 0.6;
const SCAR_EFFORT = 0.85;
const SKILL_BONUS_PER_LEVEL = 0.3;
const SPECIALIST_LEVEL = 2;

// progression par la pratique (J33) : 1 point d'expérience par tick de travail effectif.
// XP cumulée requise pour chaque niveau (index = niveau) ; le dernier est le plafond.
// Repères : un mur creusé ≈ 10 ticks → niveau 1 après ~10 murs, maître après ~250.
export const LEVEL_THRESHOLDS = [0, 100, 300, 700, 1400, 2500];
export const MAX_SKILL_LEVEL = LEVEL_THRESHOLDS.length - 1;
// chef-d'œuvre (H27) : chance par niveau d'artisanat (index = niveau). Nulle jusqu'à
// « compétent » : seul un artisan confirmé ou mieux peut se surpasser.
const MASTERWORK_CHANCE = [0, 0, 0, 0.05, 0.1, 0.2];

export function masterworkChance(world, entityId) {
    const level = world.getComponent(entityId, 'skills')?.crafting ?? 0;
    return MASTERWORK_CHANCE[Math.min(level, MASTERWORK_CHANCE.length - 1)];
}

// rang affiché par niveau (journal, fiche)
export const SKILL_TITLES = ['débutant', 'apprenti', 'compétent', 'confirmé', 'expert', 'maître'];

// mapping centralisé : type de job → catégorie d'aptitude
export const SKILL_BY_JOB = {
    dig: 'mining',
    chop: 'woodcutting',
    craft: 'crafting',
    build: 'building',
    plant: 'farming',
    harvest: 'farming',
    fish: 'fishing',
    // pas un job mais une pratique : l'entraînement à la caserne et les coups portés (J32)
    train: 'combat',
};

export const SKILL_CATEGORIES = [...new Set(Object.values(SKILL_BY_JOB))];

// effort de travail = moral × ivresse × maladie × séquelle × aptitude (cumulables)
export function workEffort(world, entityId, jobType) {
    const moraleFactor = lowMorale(world, entityId) ? LOW_MORALE_EFFORT : 1;
    const drunkFactor = world.getComponent(entityId, 'drunk') ? DRUNK_EFFORT : 1;
    const illFactor = world.getComponent(entityId, 'condition') ? ILL_EFFORT : 1;
    const scarFactor = world.getComponent(entityId, 'scar') ? SCAR_EFFORT : 1;
    return moraleFactor * drunkFactor * illFactor * scarFactor * skillFactor(world, entityId, jobType);
}

function lowMorale(world, entityId) {
    const morale = world.getComponent(entityId, 'morale');
    return Boolean(morale && morale.value < morale.low);
}

function skillFactor(world, entityId, jobType) {
    const category = SKILL_BY_JOB[jobType];
    if (!category) {
        return 1;
    }
    const skills = world.getComponent(entityId, 'skills');
    const level = skills?.[category] ?? 0;
    return 1 + SKILL_BONUS_PER_LEVEL * level;
}

// au spawn : un nain se découvre une spécialité, pour différencier la population
export function assignAptitude(world, entityId, random = Math.random) {
    const skills = world.getComponent(entityId, 'skills');
    if (!skills) {
        return;
    }
    const category = SKILL_CATEGORIES[Math.floor(random() * SKILL_CATEGORIES.length)];
    skills[category] = SPECIALIST_LEVEL;
}

// Appelé par les systèmes de jobs à chaque tick de progrès, à côté de `workEffort`.
// N'accumule que l'XP brute (composant `experience`) ; la conversion en niveaux est
// la règle de SkillSystem. Une créature sans `skills` ne gagne rien.
export function gainExperience(world, entityId, jobType, amount = 1) {
    const category = SKILL_BY_JOB[jobType];
    const skills = world.getComponent(entityId, 'skills');
    if (!category || !skills) {
        return;
    }
    let experience = world.getComponent(entityId, 'experience');
    if (!experience) {
        experience = {};
        world.addComponent(entityId, 'experience', experience);
    }
    // un spécialiste de naissance part du seuil de son niveau, pas de zéro
    experience[category] ??= LEVEL_THRESHOLDS[Math.min(skills[category] ?? 0, MAX_SKILL_LEVEL)];
    experience[category] += amount;
}

// niveau correspondant à une XP cumulée (plafonné)
export function levelForExperience(xp) {
    let level = 0;
    while (level < MAX_SKILL_LEVEL && xp >= LEVEL_THRESHOLDS[level + 1]) {
        level++;
    }
    return level;
}

// lecture seule (UI) : part du chemin parcouru vers le niveau suivant, entre 0 et 1,
// ou null au plafond
export function progressToNextLevel(level, xp) {
    if (level >= MAX_SKILL_LEVEL) {
        return null;
    }
    const floor = LEVEL_THRESHOLDS[level];
    const ceiling = LEVEL_THRESHOLDS[level + 1];
    return Math.max(0, Math.min(1, ((xp ?? floor) - floor) / (ceiling - floor)));
}
