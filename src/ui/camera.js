// Caméra d'affichage : quelle portion de la carte est visible, à quel zoom.
// État purement visuel (jamais sauvegardé, aucune règle de jeu) ; toutes les
// coordonnées « écran » sont en pixels CSS relatifs au coin du canvas.
export const ZOOM_LEVELS = [0.5, 1, 1.5, 2];
const DEFAULT_ZOOM_INDEX = 1;

export class Camera {
    constructor(mapWidth, mapHeight, tileSize) {
        this.mapWidth = mapWidth;
        this.mapHeight = mapHeight;
        this.tileSize = tileSize;
        this.zoomIndex = DEFAULT_ZOOM_INDEX;
        this.viewWidth = mapWidth * tileSize;
        this.viewHeight = mapHeight * tileSize;
        // coin haut-gauche de la vue, en cases (fractionnaire)
        this.x = 0;
        this.y = 0;
    }

    get scale() {
        return ZOOM_LEVELS[this.zoomIndex];
    }

    // taille d'une case à l'écran, en pixels CSS
    get tilePixels() {
        return this.tileSize * this.scale;
    }

    // nombre de cases visibles en largeur/hauteur (fractionnaire)
    get viewTilesWide() {
        return this.viewWidth / this.tilePixels;
    }

    get viewTilesHigh() {
        return this.viewHeight / this.tilePixels;
    }

    // la carte change de taille (chargement d'une sauvegarde d'un autre format)
    setMapSize(mapWidth, mapHeight) {
        if (mapWidth === this.mapWidth && mapHeight === this.mapHeight) {
            return;
        }
        this.mapWidth = mapWidth;
        this.mapHeight = mapHeight;
        this.clamp();
    }

    resize(viewWidth, viewHeight) {
        const center = this.center();
        this.viewWidth = Math.max(1, viewWidth);
        this.viewHeight = Math.max(1, viewHeight);
        this.centerOn(center.x, center.y);
    }

    center() {
        return { x: this.x + this.viewTilesWide / 2, y: this.y + this.viewTilesHigh / 2 };
    }

    centerOn(tileX, tileY) {
        this.x = tileX - this.viewTilesWide / 2;
        this.y = tileY - this.viewTilesHigh / 2;
        this.clamp();
    }

    pan(dxTiles, dyTiles) {
        this.x += dxTiles;
        this.y += dyTiles;
        this.clamp();
    }

    panPixels(dxPixels, dyPixels) {
        this.pan(dxPixels / this.tilePixels, dyPixels / this.tilePixels);
    }

    // change de niveau de zoom en gardant fixe la case sous le point d'ancrage (écran)
    zoomBy(steps, anchorX = this.viewWidth / 2, anchorY = this.viewHeight / 2) {
        const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, this.zoomIndex + steps));
        if (next === this.zoomIndex) {
            return false;
        }
        const anchorTileX = this.x + anchorX / this.tilePixels;
        const anchorTileY = this.y + anchorY / this.tilePixels;
        this.zoomIndex = next;
        this.x = anchorTileX - anchorX / this.tilePixels;
        this.y = anchorTileY - anchorY / this.tilePixels;
        this.clamp();
        return true;
    }

    // la vue reste dans la carte ; une carte plus petite que la vue est centrée
    clamp() {
        this.x = clampAxis(this.x, this.mapWidth, this.viewTilesWide);
        this.y = clampAxis(this.y, this.mapHeight, this.viewTilesHigh);
    }

    screenToTile(screenX, screenY) {
        const x = Math.floor(this.x + screenX / this.tilePixels);
        const y = Math.floor(this.y + screenY / this.tilePixels);
        if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight) {
            return null;
        }
        return { x, y };
    }

    // cases au moins partiellement visibles (bornes incluses), rognées à la carte
    visibleRange() {
        return {
            x0: Math.max(0, Math.floor(this.x)),
            y0: Math.max(0, Math.floor(this.y)),
            x1: Math.min(this.mapWidth - 1, Math.ceil(this.x + this.viewTilesWide) - 1),
            y1: Math.min(this.mapHeight - 1, Math.ceil(this.y + this.viewTilesHigh) - 1),
        };
    }
}

function clampAxis(position, mapSize, viewSize) {
    if (viewSize >= mapSize) {
        return (mapSize - viewSize) / 2;
    }
    return Math.max(0, Math.min(mapSize - viewSize, position));
}
