# Mission 03B-bis — Personnage Sénégal (Higgsfield + Meshy 7)

Date : 2026-12-14. Branche `feature/visual-overhaul` (worktree `Nation Arena.worktrees/mission-03-refonte-graphique-premium-de-nations`). Reprise par Claude Code après l'arrêt de Codex (limite d'usage). **Aucune modification de `main`, de la production ni de `src/engine/`.**

## 1. Reprise : état laissé par Codex (04:33 → 04:44)

- Codex avait téléchargé le GLB original dans `private-assets/senegal-original.glb` (9 606 860 octets, SHA-256 `9e7eefcc…790c`). Il avait aussi ajouté `private-assets/` à `.gitignore`.
- Ses scripts `inspect_glb.py`, `extract_images.py` et `correct_atlas.py` sont dans `private-assets/`. Il y a aussi `inspect.html`, servi par le serveur local, et Pillow installé dans `private-assets/pylib`.
- Codex avait repeint la couleur de l'écusson du dos et du « 01 » inversé du short (`senegal-corrected.glb`), sans toucher à la carte de normales.
- Captures temporaires `03bbis-*-tmp.*` à la racine du dépôt principal : non suivies, laissées en place.
- Aucune écriture après 04:45. Le serveur d'aperçu de Codex (`npm run dev`, port 5177) tourne toujours depuis le worktree et a été réutilisé. Rien n'a été supprimé ni écrasé : les fichiers de Codex sont intacts.

## 2. Analyse du modèle source

| Élément | Valeur |
| --- | --- |
| Maillage | 1 SkinnedMesh, 15 000 triangles, 1 matériau |
| Squelette | 24 os Meshy, noms de type Mixamo : `Hips`, `Spine/01/02`, `neck`, `Head`, `Left/RightArm`… |
| Animations | 1 « clip » d'une seule image (pose de liaison) : **aucune animation réelle** |
| Textures | base 2048² JPEG 2,7 Mo ; normales 2048² PNG 4,7 Mo ; métal-rugosité 2048² PNG 1,2 Mo, quasi uniforme (G≈153±14, B≈0) |
| Taille | 1,70 m, pose A, face +Z |

## 3. Travail réalisé

**Pipeline reproductible :** `tools/03bbis/build_senegal.py`, versionné ; il ne contient aucun asset.

Commande : `PYTHONPATH=private-assets/pylib python3 tools/03bbis/build_senegal.py`

Le script part toujours de l'original, après vérification de son SHA-256. Il produit :
- `senegal-hd.glb` : 2,13 Mo (base 2048, normales 1024) ;
- `senegal-match.glb` : 1,23 Mo (base 1024, normales 512) ;
- `senegal-kitmask.png` : masque RGBA (R vert, G jaune, B rouge, A peau) ;
- `senegal-meta.json` : couleurs de référence et emplacements des numéros ;
- `preview-corrections.png` : planche avant/après.

| Correction | Détail |
| --- | --- |
| Écusson inventé du dos (texte illisible) | Couleur : remplissage tissu adouci. **Relief des normales aplani**, ce qui manquait chez Codex. |
| « 01 » inversé et symbole du short arrière | Couleur et normales nettoyées. |
| « 10 » du short avant | Nettoyé : le numéro devient un décalque personnalisable aux deux emplacements. |
| Texture métal-rugosité | Remplacée par des constantes (rugosité 0,6, métal 0). |
| Tangentes et clip statique | Supprimés : géométrie, UV, poids et squelette inchangés. |

**Poids :** 9,6 Mo → 2,1 Mo (−78 %) en HD et 1,2 Mo (−87 %) en version match. Mémoire texture décodée estimée, mipmaps compris :
- HD : ≈ 28 Mio ;
- match : ≈ 7 Mio ;
- masque : + 5,6 Mio.

Ces textures sont partagées entre les instances.

**Laboratoire `character.html` :** sélecteur « Personnage ».
- **Sénégal 03B-bis (privé, local)** est sélectionné par défaut s'il est présent. Le fichier est servi depuis `/private-assets/` par le serveur de développement uniquement.
- Le **Footballer CC BY** est conservé et sert de repli automatique, notamment sur Vercel.
- Paramètres d'URL de contrôle : `model=footballer`, `kit=`, `num=`, `skin=`, `motion=`, `freeze=<s>`, `dist=`, `bench&q=low|high`.

**Animations (`src/character/senegal.ts`) :** 11 gestes procéduraux écrits pour le squelette Meshy.
- Les rotations sont exprimées dans l'espace du modèle, puis converties dans le repère de repos de chaque os. Elles ne dépendent donc pas des axes locaux de l'export.
- Trophée : la coupe est brandie d'une main sur le côté, posée au-dessus du poing droit, et ne repose plus sur la tête.
- Le **contact au sol est cinématique** : l'articulation la plus basse, épaisseur de chair comprise, est recalée sur le sol. Plus de flottement ni d'enfoncement.
- La coupe est placée entre les mains pour le geste du trophée.

**Personnalisation (shader `onBeforeCompile`, un seul programme partagé) :**
- trois couleurs de kit, appliquées avec préservation de la luminance ;
- numéro sur deux emplacements, via une texture canvas ;
- 4 carnations plus l'originale.

Presets d'essai : Sénégal (texture d'origine), Brésil, France, Maroc, Argentine, Côte d'Ivoire.

## 4. Contrôles

**Déformations articulaires :** vérifiées sur des captures figées des 11 gestes.
- Hanches, genoux, épaules et coudes sont corrects pour attente, marche, course, sprint, passe, frappe, célébration, arrêt, plongeon et trophée.
- La glissade reste la pose la moins convaincante : c'est une prévisualisation.
- Aucune rupture de maillage visible.

**Performances :** MacBook Air 7,2, Intel HD Graphics 6000, Chrome accéléré (ANGLE OpenGL 4.1), scène laboratoire 1080×1920 CSS, 10 joueurs en course, 6 s mesurées après 7 s de chauffe, sans OBS.

| Scène | Canvas | FPS moyen | p95 | p99 | Triangles | Draw calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 × Sénégal, haute (HD) | 1080×1920 | 59,2 | 17,7 ms | 17,9 ms | 150 296 | 18 |
| 10 × Sénégal, basse (match) | 756×1344 | 59,9 | 17,8 ms | 17,8 ms | 150 296 | 18 |
| 10 × Sénégal, adaptative (match) | 810×1440 | 60,2 | 17,7 ms | 17,8 ms | 150 296 | 18 |
| 10 × Footballer, haute (référence 03B) | 1080×1920 | 49,5 | 33,5 ms | 33,8 ms | 157 536 | 128 |

Le nouveau personnage tient 60 FPS dans tous les modes, parce qu'il n'utilise qu'un maillage par joueur, contre 12 à 13 pour le footballer. **Ce n'est pas une mesure du match complet** (stade, foule, interface) ni d'une capture OBS. Mesure de 60 s en conditions de live à faire avant l'intégration au match.

**Tests et build :**
- `npm test` : 9 tests réussis, 1 long ignoré ;
- `npm run build` : réussi, avec l'avertissement habituel de chunk Three supérieur à 500 kB ;
- `dist/` ne contient aucun fichier de `private-assets/`.

## 5. Licences et provenance

Chaîne de provenance, déclarée par l'utilisateur le 2026-12-14 :

1. **Maquette `personnage_03.png`** (design system NATIONS ARENA), générée avec ChatGPT/OpenAI. Les métadonnées C2PA du fichier l'indiquent. Les [conditions OpenAI](https://openai.com/policies/terms-of-use) attribuent les sorties à l'utilisateur (« you own the Output ») : à revérifier lors d'un audit final.
2. **Pose A** produite avec GPT Image 2.6 sur Higgsfield (1 crédit).
3. **Modèle 3D** produit avec Meshy 7 sur Higgsfield (44 crédits), avec des crédits d'abonnement. Le compte affiche l'offre « standby ». **L'utilisateur indique avoir la confirmation que l'usage commercial est autorisé.**

Conditions officielles lues le 2026-12-14 :
- **Higgsfield** ([conditions](https://higgsfield.ai/terms), mises à jour le 23/10/2026) :
  - §4.4 : la société « does not claim ownership of any of your Inputs or Outputs, nor does it restrict your commercial use of Outputs » ; les droits survivent à la résiliation et peuvent être cédés ou sous-licenciés ;
  - Higgsfield conserve une licence d'exploitation et d'entraînement sur les sorties ;
  - §5.5 : obligation de signaler le caractère généré par IA là où la loi l'exige, et de ne pas retirer les signaux de provenance ;
  - §13.2 : les vérifications de droits sont à la charge de l'utilisateur.
- **Meshy** ([conditions](https://www.meshy.ai/terms-of-use), mises à jour le 04/12/2026) :
  - le régime CC BY 4.0 de l'offre gratuite Meshy ne concerne pas ce modèle, qui a été produit avec des crédits Higgsfield payants (l'offre gratuite Meshy ne permet d'ailleurs pas d'exporter du Meshy 7 texturé) ;
  - Meshy ne garantit pas l'unicité des modèles (§7.2).

**Statut :** usage commercial **confirmé par l'utilisateur** et cohérent avec les conditions Higgsfield lues. Précautions recommandées :
- conserver une preuve écrite de la confirmation et de l'abonnement actif au 14/12/2026 ;
- garder le hash source (`sourceSha256` est inscrit dans chaque GLB produit) ;
- prévoir une mention « personnage créé avec assistance IA » si la loi ou la plateforme l'exige.

**Le modèle reste dans `private-assets/` jusqu'à une demande explicite de publication** (copie dans `public/`, commit et push). Ceci n'est pas un avis juridique.

## 6. Limites et suite recommandée

- **Relief résiduel de l'écusson :** l'ovale du dos est aussi modelé dans le maillage. La texture est propre, mais une bosse reste visible de dos. Correction : 5 minutes dans Blender (sculpt *Smooth/Flatten*), puis relancer le script après export.
- **Coiffures :** cheveux fusionnés au corps dans un maillage unique. Des variantes exigent une découpe Blender (cheveux en maillage séparé). Seul le kit, le numéro et la carnation sont personnalisables.
- **Masque par couleur :** le short a le même vert que le maillot, donc il ne peut pas avoir sa propre couleur. Les chaussures jaune/rouge suivent les couleurs du kit. Peindre un masque par zone dans Blender lèverait ces deux limites.
- **Gestes procéduraux :** ce sont des prévisualisations. Pour une qualité finale, les remplacer par des clips animés : retarget CC0 Quaternius, ou animation dans Blender.
- **Captures de validation :** gardées privées dans `private-assets/captures-03bbis/`, car elles montrent le modèle.
- **Hors périmètre :** pas d'intégration au match ni de mission 03C. Le décalque de numéro du laboratoire garde en cache une texture par valeur saisie, ce qui est acceptable pour un outil interne.

## Reprise par Codex

1. Lire ce rapport et `PROJECT_STATUS.md`. Lancer `npm run dev` dans le worktree, puis ouvrir `/character.html`.
2. Toute retouche d'asset passe par `tools/03bbis/build_senegal.py`, à partir de `senegal-original.glb` qu'il ne faut jamais modifier.
3. Attendre la validation artistique et la confirmation des droits avant toute copie dans `public/` ou tout push d'un asset.
