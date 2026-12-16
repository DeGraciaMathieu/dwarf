const NEIGHBORS = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0], [1, 0],
    [-1, 1], [0, 1], [1, 1],
];

export function findPath(terrain, from, to, movement = {}) {
    if (!terrain.isWalkable(to.x, to.y, movement)) {
        return null;
    }
    const key = (x, y) => y * terrain.width + x;
    const goalKey = key(to.x, to.y);
    const startKey = key(from.x, from.y);
    if (startKey === goalKey) {
        return [];
    }

    // file de priorité (tas binaire) ; une entrée périmée (g amélioré depuis) est
    // simplement ignorée au dépilement plutôt que retirée du tas
    const open = new MinHeap();
    const bestG = new Map([[startKey, 0]]);
    const cameFrom = new Map();
    const closed = new Set();
    open.push({ x: from.x, y: from.y, g: 0, f: heuristic(from, to) });

    while (open.size > 0) {
        const current = open.pop();
        const currentKey = key(current.x, current.y);
        if (closed.has(currentKey) || current.g > bestG.get(currentKey)) {
            continue;
        }
        if (currentKey === goalKey) {
            return reconstructPath(cameFrom, current, key, startKey);
        }
        closed.add(currentKey);

        for (const [dx, dy] of NEIGHBORS) {
            const nx = current.x + dx;
            const ny = current.y + dy;
            if (!terrain.isWalkable(nx, ny, movement)) {
                continue;
            }
            const neighborKey = key(nx, ny);
            if (closed.has(neighborKey)) {
                continue;
            }
            const g = current.g + 1;
            const known = bestG.get(neighborKey);
            if (known === undefined || g < known) {
                bestG.set(neighborKey, g);
                cameFrom.set(neighborKey, current);
                open.push({ x: nx, y: ny, g, f: g + heuristic({ x: nx, y: ny }, to) });
            }
        }
    }
    return null;
}

// tas binaire minimal sur `f` (départage sur `g` le plus grand : on file vers la cible)
class MinHeap {
    constructor() {
        this.items = [];
    }

    get size() {
        return this.items.length;
    }

    push(item) {
        const items = this.items;
        items.push(item);
        let index = items.length - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (!before(items[index], items[parent])) {
                break;
            }
            [items[index], items[parent]] = [items[parent], items[index]];
            index = parent;
        }
    }

    pop() {
        const items = this.items;
        const top = items[0];
        const last = items.pop();
        if (items.length > 0) {
            items[0] = last;
            let index = 0;
            for (;;) {
                const left = index * 2 + 1;
                const right = left + 1;
                let smallest = index;
                if (left < items.length && before(items[left], items[smallest])) {
                    smallest = left;
                }
                if (right < items.length && before(items[right], items[smallest])) {
                    smallest = right;
                }
                if (smallest === index) {
                    break;
                }
                [items[index], items[smallest]] = [items[smallest], items[index]];
                index = smallest;
            }
        }
        return top;
    }
}

function before(a, b) {
    return a.f < b.f || (a.f === b.f && a.g > b.g);
}

function heuristic(from, to) {
    return Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
}

function reconstructPath(cameFrom, goalNode, key, startKey) {
    const path = [];
    let node = goalNode;
    while (node && key(node.x, node.y) !== startKey) {
        path.push({ x: node.x, y: node.y });
        node = cameFrom.get(key(node.x, node.y));
    }
    return path.reverse();
}
