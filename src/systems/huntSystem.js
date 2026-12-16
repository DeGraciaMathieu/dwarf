import { EVENTS } from '../events/events.js';
import { approach } from './jobMovement.js';

// Chasse (G22). Trois volets, tous auto-réparables (recalculés à chaque tick) :
// 1. intention : tout gibier présent dans une zone de chasse reçoit un job `hunt`
//    (un seul par bête) ; un job non réclamé dont la bête a quitté la zone est retiré ;
// 2. exécution : le chasseur rejoint sa proie (qui bouge : chemin recalculé quand
//    elle se déplace) ; les coups sont portés par CombatSystem, qui lit le job ;
// 3. découpe : une carcasse au sol + une cuisine → un job de découpe (`butcher`).
export class HuntSystem {
    constructor(jobBoard, terrain, huntingGrounds) {
        this.jobBoard = jobBoard;
        this.terrain = terrain;
        this.huntingGrounds = huntingGrounds;
    }

    update(world) {
        this.syncHuntJobs(world);
        this.chase(world);
        this.postButcherJobs(world);
    }

    syncHuntJobs(world) {
        const hunted = new Set();
        for (const job of [...this.jobBoard.jobs]) {
            if (job.type !== 'hunt') {
                continue;
            }
            const position = world.getComponent(job.targetId, 'position');
            // proie disparue (abattue, tuée par autre chose) : le job n'a plus d'objet
            if (!position) {
                if (job.claimedBy === null) {
                    this.jobBoard.cancel(job);
                }
                continue;
            }
            if (job.claimedBy === null && !this.huntingGrounds.has(position.x, position.y)) {
                this.jobBoard.cancel(job);
                continue;
            }
            // proie jugée hors d'atteinte : on retente dès qu'elle a bougé
            if (job.unreachable && (job.target.x !== position.x || job.target.y !== position.y)) {
                job.unreachable = false;
            }
            // la cible d'un job suit la bête : c'est elle que l'affectation mesure
            job.target = { x: position.x, y: position.y };
            hunted.add(job.targetId);
        }
        for (const animalId of world.query('game', 'position')) {
            const position = world.getComponent(animalId, 'position');
            if (!hunted.has(animalId) && this.huntingGrounds.has(position.x, position.y)) {
                this.jobBoard.post({ type: 'hunt', targetId: animalId, target: { x: position.x, y: position.y } });
            }
        }
    }

    chase(world) {
        for (const hunterId of world.query('currentJob', 'position')) {
            const currentJob = world.getComponent(hunterId, 'currentJob');
            if (currentJob.job.type !== 'hunt') {
                continue;
            }
            const preyPosition = world.getComponent(currentJob.job.targetId, 'position');
            if (!preyPosition) {
                // la proie est tombée (sous nos coups ou d'autres) : chasse terminée
                this.jobBoard.complete(currentJob.job);
                world.removeComponent(hunterId, 'currentJob');
                continue;
            }
            if (currentJob.preyAt?.x !== preyPosition.x || currentJob.preyAt?.y !== preyPosition.y) {
                currentJob.path = null;
                currentJob.preyAt = { x: preyPosition.x, y: preyPosition.y };
            }
            const status = approach(world, this.terrain, hunterId, currentJob, preyPosition, 'adjacent');
            if (status === 'unreachable') {
                this.jobBoard.markUnreachable(currentJob.job);
                world.removeComponent(hunterId, 'currentJob');
            }
        }
    }

    postButcherJobs(world) {
        const kitchen = world.query('workshop', 'position').find(
            (id) => world.getComponent(id, 'workshop').type === 'kitchen'
        );
        if (kitchen === undefined) {
            return;
        }
        // au sol, en transport ou dans les bras d'un boucher : chaque carcasse a son job
        const carcasses = world.query('carcass').length;
        const pending = this.jobBoard.jobs.filter((job) => job.type === 'craft' && job.recipe === 'butcher').length;
        const target = world.getComponent(kitchen, 'position');
        for (let i = pending; i < carcasses; i++) {
            this.jobBoard.post({ type: 'craft', recipe: 'butcher', target: { x: target.x, y: target.y } });
        }
    }
}
