// Commandes de la caméra : clavier (flèches, ZQSD, WASD, +/−), molette (zoom ancré
// sur le curseur), glissé au clic droit ou au clic molette, boutons −/+/Recentrer.
// N'agit que sur la caméra (état d'affichage), jamais sur la simulation.
const KEY_PAN = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    a: [-1, 0], q: [-1, 0], d: [1, 0], w: [0, -1], z: [0, -1], s: [0, 1],
};
const PAN_STEP_TILES = 4;

export class CameraControls {
    constructor({ canvas, camera, buttons, colonyCenter }) {
        this.camera = camera;
        this.colonyCenter = colonyCenter;

        window.addEventListener('keydown', (event) => {
            if (event.target.closest?.('input, textarea, select') || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }
            const pan = KEY_PAN[event.key.length === 1 ? event.key.toLowerCase() : event.key];
            if (pan) {
                const step = event.shiftKey ? PAN_STEP_TILES * 3 : PAN_STEP_TILES;
                camera.pan(pan[0] * step, pan[1] * step);
                event.preventDefault();
            } else if (event.key === '+' || event.key === '=') {
                camera.zoomBy(1);
            } else if (event.key === '-') {
                camera.zoomBy(-1);
            } else if (event.key.toLowerCase() === 'c') {
                this.recenter();
            }
        });

        canvas.addEventListener('wheel', (event) => {
            event.preventDefault();
            const rect = canvas.getBoundingClientRect();
            camera.zoomBy(event.deltaY < 0 ? 1 : -1, event.clientX - rect.left, event.clientY - rect.top);
        }, { passive: false });

        // glissé de défilement : bouton droit (2) ou molette (1) ; le gauche désigne
        let panning = null;
        canvas.addEventListener('mousedown', (event) => {
            if (event.button === 1 || event.button === 2) {
                panning = { x: event.clientX, y: event.clientY };
                canvas.classList.add('panning');
                event.preventDefault();
            }
        });
        window.addEventListener('mousemove', (event) => {
            if (!panning) {
                return;
            }
            camera.panPixels(panning.x - event.clientX, panning.y - event.clientY);
            panning = { x: event.clientX, y: event.clientY };
        });
        window.addEventListener('mouseup', () => {
            panning = null;
            canvas.classList.remove('panning');
        });
        canvas.addEventListener('contextmenu', (event) => event.preventDefault());

        buttons.zoomIn?.addEventListener('click', () => camera.zoomBy(1));
        buttons.zoomOut?.addEventListener('click', () => camera.zoomBy(-1));
        buttons.recenter?.addEventListener('click', () => this.recenter());
    }

    recenter() {
        const center = this.colonyCenter();
        if (center) {
            this.camera.centerOn(center.x + 0.5, center.y + 0.5);
        }
    }
}
