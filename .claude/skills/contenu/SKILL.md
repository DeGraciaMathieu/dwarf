---
name: contenu
description: Use when ajoutant ou modifiant du contenu de Dwarf (créatures, objets, meubles, tuiles, plantes, recettes) — tout vit dans src/data/*.json.
auto_invoke: true
---

# Contenu piloté par les données

Une définition = `{glyph, color, components: {...}}`. `spawnFromDefinition` (`src/core/spawn.js`) instancie position + renderable + un `structuredClone` de chaque composant. **Le comportement découle des composants présents** — pas du fichier d'origine.

## Les fichiers de données

| Fichier | Contient | Chargé par |
|---|---|---|
| `creatures.json` | `dwarf` (+ pool `names`, composant `skills` d'aptitudes), archétypes hostiles `goblin`, `brute` (coriace), `archer` (`combat.range`), `chief` (`leader`, aura de dégâts) ; bêtes errantes des événements aléatoires : `wolf`, `boar`, `bear`, et `dragon` (`predator` : cible tout être vivant, énorme santé). Les bêtes portent un `label` FR pour le journal ; **gibier** : `deer` — neutre (pas de `hostile`), composant `game {label, carcass}` où `carcass` est une définition d'objet complète (sa propre `carcass {label, yields: [{item, count}]}`) ; tout gibier déclaré est géré par `wildlifeSystem.js` | `main.js` (spawn initial), `goblinSpawnSystem.js`, `migrantSystem.js`, `randomEventSystem.js` |
| `items.json` | `bread`, `log`, `stone`, `ore`, `mushroom`, `fish`, `beer`, `corpse`, `workshop`, `brewery`, `masonry`, `forge`, `bed`, `brazier`, `door`, `bridge`, `stoneBed`, `stoneDoor`, armes `sword`/`axe`/`spear`, armures `mail`/`plate`/`shield` | `main.js`, systèmes producteurs |
| `tiles.json` | `floor`, `wall`, `ore`, `tree`, `door`, `water`, `ice` (eau gelée d'hiver, posée par `freezeSystem`), `bridge` — `{glyph, color, walkable, blocksHostiles?}` | `terrain.js`, `renderer.js` |
| `plants.json` | `mushroom` — `{young, mature, growthTicks}` | `farmSystem.js` |
| `recipes.json` | ateliers/meubles/équipements — `{label, ghost?, craftTicks, produces, workshop?, installsTile?, site?, ingredient?, consumable?, requires?}` ; `requires: { workshop }` = palier de progression (`recipeGate.js`, lu par steward et `designation.js`) ; `yieldsFromIngredient: true` = le rendement vient de l'ingrédient consommé (`<ingredient>.yields`), sans `produces` (modèle : `butcher` découpe une `carcass`) | `craftSystem.js`, `designation.js`, `stewardSystem.js` |
| `tiles.json` → `drop` | butin d'une roche creusée (`wall` → `stone`, `ore` → `ore`, `gem` → `gem`) ; une tuile avec `drop` est creusable | `digSystem.js`, `designation.js` |
| `tiles.json` → `trap` | piège à pointes (J32) : marchable par tous, déclenché par `trapSystem.js` sur un hostile ; posé par la recette `trap` (`installsTile`) | `trapSystem.js` |
| `biomes.json` | biomes (I31) : `{label, description, generation: {…surcharges de DEFAULT_GENERATION}, palette: {ground[5], accent, minimap}}` — ajouter un biome = une entrée, aucune ligne de code | `main.js` (embarquement → `generateTerrain`), `embarkScreen.js`, `renderer.js`, `minimap.js` |
| `plants.json` | cultures (I31) : `{label, young, mature, growthTicks, produce}` (`produce` = clé d'`items.json`) ; une case de champ étiquetée (`farms.add(x, y, 'wheat')`, outil `farm:<plante>`) sème cette plante, sinon `mushroom` | `farmSystem.js` |
| `caravan.json` | caravane marchande (G23) : `firstVisit`, `interval`, `stay`, `retryDelay` (ticks), `masterworkMultiplier`, `offers: [{item, price, label}]` (biens laissés en échange — jamais des `tradeGood`, pour éviter tout rachat) ; la valeur des marchandises vendables est dans `items.json` (`tradeGood {value}`) | `caravanSystem.js` |
| `embark.json` | choix d'embarquement : `profiles` (`{id, label, description, default?, dwarves, items: [{item, count}]}`) et `difficulties` (`{id, label, description, default?, resourceMultiplier, waveParams}`) | `main.js` (via `embarkScreen.js` → `embarkSetup.js` et config de `goblinSpawnSystem`) |
| `events.json` | événements aléatoires : `{firstCheck, checkInterval, jitter, events: [{id, weight, cooldown, conditions, effect}]}` ; `effect.type` ∈ `plague`/`spawnBeast`/`harvestBoon`/`harvestBlight`/`specialArrival`/`caveIn` | `randomEventSystem.js` |

## Quel composant déclenche quel système

| Composant | Effet |
|---|---|
| `hunger`, `thirst`, `fatigue`, `social` | besoins qui montent (`needsSystem`), activités eat/drink/sleep/socialize ; faim et soif au maximum tuent (`attritionSystem`) |
| `relationships` | affinités par nain `{affinities: {entityId: score}}` ; se tissent en socialisant, chutent en rixe (`socializeSystem`) ; deuil renforcé à la mort d'un ami (`moraleSystem`) |
| `personality` | `{sociability, temper}` tiré au spawn (`assignPersonality`, 0,5 = neutre) : `sociability` module besoin social + vitesse des liens ; `temper` module les rancunes et conditionne la bagarre d'ivrogne (`arbiterSystem`/`brawlSystem`) |
| `morale` | humeur, ralentissement, crises (`moraleSystem`, `tantrumSystem`) |
| `thoughts` | `{list}` de pensées horodatées expirantes déposées par `moraleSystem.remember()` à chaque effet de moral (registre d'affichage lisible dans l'inspection) ; `morale.value` reste l'accumulateur |
| `health` + `combat` | peut frapper/mourir (`combatSystem`) ; `combat.courage` (nains) départage fight/flee ; `combat.range` (défaut 1) porte l'attaque à distance (archer) |
| `injury` | posé par `combatSystem` quand un nain tombe sous le seuil de blessure (`{bleeding, incapacitated}`) : incapacité + saignement (`injurySystem`), secours/soin via activités `rescue`/`heal` et Zone `infirmary` |
| `leader` | aura : tant qu'un porteur vivant existe, les hostiles frappent plus fort (`combatSystem.commandBonus`) |
| `worker` | arbitré par l'arbitre, prend des jobs, ciblé par les gobelins |
| `skills` | niveaux d'aptitude par catégorie (`mining`, `woodcutting`…) ; accélèrent le job correspondant via `workEffort` (mapping `SKILL_BY_JOB`) ; une spécialité est tirée au spawn (`assignAptitude`) ; les niveaux montent par la pratique (`experience`, `skillSystem.js`, plafond 5) |
| `intoxication` | ébriété : monte à la bière (`drinkSystem`), redescend (`intoxicationSystem`) ; au seuil pose le marqueur d'hystérésis `drunk` (travail ×0,5 via `workEffort`, cherche la bagarre via l'arbitre). `provoked {by, ttl}` (frappé au poing) déclenche la riposte |
| `wander` | erre quand `activity === 'wander'` |
| `hostile` | poursuit les workers (`hostileSystem`) ; garde une `chaseMemory` (dernière position vue + TTL) pour poursuivre hors de vue avant d'oublier ; déclenche fuite/combat |
| `item` | transportable au stock, cassable en crise de nerfs |
| `food` | mangeable (détruit au repas) ; le marqueur `cooked` (plat préparé) accroît le gain de moral au repas (`ateMeal` 20 vs `ate` 10, choisi dans `moraleSystem` via la charge utile de `dwarf.ate`) |
| `cookable` | ingrédient des recettes `ingredient: 'cookable'` (cuisine) : posé sur `mushroom` et `fish` |
| `cooked` | marqueur du plat préparé (produit `meal`) : nutrition supérieure au cru + bonus de moral au repas |
| `perishable` | `{freshness, decay}` : le plat se gâte au fil du temps (`perishSystem`) et disparaît à 0 (`food.spoiled`) — sauf rangé dans un stockage `pantry` (garde-manger), qui le conserve ; le haul y range les périssables en priorité |
| `drink` | buvable : un assoiffé le préfère à la berge, +15 de moral (`drinkSystem`) |
| `buildMaterial` | consommé par les jobs `build` et `craft` (ingrédient par défaut) |
| `brewable` | ingrédient des recettes `ingredient: 'brewable'` (bière) |
| `stone` | pierre lâchée en creusant : à la fois `buildMaterial` (murs) et ingrédient des recettes `ingredient: 'stone'` (atelier de taille) |
| `ore` | minerai lâché en creusant une tuile `ore` (veine) : rangé au stock, ingrédient des recettes `ingredient: 'ore'` (forge) |
| `weapon` / `armor` | équipement forgé (`weapon {damage}`, `armor {defense}`) ; sans `item` (non haulé) ; ramassé par un job `equip` et référencé par `equipment` |
| `equipment` | slots d'un nain `{weapon, armor}` (ids des objets portés) ; lu par `combatSystem` (bonus d'arme, atténuation d'armure), lâché au sol à la mort |
| `bed` | dortoir : récupération ×`recoveryMultiplier`, soin `heal`/tick (`sleepSystem`) |
| `comfort` | meuble de confort (brasero) : `{range, bonus}` ; réchauffe en drift le moral des nains à portée (`moraleSystem.comfortOfHome`), un seul bonus par nain |
| `well` | meuble puits (taillé à l'atelier de taille, pierre) : source d'eau que `drinkSystem` propose avant la berge et **qui ne gèle pas en hiver** — on y boit comme à une berge (sans ivresse) |
| `workshop` | site de fabrication requis par les jobs `craft` ; `type` (`carpentry`, `brewery`, `masonry`, `forge`, `kitchen`) doit correspondre au champ `workshop` de la recette (un atelier sans type accepte tout — anciennes sauvegardes). L'atelier lui-même se construit via une recette `craft` : `workshop` (sans champ `workshop` → fabriqué sur le chantier), `brewery`/`masonry`/`forge`/`kitchen` (`workshop: carpentry` → exigent un atelier de menuiserie) |
| `corpse` | dépouille qui vieillit (`decay`) : au seuil elle passe `rotten` (malus de moral de proximité) ; un job `bury` vers la zone `graves` la transforme en `buried`. Portée par `item` mais ignorée du haul générique (`graveSystem`) |
| `crop` | pousse puis se récolte (`farmSystem`) |
| `identity` | nom affiché (journal, inspection) — nains uniquement |

## Procédures

**Ajouter un gibier** : entrée dans `creatures.json` avec `game {label, carcass}` + `health` + `wander` — aucune ligne de code : `wildlifeSystem` le fait apparaître, la zone de chasse le fait traquer, la carcasse se découpe selon ses `yields`.

**Ajouter une créature** : entrée dans `creatures.json` avec les composants voulus (voir table). Hostile : `hostile` + `health` + `combat` — le spawn périodique est propre aux gobelins (`goblinSpawnSystem.js`), à généraliser si besoin. Amicale : `worker` + besoins + `identity` au spawn.

**Ajouter un objet/aliment** : entrée dans `items.json` (`item` pour qu'il soit rangé au stock, `food` pour qu'il soit mangé, `buildMaterial` pour la construction). Rien d'autre à faire si un système le produit déjà.

**Ajouter un meuble fabricable** :
1. `items.json` : le meuble, avec `item` (retiré à l'installation par `craftSystem.js`) + son composant fonctionnel (modèle : `bed`).
2. `recipes.json` : `{label (avec article : « un lit »), ghost, craftTicks, produces}`. Si le produit s'installe comme **tuile** au lieu d'un meuble (modèles : porte, pont), ajouter `installsTile: '<type de tuile>'` — le kit porté est détruit, `terrain.set()` pose la tuile et `resetUnreachable()` réveille les chantiers que le nouveau passage ouvre. Si la désignation vise autre chose que du sol (modèle : le pont sur l'eau), ajouter `site: '<type de tuile>'` ; l'installation se fait alors depuis une case adjacente.
3. `index.html` : bouton `data-tool="craft:<recette>"` — `designation.js` gère tous les modes `craft:*` génériquement.
4. Si le composant fonctionnel est nouveau, écrire le système qui l'exploite (modèle : lits dans `sleepSystem.js`).

**Ajouter un consommable fabriqué** (modèle : la bière) :
1. `items.json` : le produit (`item` + composant consommé, ex. `drink`) et l'atelier typé si nouveau (`workshop: {type}`, sans `item` : il n'est pas rangé au stock). Le poser passe par une recette `craft` (`produces: <atelier>`, sans champ `workshop` s'il se construit sur le chantier) + un bouton `data-tool="craft:<atelier>"`.
2. `recipes.json` : `{label, craftTicks, produces, ingredient (composant du matériau), workshop, consumable: true}` — pas de phase d'installation : le produit est posé au sol à l'atelier (événement `ITEM_CRAFTED`) puis rangé au stock par le haul.
3. Le piloter par objectif de stock : ajouter la recette à `OBJECTIVE_RECIPES` de `stewardSystem.js` — le `StewardSystem` poste/retire les jobs `craft` pour maintenir la cible, réglable dans le panneau Objectifs (`objectivesPanel.js`). Aucun nouveau code : toute recette `consumable: true` est éligible. Le comptage (`countStock`) ignore `position`, donc un objet **porté/équipé** (épée, cotte de mailles) compte dans le stock — l'intendant ne surproduit pas.

Les **armes/armures** suivent ce modèle : recettes `consumable: true` (forgées et déposées à la forge, sans case à désigner), pilotées par un objectif ; un nain oisif les ramasse ensuite via un job `equip`. Elles n'ont pas de bouton d'outil manuel.

**Ajouter un type de tuile** : `tiles.json` (`walkable` correct ; `blocksHostiles: true` pour bloquer les hostiles seulement — `isWalkable(x, y, {hostile})` et `findPath(..., {hostile: true})` en tiennent compte) + le placer dans la génération (`terrain.js`) ou via une recette `installsTile`.

**Ajouter une culture** : `plants.json` + l'aliment produit dans `items.json`. `farmSystem.js` est mono-culture (champignon) — le paramétrer par champ serait l'extension à faire.

**Ajouter un événement aléatoire** : entrée dans `events.json` (`{id, weight, cooldown, conditions, effect}`). Sans code neuf tant que `effect.type` réutilise un effet déjà câblé dans `randomEventSystem.js` (`plague`, `spawnBeast`, `harvestBoon`, `harvestBlight`, `specialArrival`, `caveIn`). `spawnBeast` porte un `roster: [{creature, weight}]` — tirage pondéré parmi des clés de `creatures.json` (poids faible = bête rare, ex. `dragon`). Un nouveau type d'effet = une méthode dans `randomEventSystem.js` + un fait accompli `event.*` dans `events.js` + son annonce dans `eventLog.js`. Les conditions supportées sont `minPopulation`/`maxPopulation`/`minCrops` (en étendre demande une clause dans `conditionsMet`).

**Ajouter un profil / une difficulté d'embarquement** : entrée dans `embark.json`. Un profil = `{id, label, description, dwarves, items: [{item, count}]}` (les `item` réfèrent des clés de `items.json`). Une difficulté = `{id, label, description, resourceMultiplier, waveParams}` où `waveParams` surcharge les constantes de menace de `goblinSpawnSystem` (`firstWaveDelay`, `baseInterval`, `minInterval`, `maxWaveSize`, `populationComfort` ; `{}` = valeurs par défaut). Marquer d'un `default: true` le profil/la difficulté présélectionnés. Aucun code neuf : `embarkScreen.js` liste les choix et `embarkSetup.js` peuple la colonie.

Après tout ajout : vérifier l'équilibrage en le testant dans un scénario (`tests/`), pas à l'œil.
