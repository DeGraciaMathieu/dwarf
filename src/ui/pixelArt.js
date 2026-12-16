// Les glyphes restent les identifiants visuels des sauvegardes existantes.
const SPRITES = {
    '☺': ['..aaaa..', '.aaaaaa.', '..bcbc..', '..dddd..', '.eeffee.', '.eeffee.', '..eeee..', '..g..g..'],
    'g': ['..aaaa..', '.aaaaaa.', '.bcabca.', '..aaaa..', '..dddd..', '.edddde.', '..d..d..', '..e..e..'],
    'a': ['..dddd..', '.dddddd.', '..abba..', '..aaaa..', '..dddd.e', '.cdddd.e', '..d..d.e', '..c..c..'],
    'G': ['.a.a.a..', '.aaaaa..', '..bcbc..', '..bbbb..', '.dddddd.', '.daaaad.', '..d..d..', '..e..e..'],
    'B': ['.aa..aa.', '.aaaaaa.', '.abacaa.', '..aaaa..', '.aaaaaa.', '.aaaaaa.', '..aaaa..', '..a..a..'],
    'w': ['.....a.a', '.....aaa', '..aaaaab', '.aaaaaa.', 'a.aaaa..', '..a..a..', '..a..a..', '........'],
    'b': ['........', '..a..a..', '.aaaaaa.', '.aaaaabb', 'aaaaaacc', '.aaaaa..', '..a..a..', '........'],
    'D': ['a......a', 'aa....aa', 'aaa..aaa', '.aabba..', '..bcbc..', '.bbbbbb.', 'bb.bb.bb', '..b..b..'],
    // gemme dans la roche, blé (I31)
    '◆': ['aaaaaaaa', 'abbbabbb', 'ab.c.bbb', 'abcdc.bb', 'aaacaaaa', 'abbbabbb', 'abbbabbb', 'aaaaaaaa'],
    "'": ['........', '........', '...a....', '..aa.a..', '...aaa..', '...a.a..', '...a....', '........'],
    '¥': ['.a.a.a..', '.aaaaa..', '..aaa...', '.a.a.a..', '...a....', '..bab...', '...a....', '........'],
    'ψ': ['........', '.a.a.a..', '.aaaaa..', '..aaa...', '..bbb...', '..aaa...', '..a.a...', '........'],
    // piège à pointes (J32)
    '^': ['........', '........', '.a..a..a', '.a..a..a', 'aaa.aaa.', 'bbbbbbbb', 'cccccccc', '........'],
    // marchand de la caravane (G23)
    'M': ['..aaaa..', '.aaaaaa.', '..bccb..', '..bbbb..', '.dddddd.', 'dddeeddd', '.dddddd.', '..d..d..'],
    // gibier et produits de la chasse (G22)
    'c': ['.a...a..', '..a.a...', '...bb...', '...bbbb.', '..bbbbbb', '..bbbbb.', '..b..b..', '..b..b..'],
    'x': ['........', '........', '..aaaa..', '.abbbba.', 'aabbbbaa', '.aaaaaa.', '.c....c.', '........'],
    'm': ['........', '...aa...', '..aaab..', '.aaaabb.', '.aaaab..', '..aac...', '...cc...', '........'],
    'l': ['........', '.aa..aa.', '.aaaaaa.', '..abba..', '..aaaa..', '.aaaaaa.', '.a....a.', '........'],
    '{': ['..a..a..', '.aaaaaa.', 'aabaabaa', 'a.aaaa.a', '..abba..', '..aaaa..', '..a..a..', '........'],
    '♣': ['...aa...', '..aaaa..', '.aabaaa.', '..aaaa..', '.aaabaa.', 'aaaaaaaa', '...cc...', '...cc...'],
    '#': ['aaaaaaaa', 'abbbabbb', 'abbbabbb', 'aaaaaaaa', 'bbabbbab', 'bbabbbab', 'aaaaaaaa', 'cccccccc'],
    '○': ['aaaaaaaa', 'abbcabbc', 'abccabbb', 'aaaaaaaa', 'bcabbbab', 'bbabccab', 'aaaaaaaa', 'dddddddd'],
    '+': ['.aaaaaa.', '.abbbba.', '.abcbba.', '.abbbba.', '.abbdba.', '.abbbba.', '.abbbba.', '.aaaaaa.'],
    '≡': ['aaaaaaaa', 'bbbbbbbb', 'aaaaaaaa', 'bbbbbbbb', 'aaaaaaaa', 'bbbbbbbb', 'aaaaaaaa', 'cccccccc'],
    '%': ['........', '........', '..aaaa..', '.ababaa.', '.aababa.', '.aaaaaa.', '..cccc..', '........'],
    '=': ['........', '........', '.aaaaab.', '.acccab.', '.aaaaab.', '...aaaab', '...acccb', '...aaaab'],
    '*': ['........', '........', '..aaaa..', '.abaaaa.', '.aabaaa.', '..aaaa..', '...cc...', '........'],
    '♦': ['........', '...a....', '..aba...', '.abbaa..', '.aaaaa..', '..aaa...', '...c....', '........'],
    'Π': ['........', '.a...a..', '.bbbbbb.', 'cccccccc', '.cccccc.', '.d....d.', '.d....d.', '........'],
    'Ω': ['..aaaa..', '.abbbba.', '.aaaaaa.', '.abbbba.', '.abbbba.', '.aaaaaa.', '.abbbba.', '..aaaa..'],
    'Δ': ['........', '..aaaa..', '.aaaaaa.', '.abbbba.', 'cccccccc', '.c....c.', '.c....c.', '........'],
    'θ': ['..aaaa..', '..abb...', '.aabbaa.', 'cccccccc', 'cddddddc', 'cdabbadc', 'cdaaaadc', 'cccccccc'],
    '/': ['.....aa.', '....aa..', '...aa...', '..aa....', '.bba....', '..bb....', '.c......', 'c.......'],
    'γ': ['...aaaa.', '...abaa.', '...abaa.', '...ca...', '...c....', '..c.....', '..c.....', '........'],
    '↑': ['...a....', '..aaa...', '..aaa...', '...b....', '...b....', '...b....', '...b....', '...b....'],
    '[': ['..a..a..', '.aaaaaa.', 'aaabbaaa', 'a.aaaa.a', '..abba..', '..aaaa..', '..aaaa..', '........'],
    ']': ['..a..a..', '.aabbaa.', 'aaabbaaa', 'a.abba.a', '..abba..', '..abba..', '..aaaa..', '........'],
    ')': ['........', '.aaaaaa.', '.abbcba.', '.abbcba.', '.abbcba.', '..abba..', '...aa...', '........'],
    'δ': ['........', '..aaaa..', '.abbbba.', '.accccad', '.accccad', '.acccca.', '..aaaa..', '........'],
    'Ξ': ['.a....a.', '.abbbba.', '.abbbba.', '.acccca.', '.acccca.', '.acccca.', '.aaaaaa.', '.a....a.'],
    '☼': ['...a....', '..aab...', '..abba..', '.aabbaa.', '.cccccc.', '..cccc..', '..d..d..', '........'],
    '⊙': ['.aaaaaa.', '...bb...', '.cccccc.', 'ccddddcc', 'cddddddc', 'cccccccc', '.cccccc.', '........'],
    'α': ['........', '........', 'a..bbb..', 'aabbbcb.', 'aabbbbb.', 'a..bbb..', '........', '........'],
    '∩': ['........', '..a.a...', '...a....', '.bbbbbb.', '.bccbcb.', '.bbbbbb.', '.bddddb.', '.bbbbbb.'],
    '♨': ['..a.a...', '...a....', '........', '..bbbb..', '.bccbcb.', '.dddddd.', '..dddd..', '........'],
    '†': ['........', '........', '..aa....', '.bbaaaa.', '..aaaaa.', '....aa..', '........', '........'],
    '♠': ['........', '..aaaa..', '.abbaaa.', '.aaabaa.', '.aaaaaa.', '...bb...', '...bb...', '........'],
    ',': ['........', '........', '........', '...aa...', '..aaaa..', '...b....', '........', '........'],
};

const PALETTES = {
    '☺': ['#d3ad58', '#e7bb8c', '#242c29', '#ae7146', '#59858a', '#dfb86d', '#393e36'],
    'g': ['#8ca565', '#eee1b5', '#293528', '#8e5443', '#c6a277'],
    'a': ['#8ca565', '#232c21', '#c5a16a', '#986d43', '#cdbb88'],
    'G': ['#d6b05e', '#81945b', '#232d22', '#9d5343', '#d0ba91'],
    'D': ['#a95039', '#c98147', '#ffe097'],
    '^': ['#d8d2ad', '#7a5430', '#4d4030'],
    '◆': ['#656e64', '#515c55', '#5ad0c0', '#c8f4ee'],
    "'": ['#8a9a4a'],
    '¥': ['#d8c060', '#a08a3a'],
    'ψ': ['#d8c060', '#a08a3a'],
    'M': ['#7a3a5a', '#e7bb8c', '#242c22', '#a8643a', '#d8b45a'],
    'c': ['#e8dcc0', '#a8743f'],
    'x': ['#9a4a3a', '#d8a090', '#e8dcc0'],
    'm': ['#c0605a', '#e8b0a0', '#e8dcc0'],
    'l': ['#a87a4a', '#7a5430'],
    '{': ['#a87a4a', '#7a5430'],
    '♣': ['#416344', '#6f8950', '#77563c'],
    '#': ['#656e64', '#515c55', '#35453c'],
    '○': ['#656e64', '#515c55', '#c29d5d', '#35453c'],
    '+': ['#534638', '#9d7950', '#ba9564', '#e3c27a'],
    '≡': ['#ba9460', '#866945', '#4d4634'],
    'Π': ['#d1b87c', '#927648', '#b39462', '#604c37'],
    'Ω': ['#61655b', '#b08850'],
    'Δ': ['#a0a69a', '#6d7b72', '#9e855b'],
    'θ': ['#db9149', '#f7ca70', '#73776b', '#3e4943'],
    'δ': ['#e1cd8c', '#eddaa5', '#b68543', '#bdb393'],
    'Ξ': ['#997a52', '#e0d9ae', '#648385'],
    '☼': ['#d88747', '#f5c978', '#8b8874', '#565c50'],
    '⊙': ['#a78054', '#796345', '#929d8d', '#395b66'],
    '∩': ['#acb6a1', '#818c7b', '#303f39', '#c48548'],
    '♨': ['#c8c7ad', '#ac8054', '#739164', '#d6c7a0'],
    '♠': ['#b08084', '#e0c8af'],
    ',': ['#94788b', '#b7ac8d'],
};

export function drawSprite(ctx, glyph, color, x, y, size) {
    const sprite = SPRITES[glyph];
    if (!sprite) {
        ctx.fillStyle = color;
        ctx.fillRect(x + size / 3, y + size / 3, size / 3, size / 3);
        return;
    }
    const palette = glyph === 'Ξ' && color === '#9a9a9a'
        ? ['#949b90', '#e0d9ae', '#648385']
        : PALETTES[glyph] ?? [color, '#d8d2ad', '#454b3e', '#887452', '#303b31'];
    const pixel = Math.max(1, Math.floor(size / 8));
    const offset = Math.floor((size - pixel * 8) / 2);
    for (let row = 0; row < 8; row++) {
        for (let column = 0; column < 8; column++) {
            const index = sprite[row].charCodeAt(column) - 97;
            if (index < 0) {
                continue;
            }
            ctx.fillStyle = palette[index] ?? color;
            ctx.fillRect(x + offset + column * pixel, y + offset + row * pixel, pixel, pixel);
        }
    }
}

// palette du sol propre au biome (`biomes.json` → `palette`) ; défaut : vallée tempérée
const DEFAULT_PALETTE = {
    ground: ['#354736', '#394b39', '#3b4c38', '#384934', '#3c4d39'],
    accent: '#566546',
};

export function drawTerrain(ctx, kind, x, y, size, palette = DEFAULT_PALETTE) {
    const px = x * size;
    const py = y * size;
    const variation = (x * 7 + y * 13) % 5;
    const water = kind === 'water' || kind === 'bridge';
    ctx.fillStyle = water ? '#304c53' : kind === 'ice' ? '#8baeb2' : palette.ground[variation];
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = water ? '#53777a' : kind === 'ice' ? '#b0cdca' : palette.accent;
    ctx.fillRect(px + 3 + variation, py + 5, water ? 7 : 2, 1);
    ctx.fillRect(px + 12, py + 13 + variation, water ? 5 : 2, 1);
    if (kind === 'wall' || kind === 'ore' || kind === 'gem') {
        ctx.fillStyle = '#3b4840';
        ctx.fillRect(px, py, size, size);
        drawSprite(ctx, { ore: '○', gem: '◆' }[kind] ?? '#', '#c29d5d', px, py, size);
    } else if (kind === 'tree' || kind === 'door' || kind === 'bridge' || kind === 'trap') {
        drawSprite(ctx, { tree: '♣', door: '+', bridge: '≡', trap: '^' }[kind], '#b79966', px, py, size);
    }
}
