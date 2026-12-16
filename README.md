# Dwarf

https://github.com/user-attachments/assets/351cf1ab-29ed-4331-ad60-41c1feef10e6

Une simulation de colonie inspirée de **Dwarf Fortress**, en JavaScript vanilla, rendue en pixel art sur un canvas, avec une interface adaptative.

Des nains autonomes creusent la montagne, abattent des arbres, cultivent des champignons, pêchent, fabriquent des meubles, mangent, boivent, dorment — et fuient ou affrontent les gobelins qui attaquent en vagues de plus en plus dures. Vous ne contrôlez personne directement : vous désignez des chantiers et des zones, et la colonie s'organise. Les nains ont un moral, se battent, meurent de faim, de soif ou au combat — et le journal raconte leurs histoires.

## Lancer le jeu

Aucune dépendance, aucun build. Il faut juste un serveur local (modules ES) :

```bash
python3 scripts/serve.py
```

Puis ouvrir http://localhost:8000.

## Jouer

À l'embarquement, choisissez un profil, une difficulté, un **biome** (vallée tempérée, forêt profonde, plateau rocailleux, toundra gelée) et, si vous le souhaitez, une graine pour rejouer une carte.


- **Territoire → Creuser / Couper** : cliquez-glissez sur les murs et les arbres.
- **Zones → Stockage, Champ, Chasse, Comptoir…** : peignez des zones au sol (tout gibier qui entre dans une zone de chasse est traqué ; le Comptoir accueille le surplus d'armes et d'armures que la caravane marchande vient acheter) ; **Territoire → Pêche** : sur l'eau.
- **Construction → Mur, Atelier, Lit, Porte, Pont…** : bâtissez votre forteresse — les portes arrêtent les gobelins, pas les ponts.
- **Immigration** (panneau latéral) : ouvrez ou fermez la colonie aux migrants et fixez la population souhaitée.
- **Explorer la carte** : flèches ou ZQSD/WASD, clic droit glissé, molette pour zoomer, **C** ou **Recentrer** pour revenir à la colonie, et la mini-carte (cliquez pour y aller).
- **Milice** : enrôlez un nain depuis sa fiche, peignez une **Caserne** (Zones) et cochez **Au poste** (panneau Militaire) pour qu'elle s'y entraîne ; posez des **Pièges à pointes** (Construction) sur le chemin des gobelins.
- Cliquez sur un nain pour l'inspecter, utilisez les commandes de pause et de vitesse pour le rythme, **Sauver / Charger** pour votre partie.

Les nouveautés sont consignées dans [PATCHNOTES.md](PATCHNOTES.md).

## Tests

```bash
npm test
```
