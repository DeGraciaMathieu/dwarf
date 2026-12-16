import { drawSprite, drawTerrain } from './pixelArt.js';

export class Renderer {
    constructor(canvas, terrain, jobBoard, stockpiles, farms, fishingSpots, graves, infirmary, bedrooms, tileSize, camera, huntingGrounds, barracks) {
        this.huntingGrounds = huntingGrounds;
        this.barracks = barracks;
        this.canvas = canvas;
        this.terrain = terrain;
        this.jobBoard = jobBoard;
        this.stockpiles = stockpiles;
        this.farms = farms;
        this.fishingSpots = fishingSpots;
        this.graves = graves;
        this.infirmary = infirmary;
        this.bedrooms = bedrooms;
        this.tileSize = tileSize;
        this.camera = camera;
        this.ctx = canvas.getContext('2d');
        // terrain pré-rendu hors écran : seules les cases modifiées sont redessinées
        this.terrainLayer = document.createElement('canvas');
        this.terrainLayer.width = terrain.width * tileSize;
        this.terrainLayer.height = terrain.height * tileSize;
        this.terrainCtx = this.terrainLayer.getContext('2d');
        this.drawnTiles = null;
        // le canvas épouse son cadre ; la caméra décide de ce qui y est visible
        const frame = canvas.parentElement;
        this.resizeObserver = new ResizeObserver(() => this.fitToFrame(frame));
        this.resizeObserver.observe(frame);
        this.fitToFrame(frame);
    }

    // le biome change la palette du sol : tout le calque est à redessiner
    setPalette(palette) {
        this.palette = palette;
        this.drawnTiles = null;
    }

    fitToFrame(frame) {
        const width = Math.max(1, Math.floor(frame.clientWidth));
        const height = Math.max(1, Math.floor(frame.clientHeight));
        // ratio entier : chaque pixel de sprite tombe sur des pixels physiques entiers
        this.pixelRatio = Math.max(1, Math.round(window.devicePixelRatio || 1));
        this.canvas.width = width * this.pixelRatio;
        this.canvas.height = height * this.pixelRatio;
        this.canvas.style.width = `${width}px`;
        this.canvas.style.height = `${height}px`;
        this.camera.resize(width, height);
    }

    // redessine dans le calque les cases dont le type a changé depuis l'image
    // précédente (creusées, bâties, gelées, ou toute la carte après un chargement)
    refreshTerrainLayer() {
        const { terrain, tileSize, terrainCtx } = this;
        // auto-réparation : une carte d'une autre taille (chargement) recrée le calque
        if (this.terrainLayer.width !== terrain.width * tileSize || this.terrainLayer.height !== terrain.height * tileSize) {
            this.terrainLayer.width = terrain.width * tileSize;
            this.terrainLayer.height = terrain.height * tileSize;
            this.drawnTiles = null;
        }
        this.camera.setMapSize(terrain.width, terrain.height);
        if (this.drawnTiles === null) {
            this.drawnTiles = Array.from({ length: terrain.height }, () => new Array(terrain.width).fill(null));
        }
        for (let y = 0; y < terrain.height; y++) {
            const drawnRow = this.drawnTiles[y];
            for (let x = 0; x < terrain.width; x++) {
                const kind = terrain.get(x, y);
                if (drawnRow[x] !== kind) {
                    drawTerrain(terrainCtx, kind, x, y, tileSize, this.palette);
                    drawnRow[x] = kind;
                }
            }
        }
    }

    render(world) {
        const { ctx, terrain, tileSize, camera } = this;
        this.refreshTerrainLayer();

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#0b1110';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        // transformation caméra : translation arrondie au pixel pour éviter les coutures
        const scale = this.pixelRatio * camera.scale;
        ctx.setTransform(
            scale,
            0,
            0,
            scale,
            Math.round(-camera.x * tileSize * scale),
            Math.round(-camera.y * tileSize * scale)
        );
        ctx.drawImage(this.terrainLayer, 0, 0);

        const range = camera.visibleRange();
        const visible = ({ x, y }) => x >= range.x0 && x <= range.x1 && y >= range.y0 && y <= range.y1;
        ctx.globalAlpha = 0.55;

        const stockpileColors = { food: '#3c2a16', materials: '#28321a', pantry: '#2e3410', trade: '#3e2a3c' };
        const zoneLayers = [
            [this.stockpiles, (kind) => stockpileColors[kind] ?? '#16283c'],
            [this.farms, () => '#2e2618'],
            [this.fishingSpots, () => '#144048'],
            [this.graves, () => '#2a2230'],
            [this.infirmary, () => '#3c1a1a'],
            [this.bedrooms, () => '#233042'],
            [this.huntingGrounds, () => '#3a3a14'],
            [this.barracks, () => '#40221c'],
        ];
        for (const [zone, color] of zoneLayers) {
            if (!zone) {
                continue;
            }
            for (const tile of zone.list()) {
                if (!visible(tile)) {
                    continue;
                }
                ctx.fillStyle = color(tile.kind);
                ctx.fillRect(tile.x * tileSize, tile.y * tileSize, tileSize, tileSize);
            }
        }

        ctx.globalAlpha = 1;
        ctx.font = `${tileSize - 4}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (const job of this.jobBoard.jobs) {
            const marked = job.ghost || job.type === 'dig' || job.type === 'chop';
            if (!marked || !visible(job.target)) {
                continue;
            }
            const { x, y } = job.target;
            if (job.ghost) {
                ctx.globalAlpha = 0.65;
                drawSprite(ctx, job.ghost, '#dcb27b', x * tileSize, y * tileSize, tileSize);
                ctx.globalAlpha = 1;
            }
            ctx.strokeStyle = (job.priority ?? 0) > 0 ? '#ef936d' : '#e6c47f';
            ctx.lineWidth = 1;
            ctx.strokeRect(x * tileSize + 0.5, y * tileSize + 0.5, tileSize - 1, tileSize - 1);
        }

        for (const entityId of world.query('position', 'renderable')) {
            const position = world.getComponent(entityId, 'position');
            if (!visible(position)) {
                continue;
            }
            const renderable = world.getComponent(entityId, 'renderable');
            drawSprite(ctx, renderable.glyph, renderable.color, position.x * tileSize, position.y * tileSize, tileSize);
        }

        ctx.font = `${Math.floor(tileSize / 2)}px monospace`;
        ctx.fillStyle = '#8ab4e8';
        for (const entityId of world.query('sleeping', 'position')) {
            const position = world.getComponent(entityId, 'position');
            ctx.fillText('z', (position.x + 1) * tileSize - 4, position.y * tileSize + 5);
        }
        ctx.font = `${tileSize - 4}px monospace`;

        this.drawWorkerStatus(world);
        this.drawDemolitionMarks();
    }

    drawDemolitionMarks() {
        const { ctx, tileSize } = this;
        ctx.fillStyle = '#e04040';
        for (const job of this.jobBoard.jobs) {
            if (job.type !== 'demolish') {
                continue;
            }
            ctx.fillText('×', job.target.x * tileSize + tileSize / 2, job.target.y * tileSize + tileSize / 2);
        }
    }

    // repères de danger au-dessus des nains, pour un coup d'œil sans sélection
    drawWorkerStatus(world) {
        const { tileSize } = this;
        for (const entityId of world.query('worker', 'position')) {
            const position = world.getComponent(entityId, 'position');
            const x = position.x * tileSize;
            const y = position.y * tileSize;
            this.drawHealthBar(world, entityId, x, y);
            this.drawMoraleDot(world, entityId, x, y);
            this.drawSoldierFlag(world, entityId, x, y);
            this.drawChiefCrown(world, entityId, x, y);
        }
    }

    drawHealthBar(world, entityId, x, y) {
        const health = world.getComponent(entityId, 'health');
        if (!health || health.value >= health.max) {
            return;
        }
        const { ctx, tileSize } = this;
        const width = tileSize - 4;
        const ratio = Math.max(0, health.value / health.max);
        ctx.fillStyle = '#000';
        ctx.fillRect(x + 2, y + 1, width, 3);
        ctx.fillStyle = ratio > 0.5 ? '#5ac05a' : ratio > 0.25 ? '#c0a030' : '#c05030';
        ctx.fillRect(x + 2, y + 1, width * ratio, 3);
    }

    // petite couronne dorée au-dessus du chef (J35)
    drawChiefCrown(world, entityId, x, y) {
        if (!world.getComponent(entityId, 'chief')) {
            return;
        }
        const { ctx } = this;
        ctx.fillStyle = '#f2c14e';
        ctx.fillRect(x + 6, y, 8, 2);
        ctx.fillRect(x + 6, y - 2, 2, 2);
        ctx.fillRect(x + 9, y - 2, 2, 2);
        ctx.fillRect(x + 12, y - 2, 2, 2);
    }

    // fanion rouge au-dessus d'un soldat (J32)
    drawSoldierFlag(world, entityId, x, y) {
        if (!world.getComponent(entityId, 'soldier')) {
            return;
        }
        const { ctx, tileSize } = this;
        ctx.fillStyle = '#5a4a3a';
        ctx.fillRect(x + tileSize - 5, y + 1, 1, 7);
        ctx.fillStyle = '#d04a3a';
        ctx.fillRect(x + tileSize - 4, y + 1, 4, 3);
    }

    drawMoraleDot(world, entityId, x, y) {
        const morale = world.getComponent(entityId, 'morale');
        const tantruming = world.getComponent(entityId, 'tantruming');
        if (!tantruming && !(morale && morale.value <= morale.low)) {
            return;
        }
        const { ctx } = this;
        ctx.fillStyle = tantruming ? '#e04040' : '#d0a030';
        ctx.beginPath();
        ctx.arc(x + 5, y + 8, 3, 0, Math.PI * 2);
        ctx.fill();
    }
}
