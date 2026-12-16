---
name: architecture
description: Use when modifiant ou explorant la structure du projet Dwarf — pour savoir quel dossier/fichier porte quelle responsabilité et où placer du nouveau code.
auto_invoke: true
---

# Architecture de Dwarf

ECS + bus d'événements + services partagés. Un tick = tous les systèmes dans l'ordre déclaré dans `src/systems/registerSystems.js`, puis livraison des événements (`eventBus.flush()`).

## Carte des modules

| Module | Rôle | Dépendances clés |
|---|---|---|
| `src/core/world.js` | Registre ECS : entités, composants (`Map` nom → `Map` id → données), `query()`, `tick()` | aucun |
| `src/core/eventBus.js` | Bus : `emit()` met en file, `flush()` livre en fin de tick | aucun |
| `src/core/loop.js` | Boucle à pas fixe (5 t/s), retourne `{speed}` pour pause/vitesse | `performance`, `requestAnimationFrame` |
| `src/core/terrain.js` | Grille 2D hors ECS (`get/set/isWalkable`), génération (montagne, rivière à gués, lacs, bosquets, veines de minerai, **grottes scellées + couloirs sinueux** creusés dans la montagne *après* la validation de jouabilité, avec marge de roche pour ne pas fragmenter la surface — à découvrir au pic), `largestWalkableRegion` | `tiles.json` |
| `src/core/random.js` | `createRandom(seed)` — RNG à graine (mulberry32, graine texte hachée FNV-1a), `randomSeedText()` pour une graine tirée au hasard | aucun |
| `src/core/pathfinding.js` | `findPath(terrain, from, to)` — A* 8-directionnel, Chebyshev, file de priorité en tas binaire (entrées périmées ignorées au dépilement) | terrain |
| `src/core/jobBoard.js` | File de jobs : `post/claim/release/cancel/markUnreachable/resetUnreachable/complete/hasJobAt/hasAvailableJobs` | aucun |
| `src/core/zones.js` | `Zone` : ensembles de cases peintes avec étiquette optionnelle `kind` (stockages typés, champs, tombes, infirmerie, chambres) | aucun |
| `src/core/spawn.js` | `spawnFromDefinition(world, def, position)` — instancie une définition JSON | world |
| `src/systems/*` | Toute la logique de jeu (voir ordre du tick ci-dessous) | core, events, data |
| `src/events/events.js` | Constantes des types d'événements | aucun |
| `src/data/*.json` | Contenu : créatures, objets, tuiles, plantes, recettes | — |
| `src/ui/*` | Rendu, journal, inspection, désignation, barre d'outils, objectifs de stock (`objectivesPanel.js` — lit `objective.status`, écrit `objective.target`), immigration (`immigrationPanel.js` — écrit le réglage `immigration {open, cap}`) ; **caméra** (`camera.js` — état d'affichage pur : coin haut-gauche en cases, zoom ×0,5/×1/×1,5/×2, conversions écran ↔ case, bornes ; jamais sauvegardée), `cameraControls.js` (flèches/ZQSD/WASD, molette ancrée, glissé clic droit/molette, −/+/Recentrer, C), `minimap.js` (relief + nains/hostiles + cadre de vue, clic = recentrer ; masquée si la carte tient à l'écran). `renderer.js` pré-rend le terrain dans un calque hors écran (seules les cases changées sont redessinées — auto-réparable après chargement, y compris d'une carte d'une autre taille) et ne dessine que `camera.visibleRange()` | world (lecture), jobBoard/zones/objectifs (intentions joueur) |
| `src/save.js` | Sauvegarde/chargement : instantané JSON **versionné** (`SAVE_VERSION`, migrations `vN → vN+1` dans `MIGRATIONS`, format plus récent refusé) de l'état durable (composants, terrain, zones, jobs, **réglages du joueur** `settings {priorities, objectives}`, méta `{seed, tick}`) ; purge les composants volatils sauf les hystérésis (`sleeping`, `tantruming`), repose les objets portés au sol, déclaime les jobs. Restaure les réglages **en place** (les systèmes en gardent la référence) | world, terrain, jobBoard, zones |
| `src/systems/registerSystems.js` | **Seule déclaration de l'ordre du tick** : `registerSystems(world, {terrain, jobBoard, eventBus, zones, data, random, goblinSpawner, migrants, randomEvents, objectives, priorities})` ; les systèmes de « monde » optionnels ne sont enregistrés que si leur réglage est fourni. Retourne `{goblinSpawn}` pour le HUD | tous les systèmes |
| `src/main.js` | Assemblage : fetch des data, graine (`createRandom`), `registerSystems`, spawn initial, UI, boucle, boutons Sauver/Charger (localStorage `dwarf.save`) | tout |

## Ordre du tick (déclaré dans `src/systems/registerSystems.js` — ne pas réordonner sans raison)

`Season → Freeze → Needs → Attrition → Morale → Intoxication → Condition → GoblinSpawn → Migrant → RandomEvent → Wildlife → Caravan → Governance → Steward → Military → Arbiter → JobAssignment → Eating → Drink → Sleep → Socialize → Rescue → Heal → Flee → Fight → Garrison → Brawl → Tantrum → Dig → Chop → Haul → Perish → Grave → Equip → Build → Craft → Demolish → Farm → Fish → Hunt → Skill → Hostile → Combat → Injury → Movement → Trap → JobAlert → Chronicle`

Logique : la saison avance, les besoins montent, le moral encaisse, l'intendance réconcilie les objectifs de stock (poste/retire les jobs de craft avant l'arbitrage, pour qu'ils soient réclamables au même tick), l'arbitre décide, les exécutants agissent, les hostiles répliquent, l'errance en dernier.

**Saisons** (`seasonSystem.js`, en tête du tick) : un compteur sur une entité-composant singleton `season {ticks, index}` (sérialisée nativement) cycle printemps→été→automne→hiver (600 ticks chacune) et émet `season.changed`. L'helper `isWinter(world)` (lecture seule) est lu par `farmSystem` (croissance suspendue), `freezeSystem` (gel des berges) et `migrantSystem` (arrivées suspendues). Aucun état persistant sur les nains : tout redevient normal au dégel.

**Gel hivernal** (`freezeSystem.js`, juste après `seasonSystem`) : à l'entrée de l'hiver, une fraction (`FREEZE_RATIO = 0,6`) des cases `water` du terrain devient `ice` (non marchable, non buvable, non pêchable, glyphe/couleur distincts) ; le reste demeure de l'eau libre. Au dégel, toute la glace redevient `water`. L'état vit **dans le terrain** (sérialisé) : la présence de glace fait office de marqueur « déjà gelé cet hiver », donc le gel ne se rejoue qu'une fois. RNG injectable (dernier argument). `drinkSystem` ne bloque plus l'hiver globalement : on boit à toute eau libre atteignable (`touchesWater` ignore la glace), le puits restant toujours sûr.

**Événements aléatoires** (`randomEventSystem.js`, parmi les systèmes de « monde », après `MigrantSystem`) : calqué sur `goblinSpawnSystem` — entité-composant singleton `randomEvents {ticks, countdown, cooldowns}` (sérialisée nativement), intervalle jitteré, RNG injectable en dernier argument. À chaque rendez-vous, tirage pondéré dans une table de données (`src/data/events.json`) filtrée par conditions (`minPopulation`/`maxPopulation`/`minCrops`) et cooldown par événement ; sans événement éligible, rien ne se passe. Chaque effet se branche sur l'existant (santé, cultures, `spawnFromDefinition` d'hostile/nain, `terrain.set`) et émet un fait accompli dédié (`event.*`) annoncé par `eventLog`. Placé tôt car il peut faire apparaître hostiles/migrants et modifier le terrain avant les systèmes qui les traitent.

**Chronique** (`chronicleSystem.js`, en fin de tick) : tient la « légende » de la colonie sur une entité-composant singleton `chronicle` (compteurs + hauts faits bornés + jalons franchis + `ended`, sérialisée nativement, survit au save/load). Deux modes : (a) s'abonne dans son constructeur aux faits accomplis du bus (`migrant.arrived`, `dwarf.died`, `goblin.slain`, `item.crafted`, `dwarf.befriended`/`fell-out`, `season.changed`) pour l'agrégation narrative ; (b) son `update` lit le monde chaque tick pour les jalons dérivés (pic de population, richesse) et émet `colony.ended` une seule fois à l'extinction (plus aucun `worker`, garanti par le flag `ended`). `chronicleScore(chronicle)` donne le score agrégé (lecture seule). L'UI `legendPanel.js` lit `chronicle` sans jamais l'écrire.

**Faune et chasse** (G22) : `wildlifeSystem.js` (systèmes de « monde », option `wildlife`) maintient un gibier de surface — singleton `wildlife {ticks, nextCheck}`, harde initiale au 1ᵉʳ tick puis un arrivant par rendez-vous (300 ticks) par les bords, plafond `surface / 500` (min. 2), rien en hiver. `huntSystem.js` (option zone `huntingGrounds`) : jobs `hunt`, poursuite, jobs de découpe ; `death.js` laisse la carcasse du gibier (`game.carcass`) et émet `animal.killed`. Les hostiles ne ciblent que `worker` : le gibier n'est jamais une cible pour eux.

**Santé durable** (J34, `conditionSystem.js`, après l'ivresse) : compteur d'exposition durable `exposure {miasma, chill, malnutrition}` (+1 par tick de cause, −1 sinon) — cadavre `rotten` à ≤ 4 cases, hiver hors de portée d'un brasero (`comfort`), faim au maximum — ; au seuil (`ILLNESSES`), maladie `condition {type, severity}` (`dwarf.fell-ill`), qui décroît d'elle-même (0,1/tick, ×4 à l'infirmerie, × `bed.recoveryMultiplier` en dormant dans un lit) jusqu'à `dwarf.recovered`. Une blessure soignée (`dwarf.healed`) laisse une séquelle permanente `scar {label}` une fois sur deux (`dwarf.scarred`). `workEffort` : ×0,6 malade, ×0,85 séquelle ; pensées `fellIll`/`recovered`/`scarred`.

**Gouvernance** (J35, `governanceSystem.js`, option `governance`, juste avant l'intendant) : un chef unique (`chief {}`), le nain le plus sociable, nommé dès 3 nains et remplacé s'il meurt (`chief.appointed`). Singleton `governance {countdown, mandate}` : à échéance, le chef impose un **mandat** sur une recette réalisable (son atelier existe) — `{recipe, quantity, target = stock + quantity, ticksLeft}` (`mandate.issued`) —, reflété chaque tick sur `objective.mandate` ; l'intendant vise `max(objective.target, objective.mandate.target)` sans connaître la notion de mandat. Cible atteinte → `mandate.fulfilled`, échéance dépassée → `mandate.failed` ; le moral de **tous** les nains en garde une pensée (`mandateFulfilled` +10 / `mandateFailed` −10, événements `everyone` de `moraleSystem`).

**Milice** (J32) : le joueur tient un registre `military {soldiers, onDuty}` (réglage sauvegardé, écrit par la fiche du nain et le panneau Militaire) ; `militarySystem.js` (juste avant l'arbitre) en dérive le marqueur `soldier {onDuty}` à chaque tick (auto-réparable, `soldier.enlisted/discharged` aux transitions, morts purgés du registre). L'arbitre ne fait jamais fuir un soldat, l'engage à 14 pas et l'envoie en `garrison` s'il est au poste (`garrisonSystem.js`, zone `barracks`). L'aptitude `combat` (catégorie de `SKILL_BY_JOB.train`) monte à l'entraînement et à chaque coup porté (+5 XP), et ajoute +1 dégât par niveau dans `combatSystem`. **Pièges** : tuile `trap` (recette `trap`, installée comme une porte) ; `trapSystem.js`, après tous les déplacements, frappe (12) le premier hostile posé dessus puis redevient du sol (`trap.sprung {x, y, killed}`).

**Caravanes** (G23, `caravanSystem.js`, option `caravan` = table `src/data/caravan.json`) : singleton `caravan {countdown, visit}`. (1) **Étal** : tant que le **comptoir** (stockage typé `trade`) a de la place, toute marchandise `tradeGood` qui n'est pas « encore utile » (arme/armure alors qu'un nain a l'emplacement vide) y est portée par un `haul` à **destination imposée** (`job.destination`). (2) **Visite** : au compte à rebours, sans comptoir → `caravan.missed {reason}` et nouvel essai après `retryDelay` ; sinon le marchand (`creatures.merchant`, neutre) part d'un bord, suit son chemin (stocké dans la visite), puis reste `stay` ticks au comptoir : il achète chaque `tradeGood` posé dessus (`value`, ×`masterworkMultiplier` pour un chef-d'œuvre) et dépense aussitôt le crédit en offres de la table, à tour de rôle (`trade.completed {sold, value, bought}`), puis repart (`caravan.left {reason, sold, earned}`). Pas de visite en hiver ni pour une colonie éteinte. `caravanStatus(world)` sert au HUD.

**Biomes** (I31) : `generateTerrain(w, h, tiles, random, generation)` reçoit les paramètres du biome (`biomes.json` → `generation`, fusionnés avec `DEFAULT_GENERATION` de `terrain.js` : ratios de montagne, densités/remplissages de rochers, bosquets, lacs, veines, **gemmes** — creusées au cœur de la montagne —, largeur de rivière). Le biome est choisi à l'embarquement (ou tiré avec la graine), sa `palette` colore le sol (`drawTerrain(…, palette)`, `renderer/minimap.setPalette`) et son id est sauvegardé dans les méta (`biome`). Le butin de minage est déclaré par tuile (`tiles.json` → `drop`) : `DigSystem` et l'outil Creuser le lisent.

**Débarquement** (`embarkSetup.js`) : `chooseEmbarkSite(terrain, region, random)` échantillonne la région praticable, écarte les bords (gobelins), exige assez de place, et retient le site qui minimise distance à l'eau + distance à la roche ; nains et vivres sont posés dans un rayon de 4 autour (`populateColony` reçoit ces cases). Carte du jeu : 80×50 (`GRID` dans `main.js`) ; la génération est pilotée par densités, donc indépendante de la taille.

**Progression des aptitudes** (`skillSystem.js`, juste après les exécutants de jobs) : les systèmes de jobs appellent `gainExperience(world, id, jobType)` à côté de `workEffort` (1 XP par tick de travail, composant `experience {catégorie: xp}`) ; `SkillSystem` convertit l'XP en niveaux de `skills` via `LEVEL_THRESHOLDS` (plafond `MAX_SKILL_LEVEL = 5`), sans jamais faire régresser un niveau, et émet `dwarf.leveled-up {entityId, skill, level}`. Un spécialiste de naissance démarre son XP au seuil de son niveau. Le gain de vitesse reste porté par `skillFactor`.

**Chef-d'œuvre** (`craftSystem.tryMasterwork`, H27) : à l'achèvement d'une pièce portant `weapon` ou `armor`, tirage (RNG injecté) contre `masterworkChance` (`workEffort.js`, par niveau d'artisanat : nul jusqu'au niveau 2). Succès → stat ×1,5 (au moins +1), composant `masterwork {maker}`, teinte dorée, `masterwork.crafted {entityId, itemId, label}` (moral `masterwork` +20, journal marquant, chronique `masterworksLog`). La chronique compte toute fabrication en `crafted` et les vrais chefs-d'œuvre en `masterworks`.

**Immigration** (`migrantSystem.js`) : calendrier dans l'entité-composant singleton `immigration {ticks, nextCheck}` ; à chaque rendez-vous (hors hiver), lit le réglage du joueur `{open, cap}` (`defaultImmigration()`, plafonné par `MAX_POPULATION`). Colonie sans surplus de nourriture → `migrants.turned-away {reason: 'famine'}` ; accueil fermé → `{reason: 'closed'}` ; plafond joueur atteint → rien (choix assumé du joueur).

## Où placer du nouveau code

| Type de changement | Où |
|---|---|
| Nouveau service générique (sans règle de jeu) | `src/core/` |
| Nouvelle mécanique / règle de jeu | nouveau système dans `src/systems/` + enregistrement dans `registerSystems.js` |
| Nouveau type de job | voir skill `jobs` |
| Nouvelle activité (comportement de nain) | voir skill `comportements` |
| Nouveau contenu (créature, objet, recette…) | `src/data/*.json`, voir skill `contenu` |
| Nouvel événement | constante dans `src/events/events.js` + abonné (journal : `src/ui/eventLog.js`) |
| Nouvel outil joueur | bouton dans `index.html` + mode dans `src/ui/designation.js` |
| Helper partagé entre systèmes | module dans `src/systems/` (ex. `jobMovement.js`, `workEffort.js`, `materials.js`) |

## Patterns transverses à respecter

- **Hasard** : tout tirage passe par un `random` injecté (dernier argument, défaut `Math.random`) — systèmes (`this.random`), `generateTerrain(w, h, tiles, random)`, `randomEdgeTile(terrain, movement, random)`, `assignAptitude/assignPersonality(world, id, random)`, `populateColony(..., random)`. `main.js` injecte `createRandom(seed)` : une partie entière se rejoue à l'identique (voir `tests/seed.test.js`). L'état du RNG (`random.getState()/setState()`) est sauvegardé dans les méta (`rngState`) : une partie rechargée poursuit exactement la même histoire (`tests/seed.test.js`, rechargement à plusieurs ticks).
- **État durable** : un calendrier ou compteur de système vit dans une entité-composant singleton (`season`, `invasion`, `randomEvents`, `immigration`, `chronicle`, `wildlife`, `caravan`, `moraleClock` — horloge des pensées) via un `stateOf(world)` paresseux — jamais dans un champ du système.

- **Déplacement de job** : toujours via `approach(world, terrain, entityId, currentJob, destination, 'onto'|'adjacent')` de `src/systems/jobMovement.js` — jamais de pathfinding ad hoc dans un système de job.
- **Marqueur + événement de transition** : pour signaler l'entrée/sortie d'un état (fuite, rage, sommeil), poser/retirer un composant-marqueur (`fleeing`, `tantruming`, `sleeping`) et n'émettre l'événement qu'à la transition.
- **Hystérésis** : un état qui ne doit pas osciller (sommeil, crise) a un seuil d'entrée et un seuil de sortie distincts, arbitrés dans `arbiterSystem.js`.
- **Objets portés** : composant `carrying {itemId, destination?}` ; l'objet porté perd son composant `position`. Le lâcher générique est géré par `HaulSystem.dropOrphanedItems` — un job qui légitime un port doit exposer l'id via `job.itemId`, `job.producedId` ou `currentJob.materialId`.
- **La mort passe par `kill()` de `src/systems/death.js`** quelle qu'en soit la cause (combat, inanition, causes futures) : cadavre (composant `corpse`), job relâché, charge lâchée, **équipement lâché au sol**, événement `dwarf.died {name, x, y, cause}` (ou `goblin.slain`). Ne jamais dupliquer cette logique.
- **L'équipement** (`src/systems/equipSystem.js`) : le composant `equipment {weapon, armor}` référence les items portés (arme/armure, sans `position` tant qu'ils sont équipés). Un job `equip` auto-posté (comme le haul) envoie un nain oisif ramasser une arme/armure libre. `combatSystem` lit `equipment` : dégâts = base + arme, encaissés = `max(1, dégâts − armure)`.
- **Les cadavres pourrissent et s'enterrent** (`src/systems/graveSystem.js`) : le composant `corpse` vieillit (`decay`), passe `rotten` au seuil (`corpse.rotted` + malus de moral de proximité dans `moraleSystem`), et un job `bury` vers une case de la zone `graves` le transforme en `buried` (`corpse.buried` + apaisement du moral). Le haul générique ignore les `corpse`.
