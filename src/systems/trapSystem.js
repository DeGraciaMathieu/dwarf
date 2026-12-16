import { EVENTS } from '../events/events.js';
import { kill } from './death.js';

const TRAP_DAMAGE = 12;

// Pièges à pointes (J32) : une tuile `trap` frappe le premier hostile qui s'y trouve
// après les déplacements du tick, puis se désarme (redevient du sol). Les nains et le
// gibier passent dessus sans dommage.
export class TrapSystem {
    constructor(terrain, jobBoard, corpseDefinition) {
        this.terrain = terrain;
        this.jobBoard = jobBoard;
        this.corpseDefinition = corpseDefinition;
    }

    update(world, eventBus) {
        for (const hostileId of world.query('hostile', 'position', 'health')) {
            const { x, y } = world.getComponent(hostileId, 'position');
            if (this.terrain.get(x, y) !== 'trap') {
                continue;
            }
            this.terrain.set(x, y, 'floor');
            const health = world.getComponent(hostileId, 'health');
            health.value -= TRAP_DAMAGE;
            const killed = health.value <= 0;
            eventBus.emit(EVENTS.TRAP_SPRUNG, { x, y, killed });
            if (killed) {
                kill(world, eventBus, this.jobBoard, this.corpseDefinition, hostileId, { cause: 'trap' });
            }
        }
    }
}
