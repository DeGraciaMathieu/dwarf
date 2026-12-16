import { EVENTS } from '../events/events.js';
import { findPath } from '../core/pathfinding.js';
import { RIVAL_THRESHOLD } from './socializeSystem.js';
// une rixe au poing sonne mais ne blesse jamais gravement : la santé s'arrête là
// (juste au-dessus du seuil de blessure grave de combatSystem)
export const KNOCKOUT_HEALTH = 9;

// un nain « sonné » (santé au plancher d'une rixe) ou à terre n'est plus une cible
const isDown = (world, id) =>
    world.getComponent(id, 'injury') !== undefined ||
    (world.getComponent(id, 'health')?.value ?? 0) <= KNOCKOUT_HEALTH;

// cible de rixe : la victime ne rend les coups qu'à son agresseur ; l'ivrogne s'en
// prend de préférence à un rival proche, à défaut au nain le plus proche. Lu par
// BrawlSystem (déplacement) et CombatSystem (coups) pour qu'ils visent le même nain.
export function brawlTarget(world, entityId) {
    const provoked = world.getComponent(entityId, 'provoked');
    if (provoked) {
        return world.getComponent(provoked.by, 'position') && !isDown(world, provoked.by) ? provoked.by : null;
    }
    return nearestWorker(world, entityId, true) ?? nearestWorker(world, entityId, false);
}

function nearestWorker(world, entityId, rivalsOnly) {
    const position = world.getComponent(entityId, 'position');
    const relationships = world.getComponent(entityId, 'relationships');
    let nearest = null;
    let nearestDistance = Infinity;
    for (const otherId of world.query('worker', 'position')) {
        if (otherId === entityId || isDown(world, otherId)) {
            continue;
        }
        if (rivalsOnly && (relationships?.affinities[otherId] ?? 0) > -RIVAL_THRESHOLD) {
            continue;
        }
        const other = world.getComponent(otherId, 'position');
        const distance = Math.max(Math.abs(other.x - position.x), Math.abs(other.y - position.y));
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = otherId;
        }
    }
    return nearest;
}

// exécutant de l'activité 'brawl' : le nain rejoint son rival au corps à corps
// (les coups eux-mêmes sont portés par combatSystem, à mains nues). Gère aussi la
// décroissance de la provocation (état volatil auto-réparable).
export class BrawlSystem {
    constructor(terrain) {
        this.terrain = terrain;
    }

    update(world, eventBus) {
        for (const entityId of world.query('provoked')) {
            const provoked = world.getComponent(entityId, 'provoked');
            provoked.ttl--;
            if (provoked.ttl <= 0 || !world.getComponent(provoked.by, 'position')) {
                world.removeComponent(entityId, 'provoked');
            }
        }

        for (const entityId of world.query('activity', 'worker')) {
            const activity = world.getComponent(entityId, 'activity');
            const brawling = world.getComponent(entityId, 'brawling');
            if (activity.type !== 'brawl') {
                if (brawling) {
                    world.removeComponent(entityId, 'brawling');
                }
                continue;
            }
            if (!brawling) {
                world.addComponent(entityId, 'brawling', {});
                eventBus.emit(EVENTS.DWARF_BRAWLED, { entityId });
            }
            this.approachRival(world, entityId);
        }
    }

    approachRival(world, entityId) {
        const rivalId = brawlTarget(world, entityId);
        if (rivalId === null) {
            return;
        }
        const position = world.getComponent(entityId, 'position');
        const rivalPosition = world.getComponent(rivalId, 'position');
        const distance = Math.max(
            Math.abs(rivalPosition.x - position.x),
            Math.abs(rivalPosition.y - position.y)
        );
        if (distance <= 1) {
            return;
        }
        const path = findPath(this.terrain, position, rivalPosition);
        if (path && path.length > 1) {
            position.x = path[0].x;
            position.y = path[0].y;
        }
    }
}
