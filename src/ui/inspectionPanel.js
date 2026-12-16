import { FRIEND_THRESHOLD, RIVAL_THRESHOLD } from '../systems/socializeSystem.js';
import { roomQuality } from '../systems/sleepSystem.js';
import { THOUGHT_LABELS } from '../systems/moraleSystem.js';
import { progressToNextLevel, SKILL_TITLES } from '../systems/workEffort.js';
import { ILLNESSES } from '../systems/conditionSystem.js';

const ACTIVITY_LABELS = {
    fight: 'Combat !',
    flee: 'Fuit !',
    hold: 'Aux aguets',
    tantrum: 'Rage !',
    eat: 'Va manger',
    drink: 'Va boire',
    sleep: 'Dort',
    socialize: 'Discute',
    rescue: 'Secourt un blessé',
    heal: 'Soigne un blessé',
    incapacitated: 'À terre, blessé',
    garrison: 'À la caserne',
    work: 'Travaille',
    wander: 'Oisif',
};

const JOB_LABELS = {
    dig: 'creuse un mur',
    chop: 'abat un arbre',
    haul: 'transporte un objet',
    plant: 'sème',
    harvest: 'récolte',
    build: 'bâtit un mur',
    craft: "travaille à l'atelier",
    fish: 'pêche',
    equip: "s'équipe",
    bury: 'enterre un corps',
    hunt: 'chasse',
};

const SKILL_LABELS = {
    mining: 'Minage',
    woodcutting: 'Bûcheronnage',
    crafting: 'Artisanat',
    building: 'Construction',
    farming: 'Agriculture',
    fishing: 'Pêche',
    combat: 'Combat',
};

// nom d'un équipement d'après son glyphe (les items ne portent pas de nom)
const EQUIPMENT_LABELS = {
    '/': 'épée',
    'γ': 'hache',
    '↑': 'lance',
    '[': 'cotte de mailles',
    ']': 'cotte de plates',
    ')': 'bouclier',
    '{': 'armure de cuir',
};

export class InspectionPanel {
    constructor(element, world, bedrooms, military = null) {
        this.element = element;
        this.world = world;
        this.bedrooms = bedrooms;
        this.military = military;
        this.selectedId = null;
        // le panneau est régénéré à chaque image : `pointerdown` (et non `click`) pour
        // qu'un bouton remplacé entre l'appui et le relâché réagisse quand même.
        // N'écrit que le registre militaire (intention du joueur), jamais un composant.
        if (!military) {
            return;
        }
        element.addEventListener('pointerdown', (event) => {
            const button = event.target.closest('button[data-enlist]');
            if (!button || this.selectedId === null) {
                return;
            }
            const soldiers = this.military.soldiers;
            if (soldiers.includes(this.selectedId)) {
                this.military.soldiers = soldiers.filter((id) => id !== this.selectedId);
            } else {
                soldiers.push(this.selectedId);
            }
            event.preventDefault();
        });
    }

    selectAt(x, y) {
        const dwarfId = this.world.query('identity', 'position').find((entityId) => {
            const position = this.world.getComponent(entityId, 'position');
            return position.x === x && position.y === y;
        });
        if (dwarfId !== undefined) {
            this.selectedId = dwarfId;
        }
        return dwarfId !== undefined;
    }

    render() {
        const identity =
            this.selectedId !== null &&
            this.world.getComponent(this.selectedId, 'identity');
        if (!identity) {
            this.element.innerHTML = '<p class="empty">Cliquez sur un nain pour l\'inspecter.</p>';
            return;
        }
        const activity = this.world.getComponent(this.selectedId, 'activity');
        const currentJob = this.world.getComponent(this.selectedId, 'currentJob');
        const status = this.describeActivity(activity, currentJob);
        const health = this.world.getComponent(this.selectedId, 'health');
        const morale = this.world.getComponent(this.selectedId, 'morale');
        this.element.innerHTML = `
            <h3>${identity.name}</h3>
            <p class="status">${status}</p>
            ${this.injuryNotice()}
            ${this.healthNotice()}
            <div class="section vitals">
                ${this.gauge('Santé', health && { ...health, threshold: health.max * 0.35 }, true)}
                ${this.gauge('Moral', morale && { ...morale, threshold: morale.low }, true)}
                ${this.gauge('Faim', this.world.getComponent(this.selectedId, 'hunger'))}
                ${this.gauge('Soif', this.world.getComponent(this.selectedId, 'thirst'))}
                ${this.gauge('Fatigue', this.world.getComponent(this.selectedId, 'fatigue'))}
            </div>
            ${this.moods()}
            ${this.details()}
            ${this.enlistment()}
        `;
    }

    // regroupe les attributs textuels du nain dans une seule section
    details() {
        const parts = [
            this.equipment(),
            this.aptitudes(),
            this.character(),
            this.rest(),
            this.relationships(),
        ].filter(Boolean);
        if (parts.length === 0) {
            return '';
        }
        return `<div class="section details">${parts.join('')}</div>`;
    }

    // santé durable (J34) : maladie en cours (avec sa gravité) et séquelle permanente
    healthNotice() {
        const condition = this.world.getComponent(this.selectedId, 'condition');
        const scar = this.world.getComponent(this.selectedId, 'scar');
        const lines = [];
        if (condition) {
            const label = ILLNESSES[condition.type]?.label ?? condition.type;
            lines.push(`<p class="illness">Malade : ${label} (${Math.ceil(condition.severity)} %)</p>`);
        }
        if (scar) {
            lines.push(`<p class="scar">Séquelle : ${scar.label}</p>`);
        }
        return lines.join('');
    }

    enlistment() {
        if (!this.military) {
            return '';
        }
        const enlisted = this.military.soldiers.includes(this.selectedId);
        const chief = this.world.getComponent(this.selectedId, 'chief')
            ? '<p class="chief-badge">Chef de la colonie</p>'
            : '';
        return `<div class="section enlistment">
            ${chief}
            ${enlisted ? '<p class="soldier-badge">Soldat de la milice</p>' : ''}
            <button data-enlist>${enlisted ? 'Rendre à la vie civile' : 'Enrôler comme soldat'}</button>
        </div>`;
    }

    // traits de caractère marquants (sociabilité, tempérament)
    character() {
        const personality = this.world.getComponent(this.selectedId, 'personality');
        if (!personality) {
            return '';
        }
        const traits = [];
        if (personality.sociability >= 0.66) {
            traits.push('sociable');
        } else if (personality.sociability <= 0.34) {
            traits.push('solitaire');
        }
        if (personality.temper >= 0.66) {
            traits.push('colérique');
        } else if (personality.temper <= 0.34) {
            traits.push('placide');
        }
        if (traits.length === 0) {
            return '';
        }
        return `<p class="character">Caractère : ${traits.join(', ')}</p>`;
    }

    // qualité du lieu où se trouve le nain (recalculée en lecture seule)
    rest() {
        const position = this.world.getComponent(this.selectedId, 'position');
        if (!position) {
            return '';
        }
        const labels = {
            ground: 'à la dure (sol nu)',
            bed: 'sur un lit',
            room: 'en chambre équipée (lit + brasero)',
        };
        const quality = roomQuality(this.world, this.bedrooms, position);
        return `<p class="rest">Couchage : ${labels[quality]}</p>`;
    }

    // amis et rivaux marquants ; on ignore les affinités vers un nain disparu
    relationships() {
        const relationships = this.world.getComponent(this.selectedId, 'relationships');
        if (!relationships) {
            return '';
        }
        const friends = [];
        const rivals = [];
        for (const [otherId, affinity] of Object.entries(relationships.affinities)) {
            const identity = this.world.getComponent(Number(otherId), 'identity');
            if (!identity) {
                continue;
            }
            if (affinity >= FRIEND_THRESHOLD) {
                friends.push(identity.name);
            } else if (affinity <= -RIVAL_THRESHOLD) {
                rivals.push(identity.name);
            }
        }
        if (friends.length === 0 && rivals.length === 0) {
            return '';
        }
        const parts = [];
        if (friends.length) {
            parts.push(`Amis : ${friends.join(', ')}`);
        }
        if (rivals.length) {
            parts.push(`Rivaux : ${rivals.join(', ')}`);
        }
        return `<p class="relationships">${parts.join(' · ')}</p>`;
    }

    // pensées actives qui expliquent l'humeur, les plus marquantes d'abord
    moods() {
        const thoughts = this.world.getComponent(this.selectedId, 'thoughts');
        if (!thoughts || thoughts.list.length === 0) {
            return '';
        }
        const items = [...thoughts.list]
            .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
            .slice(0, 5)
            .map((thought) => {
                const label = THOUGHT_LABELS[thought.type] ?? thought.type;
                const sign = thought.delta >= 0 ? 'good' : 'bad';
                return `<li class="mood-${sign}">${label}</li>`;
            })
            .join('');
        return `<div class="section moods"><h4>Humeur</h4><ul class="thoughts">${items}</ul></div>`;
    }

    injuryNotice() {
        const injury = this.world.getComponent(this.selectedId, 'injury');
        if (!injury) {
            return '';
        }
        return '<p class="injury">⚠ Blessé, à terre — se vide de son sang</p>';
    }

    equipment() {
        const equipment = this.world.getComponent(this.selectedId, 'equipment');
        if (!equipment) {
            return '';
        }
        const weapon = this.gear(equipment.weapon, 'weapon', 'damage', 'dégâts');
        const armor = this.gear(equipment.armor, 'armor', 'defense', 'déf.');
        return `<p class="equipment">Arme : ${weapon} · Armure : ${armor}</p>`;
    }

    gear(itemId, component, stat, unit) {
        if (itemId === undefined || itemId === null) {
            return 'aucune';
        }
        const data = this.world.getComponent(itemId, component);
        const glyph = this.world.getComponent(itemId, 'renderable')?.glyph;
        const name = EQUIPMENT_LABELS[glyph] ?? component;
        const master = this.world.getComponent(itemId, 'masterwork') ? ', de maître' : '';
        return data ? `${name} (+${data[stat]} ${unit}${master})` : name;
    }

    aptitudes() {
        const skills = this.world.getComponent(this.selectedId, 'skills');
        if (!skills) {
            return '';
        }
        const experience = this.world.getComponent(this.selectedId, 'experience') ?? {};
        const notable = Object.entries(skills)
            .filter(([name, level]) => level > 0 || experience[name] > 0)
            .sort(([, a], [, b]) => b - a);
        if (!notable.length) {
            return '<p class="aptitudes">Aptitudes : Généraliste</p>';
        }
        const rows = notable.map(([name, level]) => {
            const progress = progressToNextLevel(level, experience[name]);
            const bar = progress === null
                ? '<span class="skill-max">max.</span>'
                : `<span class="skill-bar" title="Vers le niveau ${level + 1}"><span style="width:${Math.round(progress * 100)}%"></span></span>`;
            return `<li><span>${SKILL_LABELS[name] ?? name}</span><span class="skill-title">${SKILL_TITLES[level]} · niv. ${level}</span>${bar}</li>`;
        }).join('');
        return `<div class="aptitudes">Aptitudes<ul class="skill-list">${rows}</ul></div>`;
    }

    describeActivity(activity, currentJob) {
        if (activity?.type !== 'work') {
            return ACTIVITY_LABELS[activity?.type] ?? '—';
        }
        if (!currentJob) {
            return 'Cherche du travail';
        }
        const label = JOB_LABELS[currentJob.job.type] ?? currentJob.job.type;
        const target = currentJob.job.target;
        const where = target ? ` (${target.x}, ${target.y})` : '';
        return `Travaille : ${label}${where} — ${this.jobStep(currentJob)}`;
    }

    jobStep(currentJob) {
        if (this.world.getComponent(this.selectedId, 'carrying')) {
            return 'livre';
        }
        return currentJob.progress > 0 ? 'en cours' : 'approche';
    }

    gauge(label, need, lowIsBad = false) {
        if (!need) {
            return '';
        }
        const percent = Math.round((need.value / need.max) * 100);
        const critical = lowIsBad ? need.value <= need.threshold : need.value >= need.threshold;
        return `
            <div class="gauge">
                <span>${label}</span>
                <div class="gauge-track">
                    <div class="gauge-fill${critical ? ' critical' : ''}" style="width: ${percent}%"></div>
                </div>
            </div>
        `;
    }
}
