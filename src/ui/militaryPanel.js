// Panneau Militaire (J32) : la milice enrôlée et l'ordre « Au poste ». N'écrit que le
// réglage `military {soldiers, onDuty}` (intention du joueur) ; lit le monde pour les
// noms et l'aptitude de combat.
export class MilitaryPanel {
    constructor(element, world, military, barracks) {
        this.element = element;
        this.world = world;
        this.military = military;
        this.barracks = barracks;
        this.renderedHtml = '';
        element.addEventListener('input', (event) => {
            if (event.target.matches('input[data-on-duty]')) {
                this.military.onDuty = event.target.checked;
            }
        });
    }

    render() {
        const rows = this.military.soldiers.map((id) => {
            const name = this.world.getComponent(id, 'identity')?.name ?? 'Un nain';
            const level = this.world.getComponent(id, 'skills')?.combat ?? 0;
            const activity = this.world.getComponent(id, 'activity')?.type;
            const state = activity === 'fight' ? 'au combat' : activity === 'garrison' ? 'à la caserne' : 'en civil';
            return `<li><span>${name}</span><span class="military-meta">combat niv. ${level} · ${state}</span></li>`;
        }).join('');
        const noBarracks = this.barracks.list().length === 0;
        const html = `
            <label class="military-row">
                <input type="checkbox" data-on-duty${this.military.onDuty ? ' checked' : ''}>
                <span>Au poste (caserne et entraînement)</span>
            </label>
            ${this.military.onDuty && noBarracks ? '<p class="military-hint">Peignez une Caserne (Zones) pour que la milice s\'y rassemble.</p>' : ''}
            ${rows ? `<ul class="military-list">${rows}</ul>` : '<p class="military-hint">Aucun soldat. Enrôlez un nain depuis sa fiche.</p>'}
        `;
        if (html === this.renderedHtml) {
            return;
        }
        this.renderedHtml = html;
        this.element.innerHTML = html;
    }
}
