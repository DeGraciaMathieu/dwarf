import { EVENTS } from '../events/events.js';

// Réglage militaire du joueur (J32) : le registre des soldats (ids de nains) et
// l'ordre « au poste ». Écrit par l'UI (fiche du nain, panneau Militaire), sauvegardé
// avec la partie, lu ici.
export function defaultMilitary() {
    return { soldiers: [], onDuty: false };
}

// Dérive chaque tick le marqueur `soldier {onDuty}` du registre : l'arbitre lit ce
// marqueur, jamais le registre. Auto-réparable : un soldat mort quitte le registre,
// un marqueur sans inscription disparaît. N'émet qu'aux transitions.
export class MilitarySystem {
    constructor(military, barracks) {
        this.military = military;
        this.barracks = barracks;
    }

    update(world, eventBus) {
        const alive = (id) => world.getComponent(id, 'worker') !== undefined;
        this.military.soldiers = [...new Set(this.military.soldiers)].filter(alive);
        const enrolled = new Set(this.military.soldiers);
        // au poste seulement si une caserne existe : sinon, rien où se rendre
        const onDuty = this.military.onDuty && this.barracks.list().length > 0;

        for (const id of world.query('soldier')) {
            if (!enrolled.has(id)) {
                world.removeComponent(id, 'soldier');
                if (alive(id)) {
                    eventBus.emit(EVENTS.SOLDIER_DISCHARGED, { entityId: id });
                }
            }
        }
        for (const id of enrolled) {
            const soldier = world.getComponent(id, 'soldier');
            if (soldier) {
                soldier.onDuty = onDuty;
            } else {
                world.addComponent(id, 'soldier', { onDuty });
                eventBus.emit(EVENTS.SOLDIER_ENLISTED, { entityId: id });
            }
        }
    }
}
