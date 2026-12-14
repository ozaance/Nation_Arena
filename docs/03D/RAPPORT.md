# Mission 03D — Finalisation des animations : rapport

Date : 2026-12-14 (Claude Code). Branche `feature/visual-overhaul`, reprise depuis `8f956a6`. **Validée définitivement** le 2026-12-14, limitations du §5 acceptées. Mission clôturée.

## 1. Périmètre et règles respectées

- Direction artistique, personnages, stade, maillots et interface inchangés.
- `src/engine/` (règles et équilibrage) non modifié : les animations écoutent les événements déjà émis par le moteur (`pass`, `shot`, `tackle`, `save`, `goal`, `matchStart`).
- Aucun service payant, aucune ressource privée publiée, rien poussé ni déployé.
- Fichiers modifiés : `src/character/senegal.ts` (poses et transitions), `src/render/arena.ts` (déclenchement des animations, cérémonie), `src/character/main.ts` (le labo boucle les gestes pour les inspecter).

## 2. Examen de l'existant

Chaque animation a été inspectée sur planches de poses déterministes (jeu en pause, 5 joueurs alignés, temps imposé) et en match réel.

| Animation | Constat avant 03D | Décision |
|---|---|---|
| Attente | Correcte | Conservée |
| Marche / course / sprint | Allures correctes, mais **saccades** : le cycle repartait de zéro à chaque changement d'allure, et l'allure clignotait autour des seuils de vitesse | Phase de foulée continue + hystérésis |
| Conduite de balle | Inexistante (course normale) | Ajoutée : foulée plus courte, buste penché, regard sur le ballon |
| Frappe | **Désynchronisée** : la jambe partait 0,65 s après le départ du ballon, donc jamais visible au bon moment | Refaite : contact à 0,07 s, déclenchée par l'événement `shot` |
| Passe | Inexistante | Ajoutée : balayage intérieur du pied, déclenché par `pass` |
| Tacle / glissade | Jamais déclenchée ; la pose glissée s'affichait comme un coup de pied haut (le recalage au sol empêche de coucher le corps, d'où sa désactivation en 03B-bis) | Remplacée par un tacle en fente, déclenché par `tackle` |
| Arrêt du gardien | Correct | Conservé |
| Captation (gardien qui bloque) | Jamais déclenchée | Branchée sur `save` avec captation |
| Plongeon | Trop lent et en boucle (le gardien replongeait au sol) | Rapide et non bouclé : détente puis allongé |
| Célébrations | Une seule variante pour tous | 4 variantes : glissade à genoux du buteur, avion, poing levé, saut en V |
| Déception | Jamais visible | Tête basse pour l'équipe qui encaisse |
| Cérémonie / trophée | Tous identiques ; mouvement « trophée » inutilisé ; pas de temps fixe 1/60 ; le gardien se tenait entre la caméra et la coupe, de dos | Capitaine (meilleur buteur, sinon un joueur de champ) au premier plan face caméra, coupe levée ; les autres célèbrent ; personne ne masque la grande coupe |
| Transitions | Changements de pose instantanés (sauts visibles) | Fondu court par os (0,05 s pour les gestes, 0,2–0,35 s pour les attitudes) |

Défaut supplémentaire trouvé en vérifiant : pendant la cérémonie, deux routines pilotaient les personnages à chaque image, donc le mouvement redémarrait sans cesse et le trophée restait à hauteur de hanche. Corrigé : seule la cérémonie pilote les héros dans cette phase.

## 3. Vérifications

- **Planches de poses** (frappe, passe, captation, plongeon, tacle, déception, conduite, trophée, 4 célébrations) : lisibles et sans pénétration visible.
- **Matchs réels** : la jambe frappe au moment où le ballon part, les passes s'animent, les transitions course ↔ sprint ↔ arrêt sont sans saut.
- **Tirs au but** (score forcé à 1-1 en fin de match) : séance jouée jusqu'au bout, gardiens qui plongent, bandeau « TIRS AU BUT », vainqueur désigné. Les buts de la séance ne comptent pas pour le capitaine.
- **Cérémonie** : capitaine face caméra avec la coupe levée, coéquipiers en célébration, grande coupe dégagée.
- **Tests** : `npx tsc --noEmit` propre ; `npm test` 38 réussis, 1 ignoré ; `npm run build` OK. Aucun personnage privé dans `dist/`. Les seuls GLB présents sont les fichiers publics déjà présents avant 03D.

## 4. Performances

Mesures sur build de production, Intel HD 6000, 1080×1920, 420 s par qualité (plusieurs matchs complets), même protocole avant et après.

| Qualité | Mesure | FPS moyen | p95 (ms) | p99 (ms) | images > 50 ms | images > 100 ms | pire fenêtre 10 s |
|---|---|---|---|---|---|---|---|
| Basse | avant 03D | 50,5 | 33,6 | 66,1 | 344 | 66 | 34,9 |
| Basse | **après 03D** | **55,1** | 33,0 | 48,6 | 172 | 41 | **38,2** |
| Moyenne | avant 03D (1) | 53,9 | 33,3 | 35,3 | 149 | 29 | 34,2 |
| Moyenne | avant 03D (2) | 50,1 | 33,7 | 50,0 | 191 | 39 | 34,4 |
| Moyenne | **après 03D (1)** | **50,9** | 33,6 | 49,6 | 164 | 33 | 32,4 |
| Moyenne | **après 03D (2)** | **50,0** | 33,7 | 49,7 | 167 | 27 | 33,8 |

Lecture :
- **Aucune régression mesurable.** En moyenne qualité, l'écart du premier passage (53,9 contre 50,9) a disparu en remesurant l'ancien build (50,1) : c'est la variance de la machine, d'environ ±3 FPS, déjà observée en 03C-BIS (56 FPS en basse avec le même code).
- En basse qualité, l'après est meilleur (55,1 FPS, moins d'images lentes), dans la même marge de variance.
- L'objectif de 30 FPS est tenu partout, pire fenêtre de 10 s comprise (au moins 32 FPS).
- Coût ajouté par personnage et par image : un mélange de quaternions pendant les fondus, soit une vingtaine d'os pendant 0,05 à 0,35 s. Aucun nouveau matériau, aucune nouvelle géométrie, aucun nouveau shader.

## 5. Limites connues

- Les joueurs procéduraux, affichés sur Vercel faute de personnage privé, n'ont pas été retouchés.
- Le labo garde la glissade désactivée pour le Sénégal (décision 03B-bis) ; en jeu, c'est le tacle en fente qui est utilisé.
- Pendant le ralenti d'un but, une passe rejouée s'affiche comme une frappe (le ralenti ne réémet pas les événements).
- Le tacle reste debout : coucher entièrement le personnage demanderait de revoir le recalage au sol, hors périmètre.

## 6. Livrables privés

- Vidéo de démonstration de 30 s, 1080×1920 : `private-assets/captures-03d/demo-03d.mp4`.
- Planches de poses et captures tirs au but / cérémonie : `private-assets/captures-03d/`.
