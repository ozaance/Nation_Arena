# Mission 03C-BIS — WORLD CUP ARENA PREMIUM : aperçu validé, finalisation

Date : 2026-12-14 (Claude Code). Branche `feature/visual-overhaul`, modifications **non commitées**, en attente de validation.
`src/engine/` non modifié. Aucun service payant, aucune fusion, aucun déploiement, mission 03D non lancée.

## 1. Analyse de l'existant (03C)
| Sujet | Constat 03C | Solution retenue (la plus efficace pour l'Intel HD 6000) |
|---|---|---|
| Supporters | « quilles » colorées, aucune silhouette humaine | 3 silhouettes low-poly (tête, buste, épaules, bras) instanciées : bras baissés, levés, agitant un drapeau. Peau et vêtements variés, échelle et orientation aléatoires, rebond dans le shader (≈ 60 triangles par personne, 3 appels de dessin). |
| Tribunes | gradins plats, grandes zones sombres | Gradins texturés (sièges, allées grises à nez doré tous les 9 m), vomitoires encadrés d'or, façade, rambarde dorée, toit en porte-à-faux avec nervures et rampes lumineuses, halos. |
| Pelouse | vert uniforme, lignes simples | Tonte en 12 bandes larges, traits d'herbe, halo central, lignes nettes. Filets opaques à maille en losange, plus profonds. |
| Ballon | petit, peu lisible | Ballon agrandi (×1,3), léger éclat, ombre plus marquée. |
| Trophée | coupe classique qui chevauchait le score | Trophée original NATIONS ARENA : socle hexagonal noir et or, trois rubans dorés en hélice et ballon doré à motif hexagonal. Réduit et placé sous le bandeau du score. |
| Drapeaux | bandes de couleur approximatives | Vrais drapeaux SVG (symboles et proportions) sur le score, les inscriptions, les grandes bannières et les petits drapeaux du public. |
| Caméra | suivi simple | Anticipation selon la vitesse du ballon, zoom selon l'étalement des joueurs, suivi latéral doux, cadrage serré près des buts. |
| Interface | étiquettes trop grandes qui se chevauchent, commentaire au milieu de l'action, bouton son visible | Étiquettes réduites et écartées automatiquement, commentaire en pastille sous le score, bouton son masqué en mode diffusion (`?diffusion=1`). |
| Maillots | conflits possibles (SEN–ALG, tous deux en blanc) | Kits domicile et extérieur pour 16 nations, choix automatique par écart de couleur (CIE Lab ΔE). Gardiens dans une couleur vive distincte. |

## 2. Contenu de l'aperçu
Captures locales et privées (personnage Sénégal) dans `private-assets/captures-03cbis/apercu/` :
1. `1-vue-generale` : vue générale du stade.
2. `2-match` : match en cours.
3. `3-supporters` : gros plan sur les supporters.
4. `4-trophee` : trophée et drapeaux.
5. `5-avant-apres` : avant 03C, 03C et 03C-BIS.
6. `6-inscriptions` : écran d'inscription avec les vrais drapeaux.
7. `7-match-low` : qualité basse.
8. `8-maillots-28-confrontations` : les 28 confrontations.

## 3. Mesures
- **Maillots :** `tests/kits.test.ts` vérifie les 28 confrontations dans les deux ordres, soit 29 tests réussis.
  - Seuils : maillots ΔE > 30, chaque gardien ΔE > 25 face aux deux équipes, et gardiens ΔE > 25 entre eux.
  - 6 confrontations sur 28 utilisent un kit extérieur : ARG–SEN, ARG–ALG, MAR–ESP, MAR–POR, SEN–ALG, ESP–POR.
  - Écart minimal entre maillots : ΔE 74.
- **Contrôles :** `npm test` donne 38 réussis et 1 ignoré ; `tsc` est propre ; `npm run build` réussit.
- **Performances :** build sur l'Intel HD 6000, personnages Sénégal, qualité basse, 60 s de match.
  - Résultat 03C-BIS : **47,1 FPS en moyenne**, p95 34,0 ms, p99 34,5 ms, 19 images au-delà de 50 ms.
  - Charge : environ 335 000 triangles et environ 80 appels de dessin.
  - Rappel 03C, même mode : 57,0 FPS, p95 17,7 ms.
  - Le seuil de 30 FPS est respecté, mais il y a une **régression d'environ 10 FPS** et le p95 est proche de 33 ms.
  - Le gros du coût vient des héros (environ 150 000 triangles) et des supporters.
  - Une comparaison complète avant/après dans des conditions identiques sera faite à la finalisation.

## 4. Drapeaux : source et licence
16 fichiers SVG de Wikimedia Commons, dans le domaine public (drapeaux nationaux), placés dans `src/assets/flags/`. Ils ont été vérifiés : pas de script, pas de `foreignObject`, pas de lien externe. Fichiers les plus lourds : l'Espagne (156 Ko) et le Mexique (117 Ko), qui contiennent des armoiries détaillées.

## 5. Limites actuelles
- Les supporters restent stylisés et sans visage, c'est volontaire pour tenir la performance.
- Il n'y a pas encore de niveau de détail (LOD) sur les héros.
- La qualité basse est moins confortable qu'en 03C.
- Les petits drapeaux du public sont simplifiés (atlas basse résolution).
- Les captures et vidéos d'aperçu sont faites en headful GPU sur ce Mac ; OBS n'a pas été testé.

## 6. Reste à faire après validation
- Captures de chaque nation et des confrontations en jeu.
- Vidéo de 30 s correctement cadrée.
- Comparaison FPS avant/après dans des conditions identiques.
- Optimisation : LOD des héros et des supporters, réduction des triangles en basse qualité, visant un p95 sous 25 ms.
- Ajustements artistiques selon tes retours, puis commit, et push sur autorisation.

## 7. Finalisation (après validation artistique du 2026-12-14)
Aucune refonte graphique : la caméra, les personnages, les animations, le stade, les supporters, la pelouse et le trophée sont conservés.

### Optimisations (sans dégradation visible)
- **Diagnostic :** mesuré sur Intel HD 6000.
  - Sans les héros : 60 FPS stables, aucun gel.
  - Avec un matériau simplifié : 57 FPS.
  - Le squelette, les étiquettes, la foule et le nombre de triangles ne sont pas en cause.
  - Le coût vient du **matériau PBR complet des héros** : réflexions d'environnement, normal map, rendu double face.
- **Matériau allégé :** en qualités basse et moyenne, matériau Lambert à faces avant seules (`setSenegalLite`), avec la même recoloration du maillot, de la peau et des numéros. Le matériau complet est conservé en qualité haute.
  - Comparaison : `private-assets/captures-03cbis/final/materiau-complet-vs-allege.jpg`.
  - Seul un léger reflet spéculaire disparaît.
- **Pas de changement de matériau en plein match :** il provoquait une recompilation d'environ 2,8 s mesurée en qualité moyenne. Le régulateur adaptatif garde donc le matériau choisi au démarrage.
- **`SenegalCharacter.lowest()` :** une seule mise à jour de la hiérarchie par héros, au lieu d'une remontée de la chaîne parente pour chacune des 14 articulations, et plus aucune allocation par image.
- **Diagnostic :** `naMetrics()` renvoie aussi `programs`, `simPhase` et `replay`, en lecture seule.

### Performances sur plusieurs matchs complets
Conditions : build de production, Intel HD 6000, 1080×1920, personnages Sénégal, `?diffusion=1&reg=10`, 420 s par mesure (3 à 4 matchs complets, transitions comprises). Les conditions sont identiques avant et après.

| Qualité | FPS moyen | p95 | p99 | Images > 50 ms | Images > 100 ms | Pire fenêtre de 10 s | Résolution finale |
|---|---|---|---|---|---|---|---|
| Basse, avant | 51,5 | 33,5 ms | 52 ms | 330 | 78 | **29,7 FPS** | ×0,8 |
| **Basse, après** | **56,0** | **17,8 ms** | **34,2 ms** | 155 | 38 | **44,4 FPS** | ×1 |
| Moyenne, avant | 47,9 | 33,9 ms | 50,7 ms | 292 | 55 | **25,9 FPS** | ×0,64 |
| **Moyenne, après** | **52,0** | 33,6 ms | 49 ms | 140 | 28 | **33,7 FPS** | ×0,64 |

- Le seuil de 30 FPS est tenu sur toute fenêtre de 10 s, dans les deux qualités.
- La qualité basse n'a plus besoin de réduire sa résolution.
- Il reste des gels isolés de 70 à 480 ms, environ un toutes les 3 à 5 s en jeu. Ce ne sont pas des compilations de shaders : le nombre de programmes reste stable. Ils existent aussi avec les joueurs procéduraux et relèvent du pilote graphique du Mac. Ils sont à revérifier sous OBS sur la machine cible.
- Recommandation pour le live sur ce Mac : `?q=low`.

### Maillots : 28 confrontations
- `tests/kits.test.ts` passe sur les 28 confrontations.
- Chaque confrontation a été forcée **en jeu** et capturée : `final/confrontations/*.jpg`, planche `final/28-confrontations-en-jeu.jpg`, relevé `final/kits-en-jeu.json`.
- Les couleurs relevées en jeu correspondent au calcul : 6 confrontations en tenue extérieure, et les gardiens sont toujours distincts.

### Captures et vidéo (privées, `private-assets/captures-03cbis/final/`)
- **Nations :** une capture par nation dans `nations/*.jpg`, et la planche `8-nations.jpg`.
- **Vidéo `video-match-30s.mp4` :** 1080×1920, 30 s, H.264, sans étirement ni recadrage, avec l'affiche `video-match-30s-poster.jpg` et la planche `video-planche.jpg`.
  - L'ancienne méthode de capture n'enregistrait que la partie visible de la fenêtre, 1080×644 sur cet écran, puis l'étirait. C'était le défaut de cadrage de la vidéo 03C.
  - La nouvelle méthode utilise Chrome sans fenêtre, avec le GPU Intel, et produit des images sources de 1080×1920.
  - Limite : la capture tourne à environ 19 images/s, contre 30 en jeu. La vidéo est donc un peu moins fluide que le jeu réel.

### Contrôles
- `tsc` est propre ; `npm test` donne 38 réussis et 1 ignoré ; `npm run build` réussit.
- `dist/` ne contient pas de ressource privée, seulement le code de chargement `senegal-*.js`.
- `src/engine/` n'est pas modifié.

### Correctif avant commit : ballon absent
- La revue complète du diff a révélé un bug introduit dans l'aperçu 03C-BIS. Dans `arena.ts`, un commentaire placé en milieu de ligne neutralisait `this.scene.add(this.ball)`.
- Conséquence : le ballon n'était plus affiché, seule son ombre restait visible.
- **Fichiers concernés :**
  - Captures sans ballon : celles de l'aperçu, les 28 confrontations et les 8 nations.
  - Refaite avec le ballon : la vidéo `final/video-match-30s.mp4`.
  - Vérification du correctif : `final/ballon-corrige.jpg`.
- **Effet sur les performances :** le ballon ajoute environ 280 triangles et un appel de dessin. Les mesures restent valables.
- Aucune autre ligne de code n'est neutralisée de la même façon dans le diff (vérification automatique).

## 8. Limites restantes
- **Gels isolés :** de 70 à 480 ms, environ un toutes les 3 à 5 s. Ils viennent du pilote graphique, existent aussi avec les joueurs procéduraux, et sont à mesurer sous OBS sur la machine cible.
- **Qualité moyenne :** elle réduit encore sa résolution (×0,64) et allège la foule après quelques secondes. La qualité basse est recommandée pour le live sur MacBook Air.
- **Capture vidéo :** environ 17 à 19 images/s en Chrome sans fenêtre, contre 30 en jeu ; le jeu réel est plus fluide que la vidéo.
- **Supporters :** volontairement stylisés et sans visage.
- **Héros :** pas de niveau de détail (LOD), pas de plans de caméra spéciaux pour les tirs et les célébrations.
- **Preview Vercel :** sans le GLB privé, le déploiement affiche les joueurs procéduraux.
