import { SEASONS } from '../systems/seasonSystem.js';
import { caravanStatus } from '../systems/caravanSystem.js';

const TICKS_PER_SECOND = 5;

export class Hud {
    constructor(element, world, jobBoard, goblinSpawn, seed = null) {
        this.seed = seed;
        this.biome = null;
        this.element = element;
        this.world = world;
        this.jobBoard = jobBoard;
        this.goblinSpawn = goblinSpawn;
        this.renderedHtml = '';
    }

    render(tick) {
        const population = this.world.query('worker').length;
        const wave = this.goblinSpawn.currentWave(this.world);
        const countdown = this.goblinSpawn.nextWaveCountdown(this.world);
        const html = `
            <span title="Temps écoulé"><small>Durée</small>${this.clock(tick)}</span>
            <span title="Nains vivants"><small>Population</small>${population} nains</span>
            <span title="Prochaine vague"><small>Prochaine vague</small>${this.clock(countdown)}${wave > 0 ? ` (vague ${wave})` : ''}</span>
            <span title="Jobs disponibles / en cours / inaccessibles"><small>Chantiers · libres / actifs / bloqués</small>${this.jobBoard.countAvailable()} · ${this.jobBoard.countClaimed()} · ${this.jobBoard.countUnreachable()}</span>
            ${this.season()}
            ${this.caravan()}
            ${this.biome ? `<span title="Biome de la carte"><small>Biome</small>${this.biome}</span>` : ''}
            ${this.seed ? `<span title="Graine de la carte : la saisir à l'embarquement pour rejouer cette carte"><small>Graine</small>${this.seed}</span>` : ''}
        `;
        if (html === this.renderedHtml) {
            return;
        }
        this.renderedHtml = html;
        this.element.innerHTML = html;
    }

    caravan() {
        const status = caravanStatus(this.world);
        if (!status) {
            return '';
        }
        let text;
        if (!status.present) {
            text = `dans ${this.clock(status.countdown)}`;
        } else if (status.phase === 'arriving') {
            text = 'en route vers le comptoir';
        } else {
            text = `au comptoir (${this.clock(status.ticksLeft)})`;
        }
        return `<span title="Caravane marchande : elle achète ce qui est posé au Comptoir"><small>Caravane</small>${text}</span>`;
    }

    season() {
        const seasonId = this.world.query('season')[0];
        if (seasonId === undefined) {
            return '';
        }
        const index = this.world.getComponent(seasonId, 'season').index;
        return `<span title="Saison"><small>Saison</small>${SEASONS[index]}</span>`;
    }

    clock(ticks) {
        const totalSeconds = Math.max(0, Math.floor(ticks / TICKS_PER_SECOND));
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}:${String(seconds).padStart(2, '0')}`;
    }
}
