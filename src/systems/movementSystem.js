export class MovementSystem {
    constructor(terrain, random = Math.random) {
        this.terrain = terrain;
        this.random = random;
    }

    update(world) {
        for (const entityId of world.query('position', 'wander')) {
            const activity = world.getComponent(entityId, 'activity');
            if (activity && activity.type !== 'wander') {
                continue;
            }
            const position = world.getComponent(entityId, 'position');
            const hostile = world.getComponent(entityId, 'hostile') !== undefined;
            const dx = Math.floor(this.random() * 3) - 1;
            const dy = Math.floor(this.random() * 3) - 1;
            if (this.terrain.isWalkable(position.x + dx, position.y + dy, { hostile })) {
                position.x += dx;
                position.y += dy;
            }
        }
    }
}
