# PRD K37 — Une carte plus grande, une caméra pour l'explorer

**Lot :** K — Monde · **Point :** 37 · **Statut :** ✅ Fait · **Impact / Effort :** Très fort / Moyen

## Problème

La carte fait 40×25 cases et tient entière à l'écran. Sur une surface pareille, la montagne, la rivière, les bosquets et les grottes sont tassés ; les vagues gobelines surgissent presque au contact des nains ; et les chantiers qui demandent de la place (I31 biomes, G22 élevage, G23 caravanes, J32 militaire) n'ont pas où s'étendre. La simulation n'est pourtant pas le facteur limitant : mesurée sans interface, elle coûte ~0,5 ms/tick sur une carte de 128×80 (budget : 200 ms/tick à 5 ticks/s). Le frein, c'est l'affichage — tout dessiner à chaque image, et tout faire tenir dans le cadre.

## Objectif

Quadrupler la surface (80×50) et donner au joueur une **caméra** : se déplacer, zoomer, se repérer d'un coup d'œil, revenir à la colonie. La colonie débarque **groupée**, sur un site viable (eau et roche à portée), pour que l'agrandissement n'allonge pas les trajets vitaux.

## Périmètre

**Inclus**
- Carte de 80×50 générée par l'existant (densités par surface, aucune règle nouvelle).
- Caméra : défilement (flèches/ZQSD/WASD, clic droit ou molette-clic glissé), zoom (molette centrée sur le curseur, boutons −/+), bouton **Recentrer** sur la colonie.
- Rendu limité aux cases visibles (culling).
- **Mini-carte** cliquable : relief, nains, hostiles, cadre de la vue.
- Site de débarquement choisi près de l'eau et de la montagne ; nains et vivres posés autour.
- A\* sur tas binaire (les trajets s'allongent).

**Exclus**
- Biomes et ressources nouvelles (I31).
- Multi-niveaux (J36).
- Contrôles tactiles dédiés (pincer pour zoomer).
- Suivi automatique d'un nain par la caméra.

## Exigences fonctionnelles

1. La caméra ne sort jamais de la carte ; si la carte est plus petite que la vue, elle est centrée.
2. Le zoom conserve la case sous le curseur.
3. La désignation à la souris vise la bonne case quels que soient le zoom, le défilement et la taille d'affichage.
4. Un clic (ou glissé) sur la mini-carte centre la vue sur ce point.
5. Au lancement, la vue est centrée sur la colonie ; **Recentrer** y revient (barycentre des nains vivants).
6. Les nains débarquent à quelques cases les uns des autres, avec de l'eau et de la roche à portée raisonnable.
7. Les raccourcis clavier ne s'activent pas pendant une saisie (champ de graine).

## Conception technique

- `src/ui/camera.js` : état d'affichage pur (`x`, `y` en cases, niveau de zoom) et conversions écran ↔ case. Testable sans DOM. Appartient à `ui/` : aucune règle de jeu.
- `src/ui/renderer.js` : le canvas prend la taille de son cadre (× `devicePixelRatio` arrondi) ; transformation `setTransform` par la caméra, translations arrondies au pixel (niveaux de zoom ×0,5 / ×1 / ×1,5 / ×2 → cases de 10 à 40 px, sans couture) ; boucles bornées à `camera.visibleRange()`.
- `src/ui/minimap.js` : canvas superposé au coin de la carte ; couleur par tuile (`tiles.json`), points des nains/hostiles, cadre de la vue.
- `src/ui/cameraControls.js` : clavier, molette, glissé clic droit/milieu, boutons. La désignation (`designation.js`) délègue la conversion case/écran à la caméra.
- `src/systems/embarkSetup.js` : `chooseEmbarkSite(terrain, region, random)` (règle de jeu : où débarquer) — échantillonne des cases de la région praticable, retient celle qui minimise la distance à l'eau et à la roche, et renvoie les cases praticables dans un rayon de 4 autour.
- `src/core/pathfinding.js` : file de priorité en tas binaire (service générique).

## Critères d'acceptation

- Les conversions de la caméra (bornes, zoom ancré, case visée) sont couvertes par des tests.
- Les nains débarquent groupés (rayon ≤ 4) près de l'eau et de la roche, sur plusieurs graines.
- A\* renvoie des chemins de même longueur qu'avant sur les scénarios existants.
- Le jeu se lance, défile, zoome et désigne correctement dans le navigateur.

## Tests

- `tests/camera.test.js` : bornes, centrage d'une petite carte, zoom ancré, `screenToTile`, plage visible.
- `tests/embark.test.js` : site groupé et viable sur plusieurs graines.
- `tests/core.test.js` : A\* — chemin optimal sur un labyrinthe, inaccessible, départ = arrivée.
- `tests/designationScale.test.js` : la même case est visée quelle que soit la taille d'affichage, et sous zoom/défilement.
