import { EVENTS } from '../events/events.js';
import { spawnFromDefinition } from '../core/spawn.js';

export function kill(world, eventBus, jobBoard, corpseDefinition, targetId, { cause, killerId } = {}) {
    const isDwarf = world.getComponent(targetId, 'worker') !== undefined;
    if (isDwarf) {
        const position = world.getComponent(targetId, 'position');
        const currentJob = world.getComponent(targetId, 'currentJob');
        if (currentJob) {
            jobBoard.release(currentJob.job);
        }
        const carrying = world.getComponent(targetId, 'carrying');
        if (carrying) {
            world.addComponent(carrying.itemId, 'position', { x: position.x, y: position.y });
        }
        const equipment = world.getComponent(targetId, 'equipment');
        if (equipment) {
            for (const itemId of [equipment.weapon, equipment.armor]) {
                if (itemId !== undefined && itemId !== null) {
                    world.addComponent(itemId, 'position', { x: position.x, y: position.y });
                }
            }
        }
        spawnFromDefinition(world, corpseDefinition, position);
        const identity = world.getComponent(targetId, 'identity');
        eventBus.emit(EVENTS.DWARF_DIED, {
            entityId: targetId,
            name: identity?.name ?? 'Un nain',
            x: position.x,
            y: position.y,
            cause,
        });
    } else if (world.getComponent(targetId, 'game')) {
        // gibier : il laisse sa carcasse (décrite dans sa propre définition de créature)
        const position = world.getComponent(targetId, 'position');
        const { carcass, label } = world.getComponent(targetId, 'game');
        if (position && carcass) {
            spawnFromDefinition(world, carcass, position);
        }
        eventBus.emit(EVENTS.ANIMAL_KILLED, {
            killerId,
            label: label ?? 'une bête',
        });
    } else {
        eventBus.emit(EVENTS.GOBLIN_SLAIN, { killerId });
    }
    world.destroyEntity(targetId);
}
