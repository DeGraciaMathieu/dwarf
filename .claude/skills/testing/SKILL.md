---
name: testing
description: Use when écrivant ou lançant des tests pour Dwarf — commande, philosophie macro, harnais partagé, et où placer un nouveau test.
auto_invoke: true
---

# Tests de Dwarf

- **Commande** : `npm test` (alias de `node --test tests/`). Rapide (~2 s), lancé aussi par le hook Stop du projet.
- **Philosophie : tests macro de comportement.** On monte une colonie sur un terrain contrôlé, on la fait tourner N ticks, on vérifie les *faits observables* : terrain muté, événements émis, entités vivantes, séquences (`['récolte', 'repas']`). On ne teste **pas** les détails d'implémentation (pas de test de getter, pas d'assertion sur la forme interne d'un composant).
- Le hasard (errance, génération) est toléré : scénarios contraints (terrains étroits, taux à 0) et bornes tolérantes (`> fast * 1.6`, moyenne sur 5 cartes) plutôt que valeurs exactes. Pour un scénario exact, injecter `random` (`setupColony(terrain, { random: createRandom('graine') })`) : tout le tick devient reproductible.

## Harnais partagé — `tests/helpers.js`

| Helper | Rôle |
|---|---|
| `setupColony(terrain, {goblinSpawner, migrants, randomEvents, objectives, priorities, random})` | monde complet via `registerSystems` (même ordre que le jeu) ; retourne `{world, bus, jobBoard, stockpiles, farms, terrain, run(ticks), collect(event)}`. Options opt-in : `randomEvents: {table, definitions}` enregistre `RandomEventSystem` (voir `eventDefinitions()`) |
| `makeTerrain(rows)` | terrain depuis un dessin ASCII : `#` mur, `T` arbre, autre sol |
| `openTerrain(w, h)` | plaine vide |
| `addDwarf(world, x, y, overrides)` | nain complet ; overrides : `name, hunger, hungerRate, fatigue, fatigueRate, health, morale, courage, skills` (sans `skills`, pas de composant d'aptitudes) (taux à 0 par défaut → besoins figés, scénarios déterministes) |
| `addGoblin / addBread / addLog / addBed / addMushroom / addBrewery / addBeer` | entités usuelles |
| `entitiesAt(world, component, x, y)` | requête positionnelle |
| `data` | les JSON de `src/data/` chargés (`tiles`, `items`, `plants`, `recipes`, `creatures`, `embark`, `events`) |
| `eventDefinitions()` | `{beast, dwarf, plant}` pour `RandomEventSystem` dans les tests |
| `colony.collect(EVENTS.X)` | tableau vivant des payloads reçus — l'outil principal d'assertion |

`setupColony` ne déclare plus l'ordre des systèmes : il appelle `registerSystems` (`src/systems/registerSystems.js`), comme `main.js`. Un nouveau système s'enregistre à un seul endroit.

## Mapping fichier → périmètre

| Fichier | Couvre |
|---|---|
| `tests/core.test.js` | ECS, bus, A* (dont oracle BFS sur cartes générées et grande carte ouverte), génération de terrain, régions connexes |
| `tests/jobs.test.js` | dig, chop, haul, build, craft : nominal, inaccessible, interruption |
| `tests/survival.test.js` | faim/repas, sommeil/lits/soins, priorités de l'arbitre côté besoins |
| `tests/behaviors.test.js` | poursuite, fuite, combat, mort, moral, crise de nerfs |
| `tests/colony.test.js` | intégration : colonie complète sur carte générée, bataille, boucle de nourriture |
| `tests/save.test.js` | sauvegarde : aller-retour, objets portés, volatils vs hystérésis, reprise de simulation, réglages du joueur (priorités, objectifs), méta (graine, durée), calendrier d'immigration, migration v1, format futur refusé |
| `tests/skills.test.js` | progression des aptitudes (J33) : gain de niveau à l'usage + journal, accélération mesurée, spécialiste sans régression, plafond, créature sans aptitudes, interruption, sauvegarde (`addDwarf(world, x, y, { skills: {...} })` pose le composant `skills`) |
| `tests/masterwork.test.js` | chef-d'œuvre (H27) : maître forgeron + tirage forcé → épée majorée, fierté ; artisan peu qualifié jamais ; tirage raté ; bière exclue ; chronique + sauvegarde ; migration v2 → v3 de la chronique |
| `tests/camera.test.js` | caméra (K37) : bornes, petite carte centrée, zoom ancré sous le curseur, niveaux bornés, centrage, redimensionnement |
| `tests/designationScale.test.js` | désignation : la case visée suit la caméra (taille d'affichage, zoom) |
| `tests/hunting.test.js` | chasse (G22) : gibier ignoré sans zone et par les gobelins, traque + carcasse, arme qui accélère, bête sortie de zone, proie inaccessible puis atteinte par un pont, découpe à la cuisine (3 viandes + 1 cuir) ou attente sans cuisine, viande mangée et cuisinée, armure de cuir enfilée, faune (harde, renouvellement, hiver, sauvegarde). Options : `setupColony(terrain, { wildlife: true })`, zone `colony.huntingGrounds` |
| `tests/health.test.js` | santé durable (J34) : miasmes (exposition prolongée vs brève), froid hivernal vs brasero, malnutrition, effort réduit, guérison (seul < infirmerie < lit), séquelle après un vrai soin, sauvegarde |
| `tests/governance.test.js` | gouvernance (J35) : chef le plus sociable + succession, pas de chef sous 3 nains, mandat honoré (brassage posté, cible du joueur intacte, pensée collective), mandat manqué faute d'ingrédient, aucune recette réalisable, mandat sauvegardé. Option `setupColony(terrain, { objectives: defaultObjectives(), governance: true })` |
| `tests/biomes.test.js` | biomes et ressources (I31) : chaque biome jouable sur 6 graines (connexité, eau, roche, site de débarquement), paysages distincts (arbres, eau, gemmes), gemme creusée → objet de troc, blé semé/récolté/brassé, culture sauvegardée, récolte abondante par plante |
| `tests/military.test.js` | milice (J32) : soldat qui tient vs civil qui fuit, engagement à plus longue portée, enrôlement/renvoi + sauvegarde du registre, caserne (une case chacun, entraînement), sans caserne/hors service, soldat aguerri plus efficace, soldat mort purgé, pièges (frappe et se désarme, tue, ignore les nains, fabrication). Option `setupColony(terrain, { military: defaultMilitary() })`, zone `colony.barracks` |
| `tests/caravans.test.js` | caravanes (G23) : arrivée + achat + assortiment de valeur égale, étal (surplus porté, besoin respecté), sans comptoir puis avec, départ propre, rythme des visites, chef-d'œuvre ×3, visite sauvegardée, marchand tué, hiver, comptoir dégagé du troc. Option `setupColony(terrain, { caravan: {...data.caravan, firstVisit: 10, …} })`, comptoir = `colony.stockpiles.add(x, y, 'trade')` |
| `tests/seed.test.js` | graine : carte identique à graine égale, partie complète rejouée à l'identique (3000 ticks), graines distinctes → colonies distinctes, **partie sauvegardée puis rechargée (avec l'état du hasard) identique à la partie ininterrompue** — le garde-fou contre tout état durable oublié dans un champ de système |
| `tests/doors.test.js` | portes : marchabilité selon l'allégeance, fabrication en tuile, forteresse étanche |
| `tests/migrants.test.js` | migrants : conditions d'attractivité, plafond, colonie morte ; contrôle joueur (C12) : accueil fermé, plafond joueur, réouverture, refus pour famine journalisé (`setupColony(terrain, { migrants: true, immigration: {open, cap} })`) |
| `tests/starvation.test.js` | inanition : agonie, sauvetage, érosion du moral, deuil des témoins |
| `tests/invasions.test.js` | vagues de gobelins : rareté/espacement, progression lente, proportionnalité à la population, accalmies, persistance en sauvegarde (spawn aléatoire — `setupColony(terrain, { goblinSpawner: true, random })` injecte un RNG déterministe ; `() => 0.5` neutralise jitter/accalmie/spéciaux) |
| `tests/bridges.test.js` | ponts : traversée ouverte à tous, réveil des chantiers d'outre-rivière |
| `tests/fishing.test.js` | pêche : production continue, poisson mangé, annulation par un pont, persistance |
| `tests/randomEvents.test.js` | événements aléatoires : déclenchement/effet, cooldown (blocage puis relâche), condition non satisfaite, épidémie, reproductibilité (RNG seedé), persistance |
| `tests/thirst.test.js` | soif : boire à la berge, priorité, renoncement sans eau, mort de soif |
| `tests/beer.test.js` | bière : brassage à la brasserie, atelier typé, pénurie relancée par la récolte, préférence bière + moral |
| `tests/eventLog.test.js` | journal : résilience aux entités détruites avant le flux (mort dans le tick de l'annonce) |
| `tests/graves.test.js` | tombes : enterrement d'un cadavre, exclusion du haul, putréfaction + moral, apaisement à l'enterrement |
| `tests/masonry.test.js` | taille de pierre : atelier de taille bâti à la menuiserie, meuble taillé dans la pierre, ingrédient `stone` exigé |
| `tests/forge.test.js` | forge : épée forgée depuis le minerai, nain qui s'équipe, arme/armure en combat, équipement lâché à la mort |

## Ajouter un test

1. Choisir le fichier selon la table (nouvelle feature transverse → scénario d'intégration dans `colony.test.js` *en plus* du test ciblé).
2. Terrain minimal qui contraint le scénario (couloir 1 case de haut pour forcer un trajet, taux de besoin à 0 sauf celui étudié).
3. Poser les `collect()` **avant** `run()`.
4. Trois cas pour une mécanique : nominal, empêché (inaccessible/occupé/pénurie), interrompu (gobelin ou faim en cours de route).
5. `npm test` doit être vert avant de déclarer la tâche finie — et les scénarios de validation d'un chantier restent dans la suite, ils ne sont jamais jetés.
6. Un PRD comportemental (ceux de `docs/prd/`) doit avoir au moins un scénario : tenir à jour la table `tests/COVERAGE.md` (PRD → fichier).
