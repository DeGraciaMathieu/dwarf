// 'sleeping' et 'tantruming' ne sont pas purgés : ce sont les états d'hystérésis
// de l'arbitre — les retirer réveillerait/calmerait le nain au chargement.
const VOLATILE_COMPONENTS = [
    'activity',
    'currentJob',
    'foodTarget',
    'bedTarget',
    'drinkTarget',
    'noWaterAccess',
    'noFoodAccess',
    'fleeing',
    'fighting',
    'brawling',
    'provoked',
    'starving',
    'dehydrated',
    'carrying',
    'garrisonRoute',
];

// Version courante du format. Toute évolution incompatible incrémente ce numéro et
// ajoute une étape à MIGRATIONS (vN → vN+1) : une vieille sauvegarde reste lisible.
export const SAVE_VERSION = 3;

const MIGRATIONS = {
    // v1 → v2 : apparition des réglages du joueur (priorités, objectifs) et des méta
    1: (snapshot) => ({ ...snapshot, version: 2, settings: null, meta: {} }),
    // v2 → v3 : la chronique comptait toute fabrication comme « chef-d'œuvre » ; depuis
    // H27, ce sont des « pièces fabriquées » et les vrais chefs-d'œuvre repartent de zéro
    2: (snapshot) => {
        const chronicles = Object.fromEntries(
            Object.entries(snapshot.components.chronicle ?? {}).map(([id, chronicle]) => [
                id,
                { ...chronicle, crafted: chronicle.masterworks ?? 0, masterworks: 0, masterworksLog: [] },
            ])
        );
        return {
            ...snapshot,
            version: 3,
            components: { ...snapshot.components, chronicle: chronicles },
        };
    },
};

const ZONE_KEYS = [
    ['stockpiles', 'stockpiles'],
    ['farms', 'farms'],
    ['fishingSpots', 'fishing'],
    ['graves', 'graves'],
    ['infirmary', 'infirmary'],
    ['bedrooms', 'bedrooms'],
    ['huntingGrounds', 'hunting'],
    ['barracks', 'barracks'],
];

// `game.settings` (facultatif) : réglages du joueur — `priorities` (objet),
// `objectives` (tableau) et `immigration` ({open, cap}). `meta` : informations hors simulation (graine, durée).
export function serializeGame(game, meta = {}) {
    const { world, terrain, jobBoard } = game;
    const components = {};
    for (const [name, store] of world.components) {
        if (VOLATILE_COMPONENTS.includes(name)) {
            continue;
        }
        components[name] = {};
        for (const [entityId, data] of store) {
            components[name][entityId] = data;
        }
    }
    components.position ??= {};
    for (const carrierId of world.query('carrying', 'position')) {
        const { itemId } = world.getComponent(carrierId, 'carrying');
        const position = world.getComponent(carrierId, 'position');
        components.position[itemId] = { x: position.x, y: position.y };
    }
    const snapshot = {
        version: SAVE_VERSION,
        nextEntityId: world.nextEntityId,
        components,
        terrain: terrain.tiles,
        jobs: jobBoard.jobs.map((job) => ({ ...job, claimedBy: null })),
        settings: serializeSettings(game.settings),
        meta,
    };
    for (const [zoneName, key] of ZONE_KEYS) {
        snapshot[key] = game[zoneName]?.list() ?? [];
    }
    return snapshot;
}

function serializeSettings(settings) {
    if (!settings) {
        return null;
    }
    return {
        priorities: { ...settings.priorities },
        // le `status` d'un objectif est une restitution recalculée à chaque tick
        objectives: settings.objectives.map(({ recipe, target }) => ({ recipe, target })),
        immigration: settings.immigration ? { ...settings.immigration } : undefined,
        military: settings.military
            ? { soldiers: [...settings.military.soldiers], onDuty: settings.military.onDuty }
            : undefined,
    };
}

export function migrateSnapshot(snapshot) {
    let current = snapshot;
    const version = current.version ?? 1;
    if (version > SAVE_VERSION) {
        throw new Error(`format v${version} plus récent que le jeu (v${SAVE_VERSION})`);
    }
    for (let step = version; step < SAVE_VERSION; step++) {
        current = MIGRATIONS[step](current);
    }
    return current;
}

// Restaure l'instantané dans les objets existants (les systèmes en gardent la
// référence) et retourne les méta (`seed`, `tick`) pour l'interface.
export function restoreGame(game, rawSnapshot) {
    const snapshot = migrateSnapshot(rawSnapshot);
    const { world, terrain, jobBoard } = game;
    world.nextEntityId = snapshot.nextEntityId;
    world.components.clear();
    for (const [name, entities] of Object.entries(snapshot.components)) {
        const store = new Map();
        for (const [entityId, data] of Object.entries(entities)) {
            store.set(Number(entityId), structuredClone(data));
        }
        world.components.set(name, store);
    }
    terrain.tiles = snapshot.terrain.map((row) => [...row]);
    // une sauvegarde peut venir d'une carte d'une autre taille (40×25 avant K37)
    terrain.height = terrain.tiles.length;
    terrain.width = terrain.tiles[0].length;
    for (const [zoneName, key] of ZONE_KEYS) {
        if (game[zoneName]) {
            restoreZone(game[zoneName], snapshot[key] ?? []);
        }
    }
    jobBoard.jobs = snapshot.jobs.map((job) => structuredClone(job));
    restoreSettings(game.settings, snapshot.settings);
    return snapshot.meta ?? {};
}

// mutation en place : StewardSystem, JobAssignmentSystem et les panneaux partagent
// ces objets. Un réglage absent de la sauvegarde garde sa valeur courante.
function restoreSettings(settings, saved) {
    if (!settings || !saved) {
        return;
    }
    Object.assign(settings.priorities, saved.priorities ?? {});
    if (settings.military && saved.military) {
        settings.military.soldiers = [...saved.military.soldiers];
        settings.military.onDuty = saved.military.onDuty;
    }
    if (settings.immigration && saved.immigration) {
        Object.assign(settings.immigration, saved.immigration);
    }
    for (const objective of settings.objectives) {
        const match = saved.objectives?.find((entry) => entry.recipe === objective.recipe);
        objective.target = match?.target ?? 0;
        delete objective.status;
    }
}

function restoreZone(zone, savedTiles) {
    zone.tiles.clear();
    for (const { x, y, kind } of savedTiles) {
        zone.add(x, y, kind);
    }
}
