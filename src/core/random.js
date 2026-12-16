// Générateur pseudo-aléatoire à graine (mulberry32) : même graine → même suite de
// tirages, donc même carte et même partie. Service générique, sans règle de jeu.
// L'état interne (un entier) est exposé par `random.getState()` / `random.setState(n)`
// pour être sauvegardé : une partie rechargée poursuit exactement la même suite.
export function createRandom(seed) {
    let state = hashSeed(seed) >>> 0;
    const random = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    random.getState = () => state;
    random.setState = (value) => {
        state = value >>> 0;
    };
    return random;
}

// une graine lisible (mot, phrase ou nombre) → entier 32 bits (FNV-1a)
export function hashSeed(seed) {
    const text = String(seed);
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
}

// graine courte et lisible, tirée au hasard quand le joueur n'en choisit pas
export function randomSeedText(random = Math.random) {
    return Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0');
}
