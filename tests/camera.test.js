import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Camera, ZOOM_LEVELS } from '../src/ui/camera.js';

const camera = (viewWidth = 800, viewHeight = 500) => {
    const result = new Camera(80, 50, 20);
    result.resize(viewWidth, viewHeight);
    return result;
};

test('caméra : la vue ne sort jamais de la carte', () => {
    const view = camera();
    view.pan(-100, -100);
    assert.deepEqual([view.x, view.y], [0, 0]);
    view.pan(1000, 1000);
    assert.equal(view.x, 80 - view.viewTilesWide);
    assert.equal(view.y, 50 - view.viewTilesHigh);
    const range = view.visibleRange();
    assert.deepEqual([range.x1, range.y1], [79, 49]);
});

test('caméra : une carte plus petite que la vue est centrée', () => {
    const view = camera(4000, 3000);
    view.pan(30, 30);
    assert.ok(view.x < 0 && view.y < 0, 'marges égales de part et d autre');
    assert.equal(view.x, (80 - view.viewTilesWide) / 2);
    assert.deepEqual(view.visibleRange(), { x0: 0, y0: 0, x1: 79, y1: 49 });
});

test('caméra : le zoom garde la case sous le curseur', () => {
    const view = camera();
    view.centerOn(40, 25);
    const anchor = { x: 613, y: 141 };
    const before = view.screenToTile(anchor.x, anchor.y);
    assert.ok(view.zoomBy(1, anchor.x, anchor.y));
    assert.deepEqual(view.screenToTile(anchor.x, anchor.y), before);
    assert.ok(view.zoomBy(-1, anchor.x, anchor.y));
    assert.deepEqual(view.screenToTile(anchor.x, anchor.y), before);
});

test('caméra : le zoom est borné à ses niveaux', () => {
    const view = camera();
    for (let i = 0; i < 10; i++) {
        view.zoomBy(1);
    }
    assert.equal(view.scale, ZOOM_LEVELS.at(-1));
    assert.equal(view.zoomBy(1), false);
    for (let i = 0; i < 10; i++) {
        view.zoomBy(-1);
    }
    assert.equal(view.scale, ZOOM_LEVELS[0]);
});

test('caméra : centrer sur une case la place au milieu de l écran', () => {
    const view = camera();
    view.centerOn(30.5, 20.5);
    assert.deepEqual(view.screenToTile(400, 250), { x: 30, y: 20 });
});

test('caméra : un redimensionnement garde le même centre', () => {
    const view = camera();
    view.centerOn(30, 20);
    view.resize(600, 400);
    assert.deepEqual(view.center(), { x: 30, y: 20 });
});
