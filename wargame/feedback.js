let audio;
let muted = false;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function toggleSound() {
    muted = !muted;
    if (audio) audio.suspend().catch(() => {});
    return muted;
}

export function sound(kind) {
    if (muted) return;
    try {
        audio ??= new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume().catch(() => {});
        const notes = {
            select: [[620, 0, .055]],
            move: [[190, 0, .09], [110, .09, .12]],
            error: [[130, 0, .12], [100, .1, .1]],
            dice: [[730, 0, .035], [460, .08, .035], [820, .18, .04], [530, .3, .05], [340, .46, .07]],
            impact: [[95, 0, .22], [55, .04, .3]],
            retreat: [[360, 0, .1], [270, .1, .1], [180, .2, .16]],
            neutral: [[290, 0, .14]],
            phase: [[330, 0, .12], [440, .12, .18]],
            victory: [[330, 0, .15], [440, .16, .15], [550, .32, .35]],
        };
        for (const [frequency, delay, duration] of notes[kind] || notes.select) {
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            const start = audio.currentTime + delay;
            oscillator.type = kind === 'impact' || kind === 'move' ? 'triangle' : 'sine';
            oscillator.frequency.setValueAtTime(frequency, start);
            oscillator.frequency.exponentialRampToValueAtTime(frequency * .65, start + duration);
            gain.gain.setValueAtTime(.0001, start);
            gain.gain.exponentialRampToValueAtTime(.12, start + .008);
            gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
            oscillator.connect(gain);
            gain.connect(audio.destination);
            oscillator.start(start);
            oscillator.stop(start + duration + .02);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        }
    } catch { /* Les retours visuels restent disponibles sans audio. */ }
}

export async function animate(element, frames, duration = 350) {
    if (!element || reducedMotion.matches) return;
    const animation = element.animate(frames, { duration, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'forwards' });
    try { await animation.finished; } catch { /* Une animation annulée ne bloque pas le jeu. */ }
    animation.cancel();
}

export function pulse(element) {
    return animate(element, [{ transform: 'scale(1)' }, { transform: 'scale(1.13)', offset: .35 }, { transform: 'scale(1)' }], 260);
}

export async function rollDie(die) {
    const overlay = document.createElement('div');
    overlay.className = 'combat-reveal';
    overlay.setAttribute('role', 'status');
    overlay.innerHTML = '<span class="eyebrow">RÉSOLUTION DU COMBAT</span><span class="physical-die" aria-hidden="true">⚀</span><strong>Lancer du dé…</strong>';
    document.body.append(overlay);
    const face = overlay.querySelector('.physical-die');
    sound('dice');
    if (!reducedMotion.matches) {
        const timer = setInterval(() => { face.textContent = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][Math.floor(Math.random() * 6)]; }, 75);
        try { await animate(face, [{ transform: 'rotate(-24deg) translateY(-20px)' }, { transform: 'rotate(15deg) translateY(8px)', offset: .45 }, { transform: 'rotate(0) translateY(0)' }], 650); }
        finally { clearInterval(timer); }
    }
    face.textContent = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][die - 1];
    overlay.querySelector('strong').textContent = `Résultat : ${die}`;
    await new Promise(resolve => setTimeout(resolve, reducedMotion.matches ? 200 : 450));
    overlay.remove();
}

export async function marker(map, position, label, damage = false) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('class', `map-effect ${damage ? 'damage' : ''}`);
    group.innerHTML = `<circle cx="${position.x}" cy="${position.y}" r="34"/><text x="${position.x}" y="${position.y - 37}" text-anchor="middle">${label}</text>`;
    map.append(group);
    await animate(group, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)', offset: .2 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'translateY(-18px)' }], 850);
    group.remove();
}
