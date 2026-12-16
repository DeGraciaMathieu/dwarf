// Priorités de colonie : le joueur pondère trois catégories de labeur via des gauges.
// Le poids incline le choix du prochain job (biais dans jobBoard.claim), borné pour ne
// pas faire traverser la carte. Poids neutre 0 = comportement d'origine.
export const PRIORITY_CATEGORIES = [
    { key: 'food', label: 'Nourriture' },
    { key: 'construction', label: 'Construction' },
    { key: 'resource', label: 'Ressources' },
];

export const PRIORITY_MIN = -2;
export const PRIORITY_MAX = 2;
const BIAS_STRENGTH = 5; // un cran de gauge ≈ 5 cases d'équivalent-distance

// jobs non listés (haul, craft, equip, bury, demolish) = logistique/artisanat neutre
const JOB_CATEGORY = {
    plant: 'food',
    harvest: 'food',
    fish: 'food',
    hunt: 'food',
    build: 'construction',
    dig: 'resource',
    chop: 'resource',
};

export function defaultPriorities() {
    return { food: 0, construction: 0, resource: 0 };
}

// biais de sélection d'un job selon la gauge de sa catégorie (0 si non catégorisé)
export function jobBias(priorities, job) {
    const category = JOB_CATEGORY[job.type];
    if (!category) {
        return 0;
    }
    return (priorities[category] ?? 0) * BIAS_STRENGTH;
}
