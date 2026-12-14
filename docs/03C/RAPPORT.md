# Mission 03C — WORLD CUP ARENA : rapport de livraison (en attente de validation)

Date : 2026-12-14. Branche : `feature/visual-overhaul`. Moteur de simulation (`src/engine/`) non modifié.
Aucune fusion, aucune production, aucun service payant. Le personnage GLB privé n'est pas publié. Mission 03D non lancée.

## 1. Ce qui a été construit

Le nouveau stade est un module unique et 100 % procédural : `src/render/stadium.ts`, classe `Stadium`. Il remplace l'ancien stade d'`arena.ts` (pitch, buts, tribunes, architecture, foule).

| Élément du cahier des charges | Réalisation |
|---|---|
| Architecture moderne et immersive | Cuvette continue à angles arrondis, deux anneaux de gradins, bandeau LED violet entre les deux, toit en anneau avec rampe de projecteurs. |
| Pelouse verte lumineuse, marquages nets | Texture canvas : 16 bandes de tonte, lumière centrale, lignes blanches 13 cm, arcs de coin, emblème N discret au rond central. Piste violette autour. |
| Buts et filets soignés | Poteaux blancs, montants arrière, filets texturés en mailles de 22 cm (ce n'est plus du fil de fer). |
| Tribunes pleines de supporters colorés | 6 400 supporters instanciés (1 appel de dessin, 18 triangles chacun). Leur sautillement est calculé dans le shader et suit l'excitation du match. S'y ajoutent 470 petits drapeaux agités. |
| Drapeaux des deux nations | Deux tifos géants posés sur la tribune d'honneur, de part et d'autre du trophée, avec ondulation shader. Bandes simplifiées issues de `nations.ts` : aucun drapeau officiel n'est reproduit. |
| Panneaux LED NATIONS ARENA | Panneaux violets défilants avec l'emblème hexagonal N doré, plus le bandeau LED circulaire de la cuvette. |
| Projecteurs bleus, violets, dorés | Liserés néon bleu et violet, muret doré, rampe de projecteurs blancs avec halos et 8 faisceaux additifs bleu/violet/or animés. Aucune lumière dynamique ajoutée. |
| Trophée monumental intégré | Coupe dorée de 8 m sur socle hexagonal, au centre du premier anneau de la tribune d'honneur (+x). Halo et légère rotation. Il est masqué pendant la cérémonie, où le trophée de cérémonie prend le relais. |
| Couleurs et drapeaux automatiques | `Stadium.setTeams(a, b)` est appelé à chaque match : la foule est à 70 % aux couleurs du côté, 12 % adverses, le reste neutre/festive, et petits drapeaux et tifos suivent. Hors match, `setNeutral()` donne une foule multicolore et des bannières N. |

**Joueurs.**
- Si `private-assets/senegal-match.glb` est présent (serveur local uniquement), les dix joueurs utilisent le personnage Sénégal 03B-bis :
  - tenue de leur nation (`KIT_PRESETS`), avec une tenue de gardien distincte ;
  - numéros 1/4/8/10/9 et carnations en rotation ;
  - gestes choisis d'après l'état du moteur : attente/marche/course/sprint selon la vitesse, frappe, célébration, plongeon en miroir selon le côté.
- Sinon, par exemple sur Vercel, ou avec `?chars=proc`, ce sont les joueurs procéduraux existants, sans aucun asset privé.
- Les gestes restent PROVISOIRES, comme en 03B-bis, et la glissade n'est pas utilisée.

## 2. Caméra 9:16

**Caméra de match.**
- Placée derrière l'action, regard toujours vers la tribune d'honneur (fov 55, recul 17 m, hauteur 11 m, visée 9 m devant le ballon).
- Ce qu'on voit :
  - l'action au centre de l'écran ;
  - la tribune d'honneur, le trophée et les tifos dans la bande supérieure, sous le tableau de score ;
  - la pelouse dans le tiers bas, zone des commentaires TikTok, où il ne se passe rien d'essentiel.
- Ballon et anneau de possession restent au centre.
- Valeurs réglables sans recompiler : `?cam=fov:55,back:17,h:11,...`.

**Plans fixes `?shot=`.**
- Plans disponibles : `general`, `stands`, `pitch`, `goal`.
- Ils servent aux captures et préparent les futurs plans cinématiques : but, penalty, cérémonie.
- Les plans existants, rapproché de but, penalty, ralenti et cérémonie orbitale, sont conservés.

**Limite.** Sur la largeur de 9:16, environ 14 m de pelouse sont visibles autour du ballon. Les 10 joueurs ne sont donc pas toujours tous à l'image quand le jeu est très étalé ; c'est le même compromis qu'avant 03C, centré sur le ballon. Le plan `general` montre tout le terrain.

## 3. Méthode de production

Option retenue : procédural, avec instancing, textures canvas et éclairage émissif « cuit » sans lumière dynamique. Les raisons :
- Aucun asset sous licence ni GLB externe nécessaire, donc aucun coût et aucun risque de droits.
- Le stade se recolore instantanément pour toute paire de nations.
- 3 Mo de JS en moins à charger qu'avec un stade GLB.
- Contrôle total de la lisibilité 9:16.

Aucun asset Higgsfield ou Meshy n'est requis pour cette mission. Une piste facultative, seulement si la DA le demande plus tard : un trophée GLB plus sculpté. Spécification : moins de 8 000 triangles, matériaux or PBR, socle séparé, format GLB, licence commerciale vérifiée. Non engagée.

## 4. Mesures de performance

**Banc de mesure.**
- Machine : MacBook Air 7,2 (i5-5350U, 8 Go, Intel HD Graphics 6000, macOS 12.7.6).
- Navigateur : Chrome avec GPU (ANGLE OpenGL), fenêtre de diffusion 1080×1920.
- Protocole : match complet, mesure de 60 s après 5 s de chauffe, 10 joueurs animés.
- Version mesurée : build de production (`vite preview`), avec le GLB privé lié localement le temps de la mesure puis retiré de `dist/`.

| Configuration (build) | FPS moy. | p95 (ms) | p99 (ms) | Résolution interne | Appels | Triangles |
|---|---|---|---|---|---|---|
| Sénégal, haute, adaptatif ancien seuil (29) | 32,5 | 50,8 | 83,9 | 1080×1920 | 79 | 284 k |
| Sénégal, moyenne, ancien seuil | 33,7 | 50,2 | 66,7 | 1080×1920 | 83 | 262 k |
| **Sénégal, moyenne, adaptatif 03C (seuil 42)** | **49,4** | **33,7** | 50,1 | 691×1228 | 83 | 264 k |
| Sénégal, haute, adaptatif 03C | 46,4 | 48,9* | 99,2* | 691×1228 + foule allégée | 76 | 261 k |
| **Sénégal, basse** | **57,0** | **17,7** | 34,2 | 864×1536 | 69 | 227 k |
| Procédural, haute, ancien seuil | 33,7 | 50,0 | 51,0 | 1080×1920 | 427 | 168 k |

\* Ces valeurs incluent les ~20 premières secondes, pendant lesquelles le gouverneur descend palier par palier.

**Mémoire.** Tas JS de 23 à 41 Mo ; 74 géométries et ~40 textures suivies par three.js.

**Comparaison avec l'ancien stade** (serveur de dev, même machine, joueurs procéduraux) :

| | Haute | Basse |
|---|---|---|
| Ancien stade | 40,5 FPS | 58,9 FPS |
| Nouveau stade | 37,5 FPS | 57,6 FPS |

Le surcoût du nouveau stade est donc faible. Il a été obtenu après optimisation : sautillement de la foule déplacé dans le shader, supporters à 18 triangles et ordre aléatoire des sièges. Avant cette optimisation, le mode haute avec les Sénégal ne tenait que 27,6 FPS.

**Gouverneur adaptatif.** Il descend par paliers monotones, sans va-et-vient :
1. ombres coupées ;
2. résolution × 0,8 ;
3. résolution × 0,64 ;
4. foule réduite de moitié et faisceaux allégés.

Il vise désormais une cadence régulière, au moins 42 FPS mesurés, plutôt que le seuil limite de 30.

**Recommandation pour le Mac de référence.**
- En live : qualité **basse** (57 FPS, p95 17,7 ms) ou **moyenne adaptative** (49 FPS, p95 33,7 ms).
- La qualité haute native à 1080×1920 dépasse 30 FPS en moyenne, mais sa cadence n'est pas régulière sur l'Intel HD 6000.

**OBS.** OBS n'est pas installé sur cette machine et n'a **pas** été testé. Protocole prévu :
1. Installer OBS 30+ (gratuit).
2. Créer une scène 1080×1920 à 30 i/s avec une source navigateur sur l'URL de diffusion `?q=low` puis `?q=medium`. Garder « Contrôler l'audio via OBS » et la limite de 30 i/s de la source.
3. Lancer un tournoi complet. Relever pendant 5 min les statistiques OBS (images manquées pour cause de rendu ou d'encodage, CPU) et le FPS interne : `naMetrics()` dans la console de la source ou en fenêtre interactive.
4. Encoder en x264 « veryfast » 4 500 kbps, puis en Apple VT H.264 matériel, et comparer.
5. Critère : moins de 1 % d'images manquées et un FPS de rendu au moins égal à 30.

Point d'attention : la source navigateur d'OBS ajoute son propre coût GPU. Sur ce Mac, la qualité basse est probablement nécessaire.

## 5. Captures (1080×1920)

**Publiques** (joueurs de repli, aucun asset privé), dans `docs/03C/captures/` :
- `1-general` : vue générale ;
- `2-match` : situation de match ;
- `3-stands` : tribunes ;
- `4-pitch` : gros plan pelouse ;
- `5-inscriptions` : écran d'inscription ;
- `6-match-low` : qualité basse ;
- `0-ancien-stade` et `comparaison-ancien-nouveau` : ancien stade, et avant / après côte à côte.

**Privées** (personnage Sénégal), dans `private-assets/captures-03c/`, non versionnées : match, général, but.

## 6. Ressources et licences

- **Stade :** géométrie, textures, emblème N, panneaux, tifos, trophée et faisceaux sont tous générés par code original du dépôt. Aucun asset tiers.
- **Police :** Oswald via `@fontsource/oswald`, licence SIL OFL 1.1, déjà présente.
- **Drapeaux :** bandes de couleurs simplifiées du référentiel `nations.ts`, sans armoiries ni emblèmes officiels.
- **Marques :** aucune marque ou élément protégé FIFA/EA. Trophée et emblème originaux.
- **Personnage Sénégal :** privé, droits documentés en 03B-bis. Il n'est ni dans Git ni dans le build.

## 7. Limites connues

- **Cadrage :** en 9:16, tous les joueurs ne sont pas toujours visibles simultanément pendant le jeu (cadrage centré sur le ballon, voir §2).
- **Gestes :** les gestes du personnage Sénégal restent provisoires. La cadence de course n'est pas synchronisée sur la vitesse réelle et il n'y a pas de geste « déçu » dédié.
- **Personnage :** même coiffure pour tous (limite acceptée en 03B-bis).
- **Qualité haute :** cadence irrégulière sur le Mac de référence. Le mode adaptatif corrige, mais en réduisant la résolution interne, avec une image plus douce.
- **Cérémonie :** le trophée monumental est masqué pendant la cérémonie, pour éviter deux trophées à l'écran.
- **Tribunes :** la tribune d'honneur est toujours en +x, car la caméra de match regarde toujours dans ce sens, comme avant.
- **Compilation des shaders :** une seule fois à l'arrivée des joueurs, ce qui provoque une saccade brève au coup d'envoi du premier match.
- **OBS :** non testé.

## 8. Comment voir

- Lancer `npm run dev` puis ouvrir `http://localhost:5173/?q=medium&reg=10`.
  - Ajouter `&chars=proc` pour forcer les joueurs de repli.
  - Ajouter `&shot=general|stands|pitch|goal` pour un plan fixe.
- Mesure dans la console : `naMetrics()`.
