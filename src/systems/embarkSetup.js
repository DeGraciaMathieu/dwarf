import { spawnFromDefinition } from '../core/spawn.js';
import { assignAptitude } from './workEffort.js';
import { assignPersonality } from './socializeSystem.js';

// applique un profil d'embarquement : fait apparaître les nains (identité, aptitude,
// personnalité) puis les vivres de départ, dont la quantité est modulée par la
// difficulté. `randomTile` fournit une case de spawn (injecté pour être déterministe).
export function populateColony(world, { dwarf, items }, { profile, difficulty }, randomTile, random = Math.random) {
    for (const name of dwarf.names.slice(0, profile.dwarves)) {
        const dwarfId = spawnFromDefinition(world, dwarf, randomTile());
        world.addComponent(dwarfId, 'identity', { name });
        assignAptitude(world, dwarfId, random);
        assignPersonality(world, dwarfId, random);
    }
    const multiplier = difficulty.resourceMultiplier ?? 1;
    for (const { item, count } of profile.items) {
        const total = Math.max(0, Math.round(count * multiplier));
        for (let i = 0; i < total; i++) {
            spawnFromDefinition(world, items[item], randomTile());
        }
    }
}

const SITE_RADIUS = 4;
const SITE_CANDIDATES = 80;
const SITE_EDGE_MARGIN = 8; // les gobelins surgissent des bords : on débarque à l'écart
const SITE_MIN_TILES = 25;

// Choisit où la colonie débarque : une case de la région praticable, à l'écart des
// bords, qui minimise la distance à l'eau (boire) et à la roche (creuser, s'abriter),
// avec assez de place autour. Renvoie le centre et les cases praticables du site
// (rayon SITE_RADIUS), où poser nains et vivres. Sans candidat viable, se rabat
// sur toute la région (petites cartes de test).
export function chooseEmbarkSite(terrain, region, random = Math.random) {
    const regionKeys = new Set(region.map(({ x, y }) => y * terrain.width + x));
    const waters = [];
    const rocks = [];
    for (let y = 1; y < terrain.height - 1; y++) {
        for (let x = 1; x < terrain.width - 1; x++) {
            const kind = terrain.get(x, y);
            if (kind === 'water') {
                waters.push({ x, y });
            } else if (kind === 'wall' || kind === 'ore' || kind === 'gem') {
                rocks.push({ x, y });
            }
        }
    }
    const margin = Math.min(SITE_EDGE_MARGIN, Math.floor(Math.min(terrain.width, terrain.height) / 4));
    let best = null;
    for (let i = 0; i < SITE_CANDIDATES; i++) {
        const center = region[Math.floor(random() * region.length)];
        if (
            center.x < margin || center.y < margin ||
            center.x >= terrain.width - margin || center.y >= terrain.height - margin
        ) {
            continue;
        }
        const tiles = siteTiles(terrain, regionKeys, center);
        if (tiles.length < SITE_MIN_TILES) {
            continue;
        }
        const score = nearestDistance(center, waters) + nearestDistance(center, rocks);
        if (!best || score < best.score) {
            best = { center, tiles, score };
        }
    }
    if (!best) {
        const center = region[Math.floor(random() * region.length)];
        return { center, tiles: region };
    }
    return { center: best.center, tiles: best.tiles };
}

function siteTiles(terrain, regionKeys, center) {
    const tiles = [];
    for (let y = center.y - SITE_RADIUS; y <= center.y + SITE_RADIUS; y++) {
        for (let x = center.x - SITE_RADIUS; x <= center.x + SITE_RADIUS; x++) {
            if (regionKeys.has(y * terrain.width + x)) {
                tiles.push({ x, y });
            }
        }
    }
    return tiles;
}

function nearestDistance(from, targets) {
    let best = Infinity;
    for (const { x, y } of targets) {
        best = Math.min(best, Math.max(Math.abs(x - from.x), Math.abs(y - from.y)));
    }
    return best;
}
