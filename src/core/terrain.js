export class Terrain {
    constructor(width, height, tiles, tileDefinitions) {
        this.width = width;
        this.height = height;
        this.tiles = tiles;
        this.tileDefinitions = tileDefinitions;
    }

    get(x, y) {
        return this.tiles[y][x];
    }

    set(x, y, type) {
        this.tiles[y][x] = type;
    }

    isWalkable(x, y, { hostile = false } = {}) {
        if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
            return false;
        }
        const tile = this.tileDefinitions[this.get(x, y)];
        if (hostile && tile.blocksHostiles) {
            return false;
        }
        return tile.walkable;
    }
}

// paramètres de génération par défaut (vallée tempérée) ; un biome n'en surcharge
// qu'une partie (`src/data/biomes.json` → `generation`)
export const DEFAULT_GENERATION = {
    mountainMinRatio: 0.5,
    mountainMaxRatio: 0.75,
    mountainStartRatio: 0.6,
    outcropDensity: 1 / 130,
    outcropFill: 0.7,
    groveDensity: 1 / 110,
    groveFill: 0.55,
    veinDensity: 1 / 200,
    veinFill: 0.6,
    gemDensity: 0,
    gemFill: 0.5,
    lakeDensity: 1 / 450,
    lakeFill: 0.8,
    riverStartRatio: 0.25,
    riverWidth: 2,
};
// les gemmes se cachent au cœur de la montagne, loin du flanc
const GEM_DEPTH = 5;
const CAVE_DENSITY = 1 / 300;
const CAVE_FILL = 0.75;
const CAVE_MIN_RADIUS = 1;
const CAVE_MAX_RADIUS = 2;
const FORD_COUNT = 2;

const GENERATION_ATTEMPTS = 20;
const MIN_CONNECTIVITY = 0.8;

// RNG et paramètres de la génération en cours : posés le temps d'un appel à
// `generateTerrain` (évite de les faire transiter par chaque fonction de creusement)
let rng = Math.random;
let gen = DEFAULT_GENERATION;

export function generateTerrain(width, height, tileDefinitions, random = Math.random, generation = {}) {
    const previous = { rng, gen };
    rng = random;
    gen = { ...DEFAULT_GENERATION, ...generation };
    try {
        return generate(width, height, tileDefinitions);
    } finally {
        ({ rng, gen } = previous);
    }
}

function generate(width, height, tileDefinitions) {
    let terrain;
    let boundary;
    for (let attempt = 0; attempt < GENERATION_ATTEMPTS; attempt++) {
        ({ terrain, boundary } = generateCandidate(width, height, tileDefinitions));
        if (isPlayable(terrain)) {
            break;
        }
    }
    // Grottes et couloirs creusés APRÈS la validation de jouabilité : gardés à distance
    // du plateau (marge de roche), ils restent scellés — à découvrir au pic — et ne
    // peuvent donc pas fragmenter la surface ni faire échouer le test de connectivité.
    carveCaves(terrain, boundary);
    return terrain;
}

function isPlayable(terrain) {
    let floors = 0;
    for (let y = 0; y < terrain.height; y++) {
        for (let x = 0; x < terrain.width; x++) {
            if (terrain.get(x, y) === 'floor') {
                floors++;
            }
        }
    }
    const region = largestWalkableRegion(terrain);
    if (region.length / floors < MIN_CONNECTIVITY) {
        return false;
    }
    const regionSet = new Set(region.map((tile) => tile.y * terrain.width + tile.x));
    // boire est vital : la grande région doit toucher l'eau quelque part
    const drinkable = region.some(({ x, y }) => touchesTile(terrain, x, y, 'water'));
    if (!drinkable) {
        return false;
    }
    for (let y = 1; y < terrain.height - 1; y++) {
        for (let x = Math.floor(terrain.width / 2); x < terrain.width - 1; x++) {
            if (terrain.get(x, y) !== 'wall') {
                continue;
            }
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (regionSet.has((y + dy) * terrain.width + (x + dx))) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

function touchesTile(terrain, x, y, type) {
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            const inBounds = nx >= 0 && nx < terrain.width && ny >= 0 && ny < terrain.height;
            if (inBounds && (dx !== 0 || dy !== 0) && terrain.get(nx, ny) === type) {
                return true;
            }
        }
    }
    return false;
}

function generateCandidate(width, height, tileDefinitions) {
    const boundary = mountainBoundary(width, height);
    const tiles = Array.from({ length: height }, (_, y) =>
        Array.from({ length: width }, (_, x) => (x >= boundary[y] ? 'wall' : 'floor'))
    );

    const riverColumns = carveRiver(tiles, width, height, boundary);
    scatterPatches(tiles, width, height, boundary, {
        count: Math.max(1, Math.floor(width * height * gen.lakeDensity)),
        minRadius: 1,
        maxRadius: 2,
        fill: gen.lakeFill,
        type: 'water',
    });
    scatterPatches(tiles, width, height, boundary, {
        count: Math.floor(width * height * gen.outcropDensity),
        minRadius: 1,
        maxRadius: 2,
        fill: gen.outcropFill,
        type: 'wall',
    });
    scatterPatches(tiles, width, height, boundary, {
        count: Math.floor(width * height * gen.groveDensity),
        minRadius: 1,
        maxRadius: 2,
        fill: gen.groveFill,
        type: 'tree',
    });
    scatterVeins(tiles, width, height, boundary, {
        count: Math.floor(width * height * gen.veinDensity),
        minRadius: 1,
        maxRadius: 2,
        fill: gen.veinFill,
    });
    scatterVeins(tiles, width, height, boundary, {
        count: Math.floor(width * height * gen.gemDensity),
        minRadius: 0,
        maxRadius: 1,
        fill: gen.gemFill,
        type: 'gem',
        depth: GEM_DEPTH,
    });
    carveFords(tiles, width, height, riverColumns);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
                tiles[y][x] = 'wall';
            }
        }
    }

    return { terrain: new Terrain(width, height, tiles, tileDefinitions), boundary };
}

function carveRiver(tiles, width, height, boundary) {
    const columns = [];
    let x = Math.floor(width * gen.riverStartRatio);
    for (let y = 0; y < height; y++) {
        x = Math.max(2, Math.min(boundary[y] - gen.riverWidth - 2, x + Math.floor(rng() * 3) - 1));
        columns.push(x);
        for (let dx = 0; dx < gen.riverWidth; dx++) {
            tiles[y][x + dx] = 'water';
        }
    }
    return columns;
}

// Percés en dernier : rien (lac, bosquet, rocher) ne doit pouvoir sceller un gué.
function carveFords(tiles, width, height, riverColumns) {
    for (let i = 1; i <= FORD_COUNT; i++) {
        const y = Math.max(
            1,
            Math.min(height - 2, Math.floor((height * i) / (FORD_COUNT + 1)))
        );
        for (let dx = -1; dx <= gen.riverWidth; dx++) {
            const x = riverColumns[y] + dx;
            if (x > 0 && x < width - 1) {
                tiles[y][x] = 'floor';
            }
        }
    }
}

function mountainBoundary(width, height) {
    const min = Math.floor(width * gen.mountainMinRatio);
    const max = Math.floor(width * gen.mountainMaxRatio);
    let x = Math.floor(width * gen.mountainStartRatio);
    const boundary = [];
    for (let y = 0; y < height; y++) {
        boundary.push(x);
        x = Math.max(min, Math.min(max, x + Math.floor(rng() * 3) - 1));
    }
    return boundary;
}

function scatterPatches(tiles, width, height, boundary, { count, minRadius, maxRadius, fill, type }) {
    for (let i = 0; i < count; i++) {
        const cy = 1 + Math.floor(rng() * (height - 2));
        const plainWidth = boundary[cy] - 2;
        if (plainWidth < 1) {
            continue;
        }
        const cx = 1 + Math.floor(rng() * plainWidth);
        const radius = minRadius + Math.floor(rng() * (maxRadius - minRadius + 1));
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const x = cx + dx;
                const y = cy + dy;
                const inPlain = x > 0 && y > 0 && y < height - 1 && x < boundary[y];
                if (inPlain && tiles[y][x] === 'floor' && rng() < fill) {
                    tiles[y][x] = type;
                }
            }
        }
    }
}

// Veines de minerai : des amas d'ore incrustés dans la montagne (wall → ore),
// atteignables en creusant. Symétrique de scatterPatches mais côté montagne.
function scatterVeins(tiles, width, height, boundary, { count, minRadius, maxRadius, fill, type = 'ore', depth = 0 }) {
    for (let i = 0; i < count; i++) {
        const cy = 1 + Math.floor(rng() * (height - 2));
        const mountainWidth = width - 1 - boundary[cy] - depth;
        if (mountainWidth < 1) {
            continue;
        }
        const cx = boundary[cy] + depth + Math.floor(rng() * mountainWidth);
        const radius = minRadius + Math.floor(rng() * (maxRadius - minRadius + 1));
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const x = cx + dx;
                const y = cy + dy;
                const inMountain =
                    x > 0 && x < width - 1 && y > 0 && y < height - 1 && x >= boundary[y] + depth;
                if (inMountain && tiles[y][x] === 'wall' && rng() < fill) {
                    tiles[y][x] = type;
                }
            }
        }
    }
}

// Grottes : des poches de sol creusées dans la roche (wall → floor), reliées entre
// elles par des couloirs sinueux. Une marge de roche les sépare du plateau : elles
// restent scellées, à mettre au jour au pic. Le centre est toujours percé (une grotte
// existe à coup sûr), le reste au hasard pour un contour irrégulier.
function carveCaves(terrain, boundary) {
    const { width, height } = terrain;
    const count = Math.max(1, Math.floor(width * height * CAVE_DENSITY));
    const centers = [];
    for (let i = 0; i < count; i++) {
        const cy = 1 + Math.floor(rng() * (height - 2));
        // marge = rayon + ondulation possible de la frontière sur les lignes du blob
        // (±1/ligne) + 1 mur : garantit que la grotte reste scellée, pas seulement sur
        // la ligne du centre
        const minX = boundary[cy] + CAVE_MAX_RADIUS + 3;
        const space = width - 2 - minX;
        if (space < 1) {
            continue;
        }
        const cx = minX + Math.floor(rng() * space);
        const radius = CAVE_MIN_RADIUS + Math.floor(rng() * (CAVE_MAX_RADIUS - CAVE_MIN_RADIUS + 1));
        carvePocket(terrain, boundary, cx, cy, radius);
        centers.push({ x: cx, y: cy });
    }
    for (let i = 1; i < centers.length; i++) {
        carveTunnel(terrain, boundary, centers[i - 1], centers[i]);
    }
    return centers;
}

function carvePocket(terrain, boundary, cx, cy, radius) {
    const { width, height } = terrain;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            const inMountain =
                x > 0 && x < width - 1 && y > 0 && y < height - 1 && x >= boundary[y];
            if (!inMountain) {
                continue;
            }
            // le centre est toujours percé (une grotte existe à coup sûr, même sur une
            // veine) ; le reste, la roche seulement, au hasard pour un contour irrégulier
            const isCenter = dx === 0 && dy === 0;
            if (isCenter) {
                terrain.set(x, y, 'floor');
            } else if (terrain.get(x, y) === 'wall' && rng() < CAVE_FILL) {
                terrain.set(x, y, 'floor');
            }
        }
    }
}

// Couloir 1-case entre deux grottes : marche biaisée vers la cible, axe tiré au hasard
// → tracé sinueux. Ne perce que la roche côté montagne (jamais le plateau).
function carveTunnel(terrain, boundary, from, to) {
    const { width, height } = terrain;
    let { x, y } = from;
    let guard = 0;
    while ((x !== to.x || y !== to.y) && guard++ < width * height) {
        if (x !== to.x && (y === to.y || rng() < 0.5)) {
            x += Math.sign(to.x - x);
        } else if (y !== to.y) {
            y += Math.sign(to.y - y);
        }
        const inMountain =
            x > 0 && x < width - 1 && y > 0 && y < height - 1 && x >= boundary[y];
        if (inMountain && terrain.get(x, y) === 'wall') {
            terrain.set(x, y, 'floor');
        }
    }
}

const EDGE_MARGIN = 3;

export function randomEdgeTile(terrain, movement = {}, random = Math.random) {
    const candidates = [];
    for (let y = 0; y < terrain.height; y++) {
        for (let x = 0; x < terrain.width; x++) {
            const nearEdge =
                x < EDGE_MARGIN ||
                y < EDGE_MARGIN ||
                x >= terrain.width - EDGE_MARGIN ||
                y >= terrain.height - EDGE_MARGIN;
            if (nearEdge && terrain.isWalkable(x, y, movement)) {
                candidates.push({ x, y });
            }
        }
    }
    if (candidates.length === 0) {
        return null;
    }
    return candidates[Math.floor(random() * candidates.length)];
}

export function largestWalkableRegion(terrain) {
    const visited = new Set();
    let largest = [];
    for (let y = 0; y < terrain.height; y++) {
        for (let x = 0; x < terrain.width; x++) {
            if (visited.has(y * terrain.width + x) || !terrain.isWalkable(x, y)) {
                continue;
            }
            const region = floodFill(terrain, x, y, visited);
            if (region.length > largest.length) {
                largest = region;
            }
        }
    }
    return largest;
}

function floodFill(terrain, startX, startY, visited) {
    const region = [];
    const stack = [{ x: startX, y: startY }];
    visited.add(startY * terrain.width + startX);
    while (stack.length > 0) {
        const { x, y } = stack.pop();
        region.push({ x, y });
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                const key = ny * terrain.width + nx;
                if (!visited.has(key) && terrain.isWalkable(nx, ny)) {
                    visited.add(key);
                    stack.push({ x: nx, y: ny });
                }
            }
        }
    }
    return region;
}
