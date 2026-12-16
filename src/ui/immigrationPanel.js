// Réglage de l'immigration (C12) : accueil ouvert/fermé et plafond de population.
// N'écrit que le réglage partagé `immigration {open, cap}` lu par MigrantSystem —
// jamais de composant de simulation.
export class ImmigrationPanel {
    constructor(element, immigration, maxPopulation) {
        this.element = element;
        this.immigration = immigration;
        this.maxPopulation = maxPopulation;
        this.element.addEventListener('input', (event) => {
            if (event.target.matches('input[data-setting="open"]')) {
                this.immigration.open = event.target.checked;
            } else if (event.target.matches('input[data-setting="cap"]')) {
                this.immigration.cap = Number(event.target.value);
            }
            this.renderCapValue();
        });
        this.refresh();
    }

    refresh() {
        this.element.innerHTML = `
            <label class="immigration-row">
                <input type="checkbox" data-setting="open"${this.immigration.open ? ' checked' : ''}>
                <span>Accueillir les migrants</span>
            </label>
            <label class="immigration-row">
                <span class="immigration-label">Population souhaitée</span>
                <input type="range" min="1" max="${this.maxPopulation}" step="1"
                    value="${this.immigration.cap}" data-setting="cap">
                <strong class="immigration-cap"></strong>
            </label>
        `;
        this.renderCapValue();
    }

    renderCapValue() {
        const output = this.element.querySelector('.immigration-cap');
        output.textContent = `${this.immigration.cap} nains`;
        this.element.querySelector('input[data-setting="cap"]').disabled = !this.immigration.open;
    }
}
