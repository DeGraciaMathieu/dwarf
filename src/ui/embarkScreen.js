// Surcouche de préparation : collecte le profil et la difficulté choisis, puis
// se retire. La graine (facultative) rend la partie reproductible : vide, une
// graine aléatoire est tirée et affichée en jeu pour pouvoir la rejouer. Ne construit rien elle-même — elle retourne une configuration que
// main.js utilise pour bâtir le monde (règle « ui/ n'exprime que des intentions »).
export class EmbarkScreen {
    constructor(element, data, biomes = {}) {
        this.element = element;
        this.data = data;
        // « Au hasard » d'abord (choix par défaut), puis les biomes déclarés en données
        this.biomes = [
            { id: 'random', label: 'Au hasard', description: 'Le relief est tiré au sort avec la carte.', default: true },
            ...Object.entries(biomes).map(([id, biome]) => ({ id, label: biome.label, description: biome.description })),
        ];
    }

    choose() {
        this.render();
        this.element.classList.add('visible');
        return new Promise((resolve) => {
            this.element.querySelector('#embark-start').addEventListener('click', () => {
                const profileId = this.selected('profile');
                const difficultyId = this.selected('difficulty');
                const seed = this.element.querySelector('#embark-seed').value.trim();
                const config = {
                    seed,
                    biome: this.selected('biome'),
                    profile: this.data.profiles.find((profile) => profile.id === profileId),
                    difficulty: this.data.difficulties.find((difficulty) => difficulty.id === difficultyId),
                };
                this.element.classList.remove('visible');
                this.element.innerHTML = '';
                resolve(config);
            });
        });
    }

    selected(group) {
        return this.element.querySelector(`input[name="${group}"]:checked`).value;
    }

    render() {
        this.element.innerHTML = `
            <div class="embark-panel">
                <h1>Fonder une colonie</h1>
                <section>
                    <h2>Profil de départ</h2>
                    ${this.data.profiles.map((profile) => this.option('profile', profile)).join('')}
                </section>
                <section>
                    <h2>Difficulté</h2>
                    ${this.data.difficulties.map((difficulty) => this.option('difficulty', difficulty)).join('')}
                </section>
                <section>
                    <h2>Biome</h2>
                    ${this.biomes.map((biome) => this.option('biome', biome)).join('')}
                </section>
                <section>
                    <h2>Graine de la carte</h2>
                    <input id="embark-seed" class="embark-seed" type="text" maxlength="32"
                        placeholder="Laisser vide pour une carte au hasard" autocomplete="off">
                </section>
                <button id="embark-start">Fonder la colonie</button>
            </div>
        `;
    }

    option(group, choice) {
        const checked = choice.default ? ' checked' : '';
        return `
            <label class="embark-option">
                <input type="radio" name="${group}" value="${choice.id}"${checked}>
                <span class="embark-option-label">${choice.label}</span>
                <span class="embark-option-desc">${choice.description}</span>
            </label>
        `;
    }
}
