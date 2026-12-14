# Mission 04A-BIS — RDC et GIFT POWER SYSTEM : CLÔTURÉE (2026-12-14)

Dernière mise à jour : 2026-12-14 (Claude Code). Validée par le porteur du projet (paramètres et plafond conservés, « Congo » = RDC, rotation à 9, mode simulation uniquement) ; commitée et poussée sur `feature/visual-overhaul`. Mission 04B non commencée. Rapports : `docs/04A-BIS/EQUILIBRAGE.md`, `docs/04A-BIS/CONFORMITE.md`. Captures privées : `private-assets/captures-04a-bis/`.

- **Règle des cadeaux** : AGENTS.md mis à jour (bonus temporaires, plafonnés, équilibrés ; aucun but, aucune victoire ni aucune récompense financière garantis ; cadeaux réels activés seulement après validation TikTok).
- **RDC, 9ᵉ nation** :
  - code ISO COD, drapeau officiel (domaine public, Wikimedia Commons) ;
  - tenues domicile (bleu, rayures rouges, liseré jaune) et extérieur (rouge), gardiens distincts ;
  - alias Congo, RDC, DRC, RD Congo, Congo Kinshasa, 🇨🇩, Léopards (« Congo Brazzaville » est exclu) ;
  - surnom « les Léopards » dans les commentaires.
- **Rotation** : réserve de 9 nations, 8 par tournoi, une nation différente au repos à chaque tournoi (compteur persistant, nation au repos affichée aux inscriptions).
- **GIFT POWER SYSTEM** :
  - six bonus : SPEED, SHOOT, ATTACK, DEFENSE, KEEPER, SUPER ;
  - réglages : 5–15 %, 5–15 s ; plafonds +15 % par caractéristique et 20 points par équipe ; 3 bonus actifs au plus ; prolongation sans cumul ; anti-spam ;
  - affichage : pastilles (pseudo, nation, type, puissance, temps restant), anneau lumineux sous les joueurs, bandeau et annonce Piper ;
  - régie : coupure immédiate, réglage des associations, cadeau simulé vers une nation choisie, bonus actifs.
- **Cadeaux réels** : effets sportifs bloqués dans le code (`REAL_GIFT_EFFECTS_ENABLED = false`).
- **Équilibrage** (2 campagnes de 8 000 matchs) :
  - un bonus seul : +5 à +9 points de probabilité de victoire ;
  - SUPER : +16 points ;
  - plafond atteint en permanence : 66 % (l'adversaire gagne encore un match sur trois) ;
  - mêmes bonus des deux côtés : 48 %, équilibre.
- **Non-régression** : 60 matchs sans bonus rejoués à l'identique (test `golden`).
- **Relecture finale** : un cadeau sans bonus (réel, coupure, anti-spam, cadeau non associé) reçoit désormais un seul remerciement (auparavant parfois deux).
- **Tests** : 131 réussis, 2 ignorés (campagne d'équilibrage et voix, sur demande) ; compilation OK.
- **Conformité** : principe des cadeaux à effet en jeu présent chez TikTok (LIVE Studio, Interactive Games). L'admissibilité de notre jeu (navigateur + OBS) n'est pas vérifiée : demande à déposer sur cp-game.tiktok.com.
- **Essai OBS 30 min (720×1280, 30 i/s, Piper actif, un cadeau simulé toutes les 12 s)** :
  - sortie 29,8 i/s, jeu 29,9 FPS ;
  - pertes : 0,77 % au rendu, 0,11 % à l'encodage ;
  - Piper : 0 erreur, délai moyen 0,42 s, 95 % sous 0,97 s ;
  - mémoire graphique stable après chargement (aucune fuite) ;
  - enregistrement privé dans ~/Movies, extrait de 60 s dans les captures.
- **Limites** :
  - cadeaux réels toujours bloqués : admissibilité TikTok à vérifier (demande sur cp-game.tiktok.com) ;
  - « Congo » seul désigne la RDC ;
  - le moteur sans spectateurs actifs a servi aux mesures ;
  - les captures headless (rendu logiciel) sont moins nettes que les captures OBS.

# Mission 04A — Préparation de la diffusion live : CLÔTURÉE (2026-12-14)

Dernière mise à jour : 2026-12-14 (Claude Code). Détails : `docs/04A/RAPPORT.md` (§11 vérifications finales, §12 voix), `docs/04A/VOIX.md`, guide : `docs/04A/GUIDE.md`. Validée par le porteur du projet ; voix A retenue par défaut ; commitée et poussée sur `feature/visual-overhaul`.

- **Configuration officielle :**
  - MacBook Air début 2015, macOS 12.7.6 ;
  - OBS 32.1.2 en 720×1280, 30 FPS, qualité basse, H.264 matériel ;
  - commentateur vocal local gratuit ;
  - lanceur unique.
- **Blocage de la voix levé (option 2).**
  - **Piper TTS local**, modèle `fr_FR-mls-medium`, sous **CC BY 4.0**. Il remplace la voix Apple, interdite en diffusion publique.
  - Voix A retenue par défaut (locuteur 36). Les autres voix autorisées restent sélectionnables dans `tools/voice/voix.json`.
  - En diffusion : Piper ou silence, jamais de voix Apple.
  - Crédit CC BY 4.0 affiché aux spectateurs (panneau des inscriptions : source, lien de licence, « modèle non modifié ») ; à reprendre aussi dans la description du live.
  - Voix écartées :
    - Kokoro : voix féminine seulement, et un nouveau Python serait nécessaire ;
    - eSpeak NG : trop robotique ;
    - Piper gilles et mls_1840 : dérivés d'un modèle non commercial ;
    - Piper tom : licence AGPL.
- **Endurance de 30 min avec Piper, dans OBS avec enregistrement :**
  - sortie 29,9 i/s, jeu 29,7 FPS ;
  - pertes : 0,41 % au rendu, 0,21 % à l'encodage ;
  - Piper : 15 % d'un cœur et 272 Mo ;
  - délai de la voix : 0,54 s en moyenne, 95 % sous 1,3 s.
- **Sécurité :**
  - serveurs `dev` et `preview` limités à 127.0.0.1 ;
  - `private-assets/` filtré aussi en développement : seuls les personnages `senegal-*` sont servis ;
  - aucun secret dans Git.
- **Déjà vérifié (validation finale 04A) :**
  - lanceur fiable après fermeture et réouverture ;
  - configuration OBS sans secret ;
  - moteur inchangé.
- **Tests :** 50 réussis, 1 ignoré, dont un test qui interdit la voix Apple en diffusion ; compilation OK.
- **Limites :**
  - aucun live réel ;
  - clé de diffusion TikTok non vérifiée ;
  - exigences officielles de TikTok introuvables ;
  - mémoire saturée si d'autres applications restent ouvertes ;
  - action souvent dans le tiers bas de l'image ;
  - OBS 32.1.2 n'est plus maintenu.
- **Non fait :** live réel ; missions 04B à 04D. La mission 04A-BIS (RDC, GIFT POWER SYSTEM) est suivie séparément.

# Mission 03D — Finalisation des animations : CLÔTURÉE (2026-12-14)

Dernière mise à jour : 2026-12-14 (Claude Code). Détails : `docs/03D/RAPPORT.md`. Validée définitivement par le porteur du projet, limitations acceptées ; aucune retouche graphique ou d'animation supplémentaire demandée.

- **Corrigé :**
  - frappe synchronisée avec le départ du ballon ;
  - passes, tacles, captations du gardien et déception désormais animés (sur événements moteur existants) ;
  - plongeon rapide non bouclé ;
  - foulée continue et fondus courts entre les mouvements (plus de sauts de pose) ;
  - conduite de balle ;
  - 4 célébrations ;
  - cérémonie : capitaine face caméra avec la coupe, grande coupe non masquée.
- **Conservé :** attente, allures, arrêts du gardien, direction artistique, personnages, stade, maillots, interface. `src/engine/` intact.
- **Performances** (420 s, plusieurs matchs, Intel HD 6000) : basse 55,1 FPS (avant 50,5) ; moyenne 50,0–50,9 FPS (avant 50,1–53,9, variance machine). Aucune régression ; 30 FPS tenus partout.
- **Contrôles :** `npm test` 38 réussis, 1 ignoré ; build OK ; rien de privé dans `dist/`.
- **Livrables privés :** vidéo de 30 s à 1080×1920, planches de poses, captures tirs au but et cérémonie dans `private-assets/captures-03d/`.
- **Limitations acceptées :** joueurs procéduraux (preview Vercel) non retouchés ; tacle en fente debout (pas de glissade au sol) ; passe rejouée affichée comme une frappe pendant le ralenti ; aucune célébration de but dans la vidéo de 30 s (couvertes par les captures).
- **Git :** commit sur `feature/visual-overhaul`, poussé avec autorisation (preview Vercel automatique autorisée). Pas de fusion vers `main`, pas de production.
- **Suite :** en attente d'instructions.

# Mission 03C-BIS — WORLD CUP ARENA PREMIUM : CLÔTURÉE (2026-12-14)

Dernière mise à jour : 2026-12-14 (Claude Code). Détails : `docs/03C-BIS/RAPPORT.md`. Commit `8f956a6` poussé sur `feature/visual-overhaul`.

- **Rendu validé :** supporters humanoïdes, gradins avec allées, toit et projecteurs ; pelouse tondue, filets lisibles ; trophée original ; vrais drapeaux SVG (Wikimedia, domaine public) ; caméra dynamique ; interface allégée ; kits domicile/extérieur avec choix automatique par contraste.
- **Finalisation :** matériau allégé des héros en qualités basse et moyenne (visuellement quasi identique), calcul d'appui au sol optimisé, aucune recompilation en plein match.
- **Performances** (420 s, plusieurs matchs, Intel HD 6000) :
  - basse : 56 FPS, pire fenêtre de 10 s à 44 FPS (avant : 51,5 / 29,7) ;
  - moyenne : 52 FPS, pire fenêtre à 34 FPS (avant : 47,9 / 25,9) ;
  - gels isolés résiduels liés au pilote.
- **Maillots :** 28 confrontations vérifiées en test et en jeu.
- **Correctif :** le ballon n'était plus affiché depuis l'aperçu 03C-BIS (ligne neutralisée par un commentaire). Corrigé avant commit, vidéo refaite.
- **Livrables privés :** captures et vidéo de 30 s à 1080×1920 dans `private-assets/captures-03cbis/final/`.
- **Contrôles :** `npm test` 38 réussis, 1 ignoré ; build OK ; rien de privé dans `dist/`.
- **Git :** `8f956a6` poussé avec autorisation sur `feature/visual-overhaul`. `main` est inchangé (`e9ba454`).
- **Preview Vercel :** déploiement automatique `dpl_GXnJo6ySp8cVGo5Yd98zCZ2pPvDu`, état READY, protégé par Vercel Authentication. URL : https://nation-arena-git-feature-visual-overhaul-ozaances-projects.vercel.app
  - Vérifié sur un match complet : ballon visible, score et chrono qui avancent, buts et ralenti, aucune erreur JS.
  - Joueurs procéduraux, car `private-assets/*` renvoie 404 sur la preview.
- **Production :** inchangée (seul déploiement de production : `main` `e9ba454`).
- **Non fait :** fusion, déploiement en production, 03D (en attente d'instructions).

# Mission 03C — WORLD CUP ARENA : stade procédural livré, en attente de validation artistique et technique

Dernière mise à jour : 2026-12-14 (Claude Code). Détails, mesures et limites : `docs/03C/RAPPORT.md`.

- **Stade :** `src/render/stadium.ts`, 100 % procédural, sans asset tiers. Il comprend :
  - une cuvette à deux anneaux avec bandeau LED, 6 400 supporters instanciés aux couleurs des deux nations ;
  - des tifos des deux nations et un trophée monumental dans la tribune d'honneur ;
  - des panneaux LED NATIONS ARENA, des projecteurs et faisceaux bleu/violet/or ;
  - une pelouse vert lumineux et des filets texturés.
- **Intégration :** `src/render/arena.ts` utilise ce stade. La caméra de match 9:16 a été revue pour montrer le trophée et la tribune sous le score. Plans fixes `?shot=general|stands|pitch|goal`, caméra réglable `?cam=…`, mesures `naMetrics()`.
- **Joueurs :** personnage Sénégal privé en local, quand `private-assets/` est présent, avec tenues nationales. Sinon, sur Vercel ou avec `?chars=proc`, joueurs procéduraux.
- **Performances (build, Intel HD 6000, 1080×1920, 60 s de match) :** basse 57 FPS (p95 17,7 ms) ; moyenne adaptative 49 FPS (p95 33,7 ms) ; haute native environ 33 FPS mais irrégulière. OBS non testé (non installé) ; le protocole est dans le rapport.
- **Contrôles :** `npm test` donne 9 réussis et 1 ignoré ; `npm run build` réussit ; aucun asset privé dans `dist/`. `src/engine/` non modifié.
- **Non fait volontairement :** fusion, production, publication du GLB, mission 03D.

# Mission 03B-bis — Personnage Sénégal (Higgsfield + Meshy 7) : finalisation ciblée, en attente de validation finale

Dernière mise à jour : 2026-12-14 (Claude Code, reprise après l'arrêt de Codex). Détails : `docs/03B-BIS/RAPPORT.md`, §7 pour l'audit et §8 pour la finalisation.

## Où en est-on

- **Branche :** `feature/visual-overhaul`, poussée vers `origin` après contrôle de l'absence de fichiers privés et de secrets.
- **Pas touché :** fusion avec `main`, production, `src/engine/` (seul `nations.ts` est lu par le laboratoire). Mission 03C non lancée.
- **Modèle privé, non publié :** `private-assets/` est ignoré par Git. Il contient :
  - l'original `senegal-original.glb` (SHA-256 `9e7eefcc…790c`, ne jamais le modifier) ;
  - les GLB produits, les masques et les captures.

  Sur Vercel, le laboratoire affiche le Footballer CC BY en repli.
- **Droits :**
  - provenance : maquette ChatGPT → GPT Image 2.6 → Meshy 7 sur Higgsfield, en crédits d'abonnement ;
  - usage commercial confirmé par l'utilisateur et cohérent avec Higgsfield §4.4 et la cession d'OpenAI ;
  - à faire : conserver la preuve et prévoir une mention IA si elle est exigée.

## Ce qui fonctionne (laboratoire `character.html`, `npm run dev`)

- **Personnage Sénégal :** 15 000 triangles, 24 os, 1 seul appel de dessin par joueur.
  - GLB HD 2,13 Mo et match 1,23 Mo, contre 9,61 Mo pour l'original.
  - Écusson et numéros d'origine retirés, traînée de l'avant-bras corrigée.
- **Personnalisation :** maillot, liseré, short et chaussettes indépendants ; rayures en option ; numéro avant et arrière ; 4 carnations en plus de l'originale.
  - Huit tenues de tournoi : France, Brésil, Argentine, Maroc, Sénégal, Espagne, Portugal, Algérie.
  - Plus le preset `orig`, qui garde la texture d'origine.
- **Gestes :** 10 gestes PROVISOIRES procéduraux. Ce sont l'attente, la marche, la course, le sprint, la passe, la frappe, la célébration, l'arrêt, le plongeon et le trophée brandi d'une main. La glissade est désactivée pour ce personnage.
- **Performances :** 10 joueurs animés, Intel HD 6000, 1080×1920 : ≈ 60 FPS en haute, basse et adaptative, p95 de 17,7 à 18,4 ms. Laboratoire seul, sans le match complet ni OBS.
- **Contrôles :** `npm test` donne 9 réussis et 1 ignoré (la campagne de 5 000 matchs, opt-in via `RUN_STABILITY=1`). `npm run build` réussit et aucun asset privé n'apparaît dans `dist/`.

## Pipeline et fichiers clés

- **Régénération :** `PYTHONPATH=private-assets/pylib:tools/03bbis python3 tools/03bbis/build_senegal.py`, environ 1 min. Pillow est installé localement dans `private-assets/pylib`. Le script produit :
  - `senegal-hd.glb` et `senegal-match.glb` ;
  - `senegal-garments.png` et `senegal-shading.png` ;
  - `senegal-meta.json` ;
  - `preview-corrections.png`.
- `tools/03bbis/garments.py` : zones vestimentaires déduites du squelette, avec les seuils `HEM_Y`, `THIGH_HEM_Y` et `COLLAR_Y`.
- `src/character/senegal.ts` : chargement privé, `KIT_PRESETS`, shader v2, gestes, contact au sol.
- `src/character/main.ts` : panneau du laboratoire. Paramètres d'URL : `kit=<id|orig>`, `num`, `skin`, `motion`, `freeze`, `dist`, `bench&q=low|high`, `shot=…`, `model=footballer`.
- **Captures privées :** `private-assets/captures-03bbis/`, dont `final/` pour l'audit et `nations/` pour la planche des 8 nations.

## Limitations acceptées temporairement

- Bosse dorsale de l'ancien écusson : correction Blender.
- Doigts non articulés.
- Coiffure non interchangeable.
- Chaussures d'origine non personnalisées.
- Résidus mineurs : reste orange au bord de l'écusson, découpe du col arrière, fin trait de liseré au bas du maillot, relief de l'étoile.

## Prochaines étapes (sur instruction uniquement)

1. Validation finale de l'utilisateur.
2. Mission dédiée aux animations : clips animés, nouvelle glissade.
3. Publication du GLB, seulement sur accord explicite.
4. Intégration au match, avec une mesure de 60 s avec OBS.
5. Mission 03C.

---

# Mission 03B — Premier personnage 3D : aperçu technique prêt pour validation artistique

Dernière mise à jour : 2026-12-14. Branche `feature/visual-overhaul`, worktree isolé. Mission 03A validée par l’utilisateur ; **aucune modification de `main`, de la production ou du moteur de jeu**.

## Livrables

- Références officielles `NATIONS_ARENA_DESIGN_SYSTEM/VISUELS/01_PERSONNAGES/` relues. Recherche des voies gratuites, droits commerciaux/redistribution et interventions humaines documentée dans `docs/03B/RECHERCHE_ET_LICENCES.md`.
- Premier personnage test : véritable GLB maillé/texturé/riggé « Footballer » par vinish.dev (**CC BY 4.0**, crédit conservé dans le GLB, la page et la documentation), 13 880 triangles source, 17 os, 3 clips natifs, 7 textures JPEG, 722 080 octets. Adaptation à l’exécution : tête cartoon agrandie, coiffure maillée, trois palettes de nation et numéro. **L’asset et les animations ne sont pas encore une sculpture/chorégraphie finale fidèle aux maquettes.**
- Laboratoire `character.html` indépendant du match : rotation/zoom, angles prédéfinis, 11 commandes de mouvement, 1 ou 10 instances, qualité basse/haute/adaptative et métriques GPU. Attente/marche/course sont les trois clips GLB ; sprint adapté ; passe, frappe, célébration, glissade, arrêt, plongeon et trophée sont des prévisualisations procédurales à remplacer/retoucher avant intégration au match.
- Cinq captures 1080×1920 : `docs/03B/captures/01-face.png`, `02-trois-quarts.png`, `03-profil.png`, `04-dos.png`, `05-dix-joueurs.png`. Tous les joueurs restent visibles en cadrage vertical ; **une seule identité visuelle a été produite**, avec couleurs de maillot d’essai, pas d’autres variantes de personnage.

## Aperçu Preview et branche

- Commit du premier personnage : `1e677c6` poussé sur `origin/feature/visual-overhaul` ; worktree propre après push.
- [Laboratoire interactif Preview](https://nation-arena-git-feature-visual-overhaul-ozaances-projects.vercel.app/character.html) : déploiement `dpl_3Q5fHdHjucYht5k22DBfVVPGEaMs` de ce commit à l’état `READY`. La page `character.html` et le GLB répondent HTTP 200. Alias de branche ; aucun déploiement de production déclenché.
- Production vérifiée séparément dans Vercel : cible `production` toujours liée à `main` / `e9ba454`.

## Coût et performances mesurés

MacBook Air 7,2, Intel HD Graphics 6000, Chromium intégré accéléré ; fenêtre visible, scène laboratoire 1080×1920 CSS, séquences de 6 s après chauffe, sans OBS. Ces mesures ne sont pas celles du match complet. Les fluctuations du navigateur rendent le benchmark indicatif.

| Scène / qualité | Canvas interne | FPS moyen | p95 image | Triangles/image | Draw calls/image |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 personnage, haute native | 1080×1920 | ~60 | ~17,7 ms | 15 984 | 17 |
| 10 personnages, haute native | 1080×1920 | 38,7 | 50,2 ms | 157 536 | 128 |
| 10 personnages, basse | 756×1344 | 55,0 | 33,3 ms | 157 536 | 128 |
| 10 personnages, adaptative stabilisée | 810×1440 (75 %) | 48,3 | 33,5 ms | 157 536 | 128 |

Le modèle source pèse ~0,69 Mio sur disque, dont ~84 Kio de JPEG intégrés et ~612 Kio d’autres buffers (géométrie, squelette et animations). Estimation de décodage des textures source **~4,7 Mio RGBA avec mipmaps**, mutualisées entre instances ; elle n’inclut pas les textures d’os, les matériaux runtime, les framebuffers ni la mémoire réelle du pilote. Le compteur `renderer.info.memory` indique 18 allocations de texture GPU avec un joueur ; après trois bascules 1→10→1, il revient à 18, sans fuite constatée sur cet essai. La charge GPU reste principalement les 128 draw calls et le remplissage de 2,1 Mpx en haute qualité native.

**Objectif 30 FPS :** dépassé en moyenne dans les trois modes à dix joueurs ; les p95 de 33,3–33,5 ms sont au seuil de 30 FPS et les rares images à 50 ms en qualité adaptative empêchent d’affirmer « 30 FPS strictement stables ». Mesurer 60 s avec OBS/LIVE Studio avant toute intégration au match.

## Contrôles et limite artistique

- `npm test` : 9 tests actifs réussis, 1 long ignoré ; `npm run build` : réussi, page `dist/character.html` présente. Avertissement de chunk Three >500 kB, pas une erreur. Aucun fichier `src/engine/` modifié.
- Le rendu observé a un vrai corps skinné, mais **reste nettement moins riche que les maquettes approuvées** : visage encore peu expressif, coiffure à mieux intégrer, proportions/maillot et poses spécifiques à resculpter/retoucher. Ne pas le présenter comme « premium final » ni le substituer aux joueurs du match. Le guide de retouche Blender gratuite et les raisons de ne pas utiliser Meshy/Tripo/Mixamo ici figurent dans la recherche.
- Arrêt au premier personnage pour validation artistique. Pas d’autre variante, pas de fusion `main`, pas de production, pas de service payant.

---

# Mission 03A — Diagnostic et optimisation des performances

Dernière mise à jour : 2026-12-14. **03A terminée et validée ; 03B en cours sur la même branche.**

## Références et périmètre

- Branche `feature/visual-overhaul` dérivée de `c5c2eb7`, worktree isolé. `main` et la production restent hors périmètre.
- `NATIONS_ARENA_DESIGN_SYSTEM/` (21 fichiers, ~22 Mo) copié à l'identique depuis le dossier local racine et examiné intégralement : sept documents Markdown et quatorze images. Les maquettes sont des concepts validés, **pas** des assets 3D exploitables. `PROMPT_CODEX.md` limite ce lot à 03A.
- Machine de mesure : MacBook Air 7,2, Intel Core i5 bicœur 1,8 GHz, Intel HD Graphics 6000, 8 Go de RAM ; Chromium intégré, WebGL ANGLE/OpenGL 4.1 avec accélération matérielle détectée.
- Protocole comparatif : même navigateur et machine, viewport 1080×1920, DPR 1, match autonome 5v5 via `?q=low|high&reg=3&sim=20`, séquences de 6 s avec fenêtre visible. Résolution interne et nombre d'images mesurés dans la page. Équipes et phases de jeu non déterministes : comparaison indicative, pas un benchmark reproductible à la frame près. Pas de capture OBS pendant ces mesures.

## Mesures comparatives (match, avant correction 03A)

| Version / qualité | Canvas interne | FPS moyen | p95 frame | p99 frame | Appels GPU/frame* |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mission 02 `c5c2eb7` / basse | 864×1536 | 46,2 | 33,9 ms | 66,9 ms | ~308 |
| Mission 03 `3819169` / basse | 864×1536 | 51,8 | 33,5 ms | 34,2 ms | ~294 |
| Mission 02 `c5c2eb7` / haute | 1080×1920 | 28,2 | 50,4 ms | 67,2 ms | ~503 |
| Mission 03 `3819169` / haute | 1080×1920 | 25,5 | 50,6 ms | 51,0 ms | ~539 |

*Appels WebGL instrumentés sur une fenêtre distincte de 2,5 s ; varient selon le cadrage et la phase. Les mesures de mémoire JS ont été écartées de la comparaison, car la navigation répétée dans le même onglet et la collecte non maîtrisée les rendent peu fiables. Pas de mesure GPU temporelle fiable disponible dans ce protocole. Aucun post-traitement plein écran identifié dans le rendu.

**Diagnostic :** les 5 FPS signalés précédemment ne sont pas reproduits ici et ne prouvent donc pas une régression. La qualité haute reste coûteuse sur Intel HD 6000 : ~2,1 Mpx rendus, antialiasing, ombres 2048² avant 03A et ~539 appels WebGL/frame. La qualité basse est déjà au-dessus de la cible de 30 FPS. Un contexte OBS, une résolution/DPR différente, un navigateur non accéléré ou une phase de démarrage peut expliquer un écart important ; aucune cause unique n'est démontrée.

## Corrections 03A et résultat

- Ombres haute qualité : carte réduite de 2048² à 1024². Repli automatique **uniquement si le FPS réel reste sous 29–28 pendant 4,5 s de match visible** : en qualité haute, désactivation des ombres dynamiques (ombres de contact déjà dessinées), puis réduction monotone du pixel ratio à 80 % et 64 % si nécessaire. Pour les qualités moyenne/basse, la réduction du pixel ratio n'intervient qu'en cas de sous-performance persistante. Un changement manuel de qualité réinitialise le repli.
- Régie : affiche qualité demandée, échelle réelle de rendu, état des ombres et appels GPU. Le moteur, les scores et les commandes ne changent pas.
- Après correction, même Mac et viewport : qualité basse **49,8 FPS**, p95 **33,6 ms**, canvas 864×1536 ; haute après repli stabilisé **40,1 FPS**, p95 **34,5 ms**, canvas 864×1536. Une fenêtre haute pendant l'adaptation a donné 36,0 FPS. Ces chiffres ne garantissent pas 30 FPS avec OBS ni sur toutes les phases.
- `npm test` : **9 tests actifs réussis, 1 test long ignoré**. `npm run build` : **réussi** ; avertissement inchangé de chunk principal >500 kB (~619 kB). Aucun fichier `src/engine/` modifié.

## Vérification OBS à faire sur le Mac cible

1. Lancer la branche en local (`npm run dev`) ; ouvrir la diffusion en 1080×1920 avec `?q=low&reg=3&sim=20` et la régie `/admin.html` dans le même environnement de navigateur. En Preview statique, la régie ne communique qu'entre onglets d'un même navigateur (`BroadcastChannel`).
2. Activer la capture OBS/LIVE Studio habituelle, garder la source visible, attendre la fin du chargement, puis noter pendant au moins 60 s de match : FPS et ms/frame de la régie, rendu %, ombres, résolution de la source, DPR/zoom du navigateur, paramètres de capture et charge CPU/GPU. Refaire la même mesure sur `c5c2eb7`.
3. Vérifier également but, tirs au but et victoire. Si la qualité basse descend durablement sous 30 FPS, relever le contexte précis et ne pas déclarer prêt pour le live.

## Suite

Lot 03A poussé au commit `13d5d45`. [Aperçu Vercel Preview de la branche](https://nation-arena-git-feature-visual-overhaul-ozaances-projects.vercel.app/) et régie `/admin.html` vérifiés `READY` et HTTP 200 ; alias de branche stable. Production contrôlée séparément : toujours `main` / `e9ba454`. **Arrêt pour validation avant 03B** (prototype GLB animé). Aucun service payant, aucune fusion avec `main`, aucune promotion en production.

---

# État du projet — Mission 03

Dernière mise à jour : 2026-12-14

## Refonte graphique premium — premier aperçu disponible

- Branche isolée : `feature/visual-overhaul`, créée depuis le commit validé `c5c2eb7` dans le worktree de mission 03. Le worktree de la session précédente était propre et sa session n'était pas en cours d'exécution.
- Périmètre du premier lot : personnages 3D stylisés procéduraux originaux (silhouettes, visages, quatre coiffures, variations de peau, maillots nationaux, gardiens et numéros), habillage du stade et du terrain, caméra de match plus proche et plus dynamique.
- Aucune modification du moteur `src/engine/`, des règles sportives ou de la production. Les détails visuels secondaires sont masqués en qualité basse.
- Aucun modèle externe n'a été importé : pas de licence tierce ni de service payant dans ce lot. Piste examinée pour la suite : [Kenney Mini Characters](https://kenney.nl/assets/mini-characters), annoncé CC0 ; [conditions générales Kenney](https://kenney.nl/support) indiquant l'usage commercial. Leur adéquation visuelle et leur coût de rendu restent à évaluer avant toute intégration.
- Validation intermédiaire : `npm run build` réussi ; `npm test` : 9 tests actifs réussis, 1 test long ignoré. Le chunk `main` minifié est d'environ 617 kB (avertissement > 500 kB, contre ~613 kB avant refonte).
- Contrôle visuel local : match 9:16 et pseudos visibles en qualité basse. Mesure indicative dans le navigateur intégré : ~60 FPS à 387×657 en qualité basse ; ~31 FPS lors d'un échantillon à 1080×1920 en qualité haute. Ces chiffres dépendent de la machine, du navigateur et du serveur de développement ; ils ne remplacent pas une validation sur matériel cible.
- Premier lot de code : commit `40b06f2` poussé sur `origin/feature/visual-overhaul`.
- Aperçu Vercel **Preview** de la branche : [diffusion 9:16](https://nation-arena-git-feature-visual-overhaul-ozaances-projects.vercel.app/) et [régie](https://nation-arena-git-feature-visual-overhaul-ozaances-projects.vercel.app/admin.html). Déploiement initial `dpl_9ujYmxKK9EwwgHNxXamCFqeH9gef` à l'état `READY` ; les deux pages ont répondu HTTP 200. L'aperçu peut demander une connexion Vercel ; l'alias de branche reste stable lors des futurs pushes.
- En attente : validation visuelle par l'utilisateur, puis itérations ciblées. Ne pas fusionner avec `main` ni promouvoir en production.

---

# État du projet — Mission 02

Dernière mise à jour : 2026-12-13

## Reprise

- Mission en cours : stabilisation et optimisation du gameplay.
- Branche de travail : `feature/gameplay-stabilization`.
- Commit de départ : `e9ba454` (`main` et `origin/main` sont alignés).
- Un worktree précédent existe sur `agents/mission-02-validation-et-optimisation-du-prototy`; il est propre et n’est pas modifié.
- `AGENTS.md` est un fichier local non suivi par Git ; il est conservé.

## Blocages d’environnement identifiés

- Dans le sandbox Codex, `/usr/bin/git` échoue car `xcrun` cherche un outil absent à `/Library/Developer/CommandLineTools/usr/bin/xcrun`.
- Dans le sandbox Codex, `npm` est refusé par le système (`operation not permitted`).
- Git fonctionne avec accès hôte approuvé ; les commandes Node/npm devront être exécutées de la même façon si nécessaire.

## Vérifications

- Tests de référence : **8/8 réussis** (`npm test`).
- Build de référence : **réussi** (`npm run build`, TypeScript + Vite).
- Avertissement build : chunk principal minifié `main` d’environ **613 kB** (> 500 kB).
- Tests après renforcement : **9 tests actifs réussis**, 1 test longue ignoré par défaut (`npm test`).
- Simulation 5 000 matchs : **5 000/5 000 réussis** avec `RUN_STABILITY=1`. Première validation : **862,15 s** ; campagne détaillée avec comptage optimisé : **546,46 s**. Graines déterministes `i × 7919`, équipes de bots identiques, matchs à élimination directe de 90 s de jeu.

### Statistiques détaillées (5 000 matchs)

| Mesure | Résultat |
| --- | ---: |
| Victoires équipe 0 / équipe 1 | 2 497 / 2 503 (49,94 % / 50,06 %) |
| Écart absolu des victoires | 6 matchs, soit 0,12 % de l’échantillon |
| Buts | 16 020 ; moyenne 3,204/match ; min. 0, max. 12 |
| Matchs avec au moins une équipe à 0 but | 1 549 (30,98 %) |
| Tirs au but | 1 276 matchs (25,52 %) ; 13 218 tirs individuels |
| Tirs / passes / arrêts / tacles | 70 355 / 287 179 / 44 353 / 60 248 |
| Par match : tirs / passes / arrêts / tacles | 14,071 / 57,436 / 8,871 / 12,050 |
| Interceptions / dribbles / poteaux / tirs manqués | 57 329 / 67 253 / 2 352 / 2 213 |
| Plus longue simulation | 15 151 ticks, soit 252,52 s simulées (tirs au but compris) |
| Résultats nuls non départagés / valeurs numériques invalides / matchs bloqués | 0 / 0 / 0 |

Répartition des buts totaux par match : 0→151, 1→580, 2→1 026, 3→1 210, 4→1 019, 5→599, 6→286, 7→78, 8→38, 9→11, 10→1, 11→0, 12→1. Il s’agit d’un test de symétrie sur deux équipes de bots, pas d’une mesure de l’équité entre nations avec spectateurs.
- Commandes : test explicite de l’acceptation et de l’application de **TIR**, **PASSE** et **SPRINT** ajouté.
- Voix : `WebSpeechTTS` est le fournisseur navigateur par défaut ; ElevenLabs reste une activation explicite de régie, sans clé dans le dépôt.
- Performance : le build est valide ; le chunk `main` de ~613 kB reste la priorité d’optimisation front-end suivante. La régie affiche déjà FPS et ms/frame pour la mesure réelle en aperçu.
- Navigateur réel (Chromium intégré, match 3D, fenêtre active) : à 387×657 en qualité basse, **59,4 FPS**, p95 **17,5 ms**, heap JS **30,9 Mo** ; à 1080×1920 en qualité basse, **44,8 FPS**, p95 **50,1 ms**, heap JS **39,2 Mo** ; en qualité haute à 1080×1920, **23,7 FPS**, p95 **67,3 ms**, heap JS **39,6 Mo**. Fenêtres de mesure de 5–7 s : valeurs indicatives propres à cette machine et au serveur de développement. Le canvas WebGL, le score, le chrono, les pseudos et la régie connectée sont visibles ; journal régie sans erreur au moment de la vérification.
- Aperçu Vercel : [diffusion de la branche](https://nation-arena-git-feature-gameplay-stab-1afe36-ozaances-projects.vercel.app/) (déploiement initial `dpl_61yEiHkDEw3UXZPsJnSXu6c8pKnb`, `READY`, HTTP 200). Projet `nation-arena` avec protection SSO des URL d’aperçu ; se connecter à Vercel si demandé. La régie statique est disponible à `/admin.html`, mais sa communication `BroadcastChannel` exige des onglets du même navigateur (cf. README).
- Production vérifiée séparément : `nation-arena.vercel.app` pointe toujours sur `main` (`e9ba454`, déploiement `dpl_88GZMbN8haHbGWY6AD4LxecBvrZi`). Aucune fusion, promotion ni modification de production effectuée.

## Prochaine étape

Mission 02 finalisée. À envisager dans une mission distincte : optimisation du rendu haute résolution et du chunk `main`, puis validation sur matériel cible. Aucun bug moteur reproductible n’a été trouvé pendant la campagne longue.
