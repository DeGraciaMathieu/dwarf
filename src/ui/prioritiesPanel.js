import { PRIORITY_CATEGORIES, PRIORITY_MIN, PRIORITY_MAX } from '../systems/workPriorities.js';

// Gauges de priorité coloniale : un curseur par catégorie de labeur. La valeur n'est
// modifiée que par le joueur ; seul un chargement de partie la change de l'extérieur,
// d'où `refresh()` appelé après restauration.
export class PrioritiesPanel {
    constructor(element, priorities) {
        this.element = element;
        this.priorities = priorities;
        this.element.addEventListener('input', (event) => {
            const input = event.target.closest('input[data-category]');
            if (!input) {
                return;
            }
            this.priorities[input.dataset.category] = Number(input.value);
        });
        this.refresh();
    }

    refresh() {
        this.element.innerHTML = PRIORITY_CATEGORIES.map(({ key, label }) => `
            <div class="priority">
                <span class="priority-label">${label}</span>
                <input type="range" min="${PRIORITY_MIN}" max="${PRIORITY_MAX}" step="1"
                    value="${this.priorities[key]}" data-category="${key}">
            </div>
        `).join('');
    }
}
