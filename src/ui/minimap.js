// Mini-carte : toute la carte en petit (relief, nains, hostiles) et le cadre de la
// vue courante. Un clic ou un glissé recentre la caméra. Lecture seule du monde.
const TILE_COLORS = {
    floor: '#3a4b38',
    wall: '#6d7468',
    ore: '#c0902a',
    tree: '#2f5a2c',
    water: '#3d6f8f',
    ice: '#a8ccdf',
    door: '#a07040',
    bridge: '#a07040',
    trap: '#b0a080',
    gem: '#5ad0c0',
};
const DWARF_COLOR = '#f2d47c';
const HOSTILE_COLOR = '#e0483a';
const GAME_COLOR = '#c08a4a';
const VIEW_COLOR = '#f5e5b7';

export class Minimap {
    constructor(canvas, terrain, camera, pixelsPerTile = 2) {
        this.canvas = canvas;
        this.terrain = terrain;
        this.camera = camera;
        this.pixelsPerTile = pixelsPerTile;
        canvas.width = terrain.width * pixelsPerTile;
        canvas.height = terrain.height * pixelsPerTile;
        this.ctx = canvas.getContext('2d');
        this.layer = document.createElement('canvas');
        this.layer.width = canvas.width;
        this.layer.height = canvas.height;
        this.layerCtx = this.layer.getContext('2d');
        this.drawnTiles = null;

        let dragging = false;
        const recenter = (event) => {
            const rect = canvas.getBoundingClientRect();
            const x = ((event.clientX - rect.left) / rect.width) * terrain.width;
            const y = ((event.clientY - rect.top) / rect.height) * terrain.height;
            this.camera.centerOn(x, y);
        };
        canvas.addEventListener('pointerdown', (event) => {
            dragging = true;
            canvas.setPointerCapture?.(event.pointerId);
            recenter(event);
            event.preventDefault();
        });
        canvas.addEventListener('pointermove', (event) => {
            if (dragging) {
                recenter(event);
            }
        });
        canvas.addEventListener('pointerup', () => {
            dragging = false;
        });
    }

    setPalette(palette) {
        this.floorColor = palette?.minimap;
        this.drawnTiles = null;
    }

    refreshLayer() {
        const { terrain, pixelsPerTile, layerCtx } = this;
        if (this.layer.width !== terrain.width * pixelsPerTile || this.layer.height !== terrain.height * pixelsPerTile) {
            this.canvas.width = this.layer.width = terrain.width * pixelsPerTile;
            this.canvas.height = this.layer.height = terrain.height * pixelsPerTile;
            this.drawnTiles = null;
        }
        if (this.drawnTiles === null) {
            this.drawnTiles = Array.from({ length: terrain.height }, () => new Array(terrain.width).fill(null));
        }
        for (let y = 0; y < terrain.height; y++) {
            for (let x = 0; x < terrain.width; x++) {
                const kind = terrain.get(x, y);
                if (this.drawnTiles[y][x] !== kind) {
                    layerCtx.fillStyle = (kind === 'floor' && this.floorColor) || TILE_COLORS[kind] || '#3a4b38';
                    layerCtx.fillRect(x * pixelsPerTile, y * pixelsPerTile, pixelsPerTile, pixelsPerTile);
                    this.drawnTiles[y][x] = kind;
                }
            }
        }
    }

    render(world) {
        const { ctx, pixelsPerTile, camera } = this;
        // toute la carte déjà visible : la mini-carte n'apporte rien et masquerait un coin
        const fits = camera.viewTilesWide >= camera.mapWidth && camera.viewTilesHigh >= camera.mapHeight;
        this.canvas.hidden = fits;
        if (fits) {
            return;
        }
        this.refreshLayer();
        ctx.drawImage(this.layer, 0, 0);
        const dot = (entityId, color) => {
            const { x, y } = world.getComponent(entityId, 'position');
            ctx.fillStyle = color;
            ctx.fillRect(x * pixelsPerTile - 1, y * pixelsPerTile - 1, pixelsPerTile + 2, pixelsPerTile + 2);
        };
        for (const entityId of world.query('game', 'position')) {
            dot(entityId, GAME_COLOR);
        }
        for (const entityId of world.query('worker', 'position')) {
            dot(entityId, DWARF_COLOR);
        }
        for (const entityId of world.query('hostile', 'position')) {
            dot(entityId, HOSTILE_COLOR);
        }
        ctx.strokeStyle = VIEW_COLOR;
        ctx.lineWidth = 1;
        ctx.strokeRect(
            Math.round(camera.x * pixelsPerTile) + 0.5,
            Math.round(camera.y * pixelsPerTile) + 0.5,
            Math.round(camera.viewTilesWide * pixelsPerTile) - 1,
            Math.round(camera.viewTilesHigh * pixelsPerTile) - 1
        );
    }
}
