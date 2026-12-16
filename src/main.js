import { World } from './core/world.js';
import { EventBus } from './core/eventBus.js';
import { startLoop } from './core/loop.js';
import { generateTerrain, largestWalkableRegion } from './core/terrain.js';
import { JobBoard } from './core/jobBoard.js';
import { Zone } from './core/zones.js';
import { serializeGame, restoreGame } from './save.js';
import { EVENTS } from './events/events.js';
import { registerSystems, goblinArchetypes } from './systems/registerSystems.js';
import { defaultPriorities } from './systems/workPriorities.js';
import { defaultObjectives } from './systems/stewardSystem.js';
import { populateColony, chooseEmbarkSite } from './systems/embarkSetup.js';
import { defaultImmigration, MAX_POPULATION } from './systems/migrantSystem.js';
import { defaultMilitary } from './systems/militarySystem.js';
import { MilitaryPanel } from './ui/militaryPanel.js';
import { createRandom, randomSeedText } from './core/random.js';
import { Renderer } from './ui/renderer.js';
import { EventLog } from './ui/eventLog.js';
import { DesignationControl } from './ui/designation.js';
import { InspectionPanel } from './ui/inspectionPanel.js';
import { ObjectivesPanel } from './ui/objectivesPanel.js';
import { LegendPanel } from './ui/legendPanel.js';
import { PrioritiesPanel } from './ui/prioritiesPanel.js';
import { ImmigrationPanel } from './ui/immigrationPanel.js';
import { EmbarkScreen } from './ui/embarkScreen.js';
import { Hud } from './ui/hud.js';
import { Camera } from './ui/camera.js';
import { CameraControls } from './ui/cameraControls.js';
import { Minimap } from './ui/minimap.js';
import { drawSprite } from './ui/pixelArt.js';

const GRID = { width: 80, height: 50 };
const TILE_SIZE = 20;
const TICKS_PER_SECOND = 5;

async function main() {
    const [creatures, items, tiles, plants, recipes, embark, events, caravan, biomes] = await Promise.all([
        fetch('src/data/creatures.json').then((response) => response.json()),
        fetch('src/data/items.json').then((response) => response.json()),
        fetch('src/data/tiles.json').then((response) => response.json()),
        fetch('src/data/plants.json').then((response) => response.json()),
        fetch('src/data/recipes.json').then((response) => response.json()),
        fetch('src/data/embark.json').then((response) => response.json()),
        fetch('src/data/events.json').then((response) => response.json()),
        fetch('src/data/caravan.json').then((response) => response.json()),
        fetch('src/data/biomes.json').then((response) => response.json()),
    ]);

    const toolGlyphs = {
        designate: 'γ', fishing: 'α', demolish: '†', build: '#',
        stockpile: 'Π', 'stockpile:food': '%', 'stockpile:materials': '=',
        'stockpile:pantry': 'Ω', 'stockpile:trade': 'M', farm: '♠', 'farm:wheat': '¥', grave: '†', hunting: 'c', barracks: '/', infirmary: 'δ', bedroom: 'Ξ',
    };
    document.querySelectorAll('[data-tool]').forEach((button) => {
        const icon = document.createElement('canvas');
        icon.width = 20;
        icon.height = 20;
        icon.className = 'tool-icon';
        icon.setAttribute('aria-hidden', 'true');
        const recipeName = button.dataset.tool.split(':')[1];
        const glyph = toolGlyphs[button.dataset.tool] ?? recipes[recipeName]?.ghost;
        drawSprite(icon.getContext('2d'), glyph, '#c4ad83', 0, 0, 20);
        button.prepend(icon);
    });

    const embarkScreen = new EmbarkScreen(document.getElementById('embark'), embark, biomes);
    const embarkConfig = await embarkScreen.choose();

    const seed = embarkConfig.seed || randomSeedText();
    const random = createRandom(seed);
    const world = new World();
    const eventBus = new EventBus();
    // biome choisi, ou tiré avec la graine (même graine « au hasard » → même biome)
    const biomeIds = Object.keys(biomes);
    let biomeId = biomes[embarkConfig.biome] ? embarkConfig.biome : biomeIds[Math.floor(random() * biomeIds.length)];
    const terrain = generateTerrain(GRID.width, GRID.height, tiles, random, biomes[biomeId].generation);
    const spawnRegion = largestWalkableRegion(terrain);
    const jobBoard = new JobBoard();
    const zones = {
        stockpiles: new Zone(),
        farms: new Zone(),
        fishingSpots: new Zone(),
        graves: new Zone(),
        infirmary: new Zone(),
        bedrooms: new Zone(),
        huntingGrounds: new Zone(),
        barracks: new Zone(),
    };
    const { stockpiles, farms, fishingSpots, graves, infirmary, bedrooms, huntingGrounds, barracks } = zones;
    // réglages du joueur (intentions) : lus par les systèmes, écrits par l'UI, sauvegardés
    const settings = {
        priorities: defaultPriorities(),
        objectives: defaultObjectives(),
        immigration: defaultImmigration(),
        military: defaultMilitary(),
    };
    const { priorities, objectives, immigration, military } = settings;

    const { goblinSpawn } = registerSystems(world, {
        terrain,
        jobBoard,
        eventBus,
        zones,
        data: { creatures, items, plants, recipes },
        random,
        goblinSpawner: {
            archetypes: goblinArchetypes(creatures),
            waveParams: embarkConfig.difficulty.waveParams,
        },
        migrants: true,
        wildlife: true,
        caravan,
        immigration,
        randomEvents: { table: events, definitions: { creatures, plant: plants.mushroom, plants } },
        objectives,
        priorities,
        military,
        governance: true,
    });

    const site = chooseEmbarkSite(terrain, spawnRegion, random);
    const randomTile = () => site.tiles[Math.floor(random() * site.tiles.length)];
    populateColony(world, { dwarf: creatures.dwarf, items }, embarkConfig, randomTile, random);

    const canvas = document.getElementById('game');
    const camera = new Camera(terrain.width, terrain.height, TILE_SIZE);
    const renderer = new Renderer(canvas, terrain, jobBoard, stockpiles, farms, fishingSpots, graves, infirmary, bedrooms, TILE_SIZE, camera, huntingGrounds, barracks);
    const minimap = new Minimap(document.getElementById('minimap'), terrain, camera);
    const applyBiome = (id) => {
        biomeId = biomes[id] ? id : 'temperate';
        renderer.setPalette(biomes[biomeId].palette);
        minimap.setPalette(biomes[biomeId].palette);
        hud.biome = biomes[biomeId].label;
    };
    // barycentre des nains vivants (repli : le site de débarquement)
    const colonyCenter = () => {
        const workers = world.query('worker', 'position').map((id) => world.getComponent(id, 'position'));
        if (workers.length === 0) {
            return site.center;
        }
        const sum = workers.reduce((total, { x, y }) => ({ x: total.x + x, y: total.y + y }), { x: 0, y: 0 });
        return { x: Math.round(sum.x / workers.length), y: Math.round(sum.y / workers.length) };
    };
    const cameraControls = new CameraControls({
        canvas,
        camera,
        colonyCenter,
        buttons: {
            zoomIn: document.getElementById('zoom-in'),
            zoomOut: document.getElementById('zoom-out'),
            recenter: document.getElementById('recenter'),
        },
    });
    cameraControls.recenter();
    const eventLog = new EventLog(
        document.getElementById('event-log-important'),
        document.getElementById('event-log'),
        eventBus,
        world
    );
    const inspection = new InspectionPanel(document.getElementById('inspection'), world, bedrooms, military);
    const militaryPanel = new MilitaryPanel(document.getElementById('military'), world, military, barracks);
    const objectivesPanel = new ObjectivesPanel(document.getElementById('objectives'), objectives, recipes);
    const prioritiesPanel = new PrioritiesPanel(document.getElementById('priorities'), priorities);
    const immigrationPanel = new ImmigrationPanel(document.getElementById('immigration'), immigration, MAX_POPULATION);
    const legendPanel = new LegendPanel(document.getElementById('legend'), world);
    const hud = new Hud(document.getElementById('hud'), world, jobBoard, goblinSpawn, seed);
    applyBiome(biomeId);
    new DesignationControl({
        canvas,
        toolbar: document.getElementById('toolbar'),
        world,
        terrain,
        jobBoard,
        stockpiles,
        farms,
        fishingSpots,
        graves,
        infirmary,
        bedrooms,
        huntingGrounds,
        barracks,
        recipes,
        camera,
        onDwarfClick: (x, y) => inspection.selectAt(x, y),
    });

    let tick = 0;
    const loop = startLoop({
        ticksPerSecond: TICKS_PER_SECOND,
        onTick: () => {
            tick++;
            world.tick(eventBus);
        },
        onRender: () => {
            renderer.render(world);
            minimap.render(world);
            inspection.render();
            objectivesPanel.render();
            legendPanel.render();
            militaryPanel.render();
            hud.render(tick);
        },
    });

    const game = { world, terrain, jobBoard, ...zones, settings };
    document.getElementById('save-game').addEventListener('click', () => {
        localStorage.setItem('dwarf.save', JSON.stringify(serializeGame(game, { seed: hud.seed, tick, rngState: random.getState(), biome: biomeId })));
        eventLog.append('Partie sauvegardée.');
    });
    document.getElementById('load-game').addEventListener('click', () => {
        const raw = localStorage.getItem('dwarf.save');
        if (!raw) {
            eventLog.append('Aucune sauvegarde.');
            return;
        }
        try {
            const meta = restoreGame(game, JSON.parse(raw));
            tick = meta.tick ?? tick;
            if (meta.rngState !== undefined) {
                random.setState(meta.rngState);
            }
            hud.seed = meta.seed ?? null;
            applyBiome(meta.biome ?? 'temperate');
        } catch (error) {
            eventLog.append(`Sauvegarde illisible : ${error.message}`);
            return;
        }
        prioritiesPanel.refresh();
        immigrationPanel.refresh();
        eventLog.append('Partie chargée.');
    });

    document.getElementById('show-legend').addEventListener('click', () => legendPanel.toggle());
    eventBus.on(EVENTS.COLONY_ENDED, () => {
        eventLog.append('La colonie s\'est éteinte. Voici sa légende…', true, true);
        legendPanel.open();
    });

    const speedButtons = document.querySelectorAll('#speed button');
    speedButtons.forEach((button) => {
        button.addEventListener('click', () => {
            document.querySelector('#speed button.active')?.classList.remove('active');
            button.classList.add('active');
            loop.speed = Number(button.dataset.speed);
        });
    });
}

main();
