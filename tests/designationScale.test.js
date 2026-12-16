import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DesignationControl } from '../src/ui/designation.js';
import { Camera } from '../src/ui/camera.js';

// contrôle de désignation minimal : seule la conversion pointeur → case est testée
function controlFor(width, height, { zoomSteps = 0, centerOn = null } = {}) {
    const camera = new Camera(80, 50, 20);
    camera.resize(width, height);
    camera.zoomBy(zoomSteps);
    if (centerOn) {
        camera.centerOn(centerOn.x, centerOn.y);
    }
    const control = Object.create(DesignationControl.prototype);
    control.camera = camera;
    control.canvas = { getBoundingClientRect: () => ({ left: 120, top: 80, width, height }) };
    return { control, camera };
}

for (const width of [320, 800, 1280]) {
    test(`désignation : la case visée suit la caméra sur un affichage de ${width}px`, () => {
        const height = Math.round(width * 5 / 8);
        const { control, camera } = controlFor(width, height, { centerOn: { x: 40, y: 25 } });
        // le centre de l'écran vise la case au centre de la vue
        const center = control.tileAt({ clientX: 120 + width / 2, clientY: 80 + height / 2 });
        assert.deepEqual(center, { x: 40, y: 25 });
        // une case plus à droite à l'écran = une case plus à droite sur la carte
        const right = control.tileAt({ clientX: 120 + width / 2 + camera.tilePixels, clientY: 80 + height / 2 });
        assert.deepEqual(right, { x: 41, y: 25 });
        // hors du canvas : rien
        assert.equal(control.tileAt({ clientX: 119, clientY: 90 }), null);
        assert.equal(control.tileAt({ clientX: 120 + width, clientY: 90 }), null);
        assert.equal(control.tileAt({ clientX: 130, clientY: 80 + height }), null);
    });
}

test('désignation : zoomé, un même déplacement à l écran couvre moins de cases', () => {
    const { control: near } = controlFor(800, 500, { zoomSteps: 2, centerOn: { x: 40, y: 25 } });
    const { control: far } = controlFor(800, 500, { zoomSteps: -1, centerOn: { x: 40, y: 25 } });
    const span = (control) =>
        control.tileAt({ clientX: 120 + 700, clientY: 300 }).x - control.tileAt({ clientX: 120 + 100, clientY: 300 }).x;
    assert.ok(span(near) < span(far));
});
