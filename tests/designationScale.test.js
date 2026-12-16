import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DesignationControl } from '../src/ui/designation.js';

for (const width of [320, 800, 1280]) {
    test(`désignation : la même case est ciblée sur une carte de ${width}px`, () => {
        const height = width * 25 / 40;
        const control = Object.create(DesignationControl.prototype);
        control.terrain = { width: 40, height: 25 };
        control.canvas = { getBoundingClientRect: () => ({ left: 120, top: 80, width, height }) };
        assert.deepEqual(control.tileAt({
            clientX: 120 + 17.5 * width / 40,
            clientY: 80 + 9.5 * height / 25,
        }), { x: 17, y: 9 });
        assert.equal(control.tileAt({ clientX: 119, clientY: 90 }), null);
        assert.equal(control.tileAt({ clientX: 120 + width, clientY: 90 }), null);
        assert.equal(control.tileAt({ clientX: 130, clientY: 80 + height }), null);
    });
}
