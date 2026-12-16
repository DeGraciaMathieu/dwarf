import { approach } from './jobMovement.js';
import { gainExperience } from './workEffort.js';

// Garnison (J32) : exécutant de l'activité `garrison` (décidée par l'arbitre pour un
// soldat au poste). Le soldat rejoint une case libre de la caserne puis s'y entraîne :
// chaque tick passé sur place rapporte de l'expérience de combat (J33). Le trajet est
// un composant volatil `garrisonRoute` (purgé à la sauvegarde, reconstruit au besoin).
export class GarrisonSystem {
    constructor(terrain, barracks) {
        this.terrain = terrain;
        this.barracks = barracks;
    }

    update(world) {
        const claimed = new Set();
        for (const id of world.query('soldier', 'position')) {
            const activity = world.getComponent(id, 'activity');
            if (activity?.type !== 'garrison') {
                world.removeComponent(id, 'garrisonRoute');
                continue;
            }
            let route = world.getComponent(id, 'garrisonRoute');
            if (!route || !this.barracks.has(route.destination.x, route.destination.y) || claimed.has(key(route.destination))) {
                const destination = this.freeTile(world, id, claimed);
                if (!destination) {
                    continue;
                }
                route = { destination, path: null };
                world.addComponent(id, 'garrisonRoute', route);
            }
            claimed.add(key(route.destination));
            const status = approach(world, this.terrain, id, route, route.destination, 'onto');
            if (status === 'arrived') {
                gainExperience(world, id, 'train');
            } else if (status === 'unreachable') {
                world.removeComponent(id, 'garrisonRoute');
            }
        }
    }

    // case de caserne la plus proche, non déjà visée par un autre soldat
    freeTile(world, id, claimed) {
        const position = world.getComponent(id, 'position');
        let best = null;
        let bestDistance = Infinity;
        for (const tile of this.barracks.list()) {
            if (claimed.has(key(tile)) || !this.terrain.isWalkable(tile.x, tile.y)) {
                continue;
            }
            const distance = Math.max(Math.abs(tile.x - position.x), Math.abs(tile.y - position.y));
            if (distance < bestDistance) {
                bestDistance = distance;
                best = { x: tile.x, y: tile.y };
            }
        }
        return best;
    }
}

const key = ({ x, y }) => `${x},${y}`;
