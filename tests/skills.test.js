import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeGame, restoreGame } from '../src/save.js';
import { LEVEL_THRESHOLDS, MAX_SKILL_LEVEL } from '../src/systems/workEffort.js';
import { EVENTS, makeTerrain, openTerrain, setupColony, addDwarf, addGoblin } from './helpers.js';

// galerie de mine : une rangée de murs à creuser de proche en proche
function mineGallery(walls) {
    return makeTerrain(['.' + '#'.repeat(walls) + '.', '.'.repeat(walls + 2)]);
}

function postDigs(colony, walls) {
    for (let x = 1; x <= walls; x++) {
        colony.jobBoard.post({ type: 'dig', target: { x, y: 0 } });
    }
}

const skillsOf = (colony, id) => colony.world.getComponent(id, 'skills');
const generalist = { mining: 0, woodcutting: 0, crafting: 0, building: 0, farming: 0, fishing: 0 };

function minerColony(walls) {
    const colony = setupColony(mineGallery(walls));
    const dwarf = addDwarf(colony.world, 0, 1, { name: 'Urist', skills: generalist });
    postDigs(colony, walls);
    return { colony, dwarf };
}

test('aptitudes : un nain qui creuse beaucoup devient meilleur mineur, et le journal le dit', () => {
    const { colony, dwarf } = minerColony(14);
    const levelUps = colony.collect(EVENTS.DWARF_LEVELED_UP);
    colony.run(600);
    assert.ok(skillsOf(colony, dwarf).mining >= 1, 'au moins un niveau de minage gagné');
    assert.equal(skillsOf(colony, dwarf).woodcutting, 0, 'les autres aptitudes ne bougent pas');
    assert.deepEqual(levelUps[0], { entityId: dwarf, skill: 'mining', level: 1 });
});

test('aptitudes : une fois le niveau acquis, creuser un mur prend moins de temps', () => {
    const ticksToDig = (miningLevel) => {
        const colony = setupColony(mineGallery(1));
        const dwarf = addDwarf(colony.world, 0, 1, { skills: { ...generalist, mining: miningLevel } });
        postDigs(colony, 1);
        const dug = colony.collect(EVENTS.WALL_DUG);
        let ticks = 0;
        while (dug.length === 0 && ticks < 200) {
            colony.run(1);
            ticks++;
        }
        return ticks;
    };
    assert.ok(ticksToDig(3) < ticksToDig(0), 'un mineur confirmé creuse plus vite qu un débutant');
});

test('aptitudes : un spécialiste de naissance part de son niveau, sans régresser', () => {
    const { colony, dwarf } = minerColony(3);
    skillsOf(colony, dwarf).mining = 2;
    colony.run(200);
    const experience = colony.world.getComponent(dwarf, 'experience');
    assert.equal(skillsOf(colony, dwarf).mining, 2);
    assert.ok(experience.mining > LEVEL_THRESHOLDS[2], 'son XP part du seuil de son niveau');
});

test('aptitudes : le niveau est plafonné, l XP au-delà n a plus d effet', () => {
    const { colony, dwarf } = minerColony(2);
    colony.world.addComponent(dwarf, 'experience', { mining: LEVEL_THRESHOLDS[MAX_SKILL_LEVEL] * 10 });
    colony.run(100);
    assert.equal(skillsOf(colony, dwarf).mining, MAX_SKILL_LEVEL);
});

test('aptitudes : une créature sans aptitudes ne gagne pas d expérience', () => {
    const colony = setupColony(openTerrain(8, 3));
    const goblin = addGoblin(colony.world, 1, 1);
    colony.run(50);
    assert.equal(colony.world.getComponent(goblin, 'experience'), undefined);
});

test('aptitudes : un chantier interrompu par un gobelin garde l expérience déjà acquise', () => {
    const { colony, dwarf } = minerColony(6);
    colony.run(40);
    const before = colony.world.getComponent(dwarf, 'experience')?.mining ?? 0;
    assert.ok(before > 0);
    addGoblin(colony.world, 7, 1);
    colony.run(30);
    assert.ok(colony.world.getComponent(dwarf, 'experience').mining >= before);
});

test('aptitudes : niveaux et expérience survivent à la sauvegarde', () => {
    const { colony, dwarf } = minerColony(14);
    colony.run(600);
    const level = skillsOf(colony, dwarf).mining;
    const xp = colony.world.getComponent(dwarf, 'experience').mining;
    const snapshot = JSON.parse(JSON.stringify(serializeGame(colony)));
    colony.world.addComponent(dwarf, 'experience', {});
    skillsOf(colony, dwarf).mining = 0;
    restoreGame(colony, snapshot);
    assert.equal(skillsOf(colony, dwarf).mining, level);
    assert.equal(colony.world.getComponent(dwarf, 'experience').mining, xp);
});
