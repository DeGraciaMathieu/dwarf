import { EVENTS } from '../events/events.js';
import { approach } from './jobMovement.js';
import { spawnFromDefinition } from '../core/spawn.js';
import { workEffort, gainExperience } from './workEffort.js';

const DIG_TICKS = 10;

export class DigSystem {
    // le butin d'une roche creusée est déclaré par sa tuile (`tiles.json` → `drop`)
    constructor(jobBoard, terrain, itemDefinitions) {
        this.jobBoard = jobBoard;
        this.terrain = terrain;
        this.itemDefinitions = itemDefinitions;
    }

    update(world, eventBus) {
        for (const entityId of world.query('currentJob', 'position')) {
            const currentJob = world.getComponent(entityId, 'currentJob');
            if (currentJob.job.type !== 'dig') {
                continue;
            }
            const { target } = currentJob.job;
            const status = approach(world, this.terrain, entityId, currentJob, target, 'adjacent');
            if (status === 'unreachable') {
                this.jobBoard.markUnreachable(currentJob.job);
                world.removeComponent(entityId, 'currentJob');
                continue;
            }
            if (status !== 'arrived') {
                continue;
            }
            currentJob.progress += workEffort(world, entityId, currentJob.job.type);
            gainExperience(world, entityId, currentJob.job.type);
            if (currentJob.progress >= DIG_TICKS) {
                const dug = this.terrain.get(target.x, target.y);
                this.terrain.set(target.x, target.y, 'floor');
                const drop = this.terrain.tileDefinitions[dug]?.drop;
                if (drop) {
                    spawnFromDefinition(world, this.itemDefinitions[drop], target);
                }
                this.jobBoard.complete(currentJob.job);
                this.jobBoard.resetUnreachable(target);
                world.removeComponent(entityId, 'currentJob');
                eventBus.emit(EVENTS.WALL_DUG, { entityId, x: target.x, y: target.y });
            }
        }
    }
}
