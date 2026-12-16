import { EVENTS } from '../events/events.js';
import { SeasonSystem } from './seasonSystem.js';
import { FreezeSystem } from './freezeSystem.js';
import { NeedsSystem } from './needsSystem.js';
import { AttritionSystem } from './attritionSystem.js';
import { MoraleSystem } from './moraleSystem.js';
import { IntoxicationSystem } from './intoxicationSystem.js';
import { GoblinSpawnSystem } from './goblinSpawnSystem.js';
import { MigrantSystem } from './migrantSystem.js';
import { RandomEventSystem } from './randomEventSystem.js';
import { WildlifeSystem, gameDefinitions } from './wildlifeSystem.js';
import { HuntSystem } from './huntSystem.js';
import { CaravanSystem } from './caravanSystem.js';
import { MilitarySystem } from './militarySystem.js';
import { GarrisonSystem } from './garrisonSystem.js';
import { TrapSystem } from './trapSystem.js';
import { GovernanceSystem } from './governanceSystem.js';
import { ConditionSystem } from './conditionSystem.js';
import { StewardSystem } from './stewardSystem.js';
import { ThreatField } from './threatField.js';
import { ArbiterSystem } from './arbiterSystem.js';
import { JobAssignmentSystem } from './jobAssignmentSystem.js';
import { EatingSystem } from './eatingSystem.js';
import { DrinkSystem } from './drinkSystem.js';
import { SleepSystem } from './sleepSystem.js';
import { SocializeSystem } from './socializeSystem.js';
import { RescueSystem } from './rescueSystem.js';
import { HealSystem } from './healSystem.js';
import { FleeSystem } from './fleeSystem.js';
import { FightSystem } from './fightSystem.js';
import { BrawlSystem } from './brawlSystem.js';
import { TantrumSystem } from './tantrumSystem.js';
import { DigSystem } from './digSystem.js';
import { ChopSystem } from './chopSystem.js';
import { HaulSystem } from './haulSystem.js';
import { PerishSystem } from './perishSystem.js';
import { GraveSystem } from './graveSystem.js';
import { EquipSystem } from './equipSystem.js';
import { BuildSystem } from './buildSystem.js';
import { CraftSystem } from './craftSystem.js';
import { DemolishSystem } from './demolishSystem.js';
import { FarmSystem } from './farmSystem.js';
import { FishSystem } from './fishSystem.js';
import { SkillSystem } from './skillSystem.js';
import { HostileSystem } from './hostileSystem.js';
import { CombatSystem } from './combatSystem.js';
import { InjurySystem } from './injurySystem.js';
import { MovementSystem } from './movementSystem.js';
import { JobAlertSystem } from './jobAlertSystem.js';
import { ChronicleSystem } from './chronicleSystem.js';

const NEEDS = [
    { component: 'hunger', event: EVENTS.DWARF_HUNGRY },
    { component: 'thirst', event: EVENTS.DWARF_THIRSTY },
    { component: 'fatigue', event: EVENTS.DWARF_TIRED },
    { component: 'social', event: EVENTS.DWARF_LONELY },
];

const ATTRITION = [
    {
        component: 'hunger',
        marker: 'starving',
        event: EVENTS.DWARF_STARVING,
        healthDecay: 0.15,
        moraleDecay: 0.2,
        cause: 'starvation',
    },
    {
        component: 'thirst',
        marker: 'dehydrated',
        event: EVENTS.DWARF_DEHYDRATED,
        healthDecay: 0.25,
        moraleDecay: 0.2,
        cause: 'dehydration',
    },
];

// Seule déclaration de l'ordre du tick : partagée par le jeu (`main.js`) et le harnais
// de tests (`tests/helpers.js`), pour qu'aucun système ne soit oublié d'un côté.
// Les systèmes de « monde » optionnels (vagues, migrants, événements, intendance) ne
// sont enregistrés que si leur réglage est fourni : les scénarios de test les activent
// à la demande, le jeu les active tous.
export function registerSystems(world, {
    terrain,
    jobBoard,
    eventBus,
    zones,
    data,
    random = Math.random,
    goblinSpawner = null,
    migrants = false,
    immigration = undefined,
    randomEvents = null,
    wildlife = false,
    caravan = null,
    objectives = null,
    priorities = null,
    military = null,
    governance = false,
}) {
    const { stockpiles, farms, fishingSpots, graves, infirmary, bedrooms, huntingGrounds, barracks } = zones;
    const { items, plants, recipes, creatures } = data;
    const systems = {};
    const add = (system) => {
        world.registerSystem(system);
        return system;
    };

    add(new SeasonSystem());
    add(new FreezeSystem(terrain, random));
    add(new NeedsSystem(NEEDS));
    add(new AttritionSystem(jobBoard, items.corpse, ATTRITION));
    add(new MoraleSystem(eventBus));
    add(new IntoxicationSystem());
    add(new ConditionSystem(eventBus, infirmary, random));
    if (goblinSpawner) {
        systems.goblinSpawn = add(
            new GoblinSpawnSystem(terrain, goblinSpawner.archetypes, random, goblinSpawner.waveParams)
        );
    }
    if (migrants) {
        add(new MigrantSystem(terrain, creatures.dwarf, random, immigration));
    }
    if (randomEvents) {
        add(new RandomEventSystem(terrain, randomEvents.table, randomEvents.definitions, random));
    }
    if (wildlife) {
        add(new WildlifeSystem(terrain, gameDefinitions(creatures), random));
    }
    if (caravan) {
        systems.caravan = add(
            new CaravanSystem(terrain, jobBoard, stockpiles, { table: caravan, merchant: creatures.merchant, items }, random)
        );
    }
    // avant l'intendant : le mandat émis est réconcilié dans le même tick
    if (governance && objectives) {
        add(new GovernanceSystem(objectives, recipes, random));
    }
    if (objectives) {
        add(new StewardSystem(jobBoard, recipes, items, objectives));
    }
    if (military && barracks) {
        add(new MilitarySystem(military, barracks));
    }
    const threatField = add(new ThreatField(terrain));
    add(new ArbiterSystem(jobBoard, infirmary, threatField));
    add(new JobAssignmentSystem(jobBoard, priorities));
    add(new EatingSystem(terrain));
    add(new DrinkSystem(terrain));
    add(new SleepSystem(terrain, bedrooms));
    add(new SocializeSystem(terrain));
    add(new RescueSystem(terrain, infirmary));
    add(new HealSystem(terrain, infirmary));
    add(new FleeSystem(terrain, threatField));
    add(new FightSystem(terrain));
    if (barracks) {
        add(new GarrisonSystem(terrain, barracks));
    }
    add(new BrawlSystem(terrain));
    add(new TantrumSystem(terrain, random));
    add(new DigSystem(jobBoard, terrain, items));
    add(new ChopSystem(jobBoard, terrain, items.log));
    add(new HaulSystem(jobBoard, terrain, stockpiles));
    add(new PerishSystem(stockpiles));
    add(new GraveSystem(jobBoard, terrain, graves));
    add(new EquipSystem(jobBoard, terrain));
    add(new BuildSystem(jobBoard, terrain));
    add(new CraftSystem(jobBoard, terrain, recipes, items, random));
    add(new DemolishSystem(jobBoard, terrain));
    add(new FarmSystem(jobBoard, terrain, farms, plants, items));
    add(new FishSystem(jobBoard, terrain, fishingSpots, items.fish));
    if (huntingGrounds) {
        add(new HuntSystem(jobBoard, terrain, huntingGrounds));
    }
    // après tous les exécutants : l'XP du tick est convertie en niveaux
    add(new SkillSystem());
    add(new HostileSystem(terrain));
    add(new CombatSystem(jobBoard, items.corpse));
    add(new InjurySystem(jobBoard, items.corpse));
    add(new MovementSystem(terrain, random));
    // après tous les déplacements : un hostile posé sur un piège le déclenche
    add(new TrapSystem(terrain, jobBoard, items.corpse));
    add(new JobAlertSystem(jobBoard));
    add(new ChronicleSystem(eventBus));
    return systems;
}

// archétypes de vague gobeline, tirés de creatures.json
export function goblinArchetypes(creatures) {
    return {
        grunt: creatures.goblin,
        brute: creatures.brute,
        archer: creatures.archer,
        chief: creatures.chief,
    };
}
