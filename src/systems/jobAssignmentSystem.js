import { jobBias } from './workPriorities.js';

export class JobAssignmentSystem {
    constructor(jobBoard, priorities = null) {
        this.jobBoard = jobBoard;
        this.priorities = priorities;
    }

    update(world) {
        const bias = this.priorities ? (job) => jobBias(this.priorities, job) : undefined;
        for (const entityId of world.query('worker', 'position')) {
            const activity = world.getComponent(entityId, 'activity');
            const currentJob = world.getComponent(entityId, 'currentJob');
            const working = activity?.type === 'work';
            if (currentJob && !working) {
                this.jobBoard.release(currentJob.job);
                world.removeComponent(entityId, 'currentJob');
                continue;
            }
            if (!currentJob && working) {
                const position = world.getComponent(entityId, 'position');
                const job = this.jobBoard.claim(entityId, position, bias);
                if (job) {
                    world.addComponent(entityId, 'currentJob', { job, path: null, progress: 0 });
                }
            }
        }
    }
}
