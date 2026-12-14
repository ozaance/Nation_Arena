# Mission 03A — Diagnostic et optimisation des performances

Dernière mise à jour : 2026-12-14. **03A terminée localement ; 03B non commencée, en attente de validation.**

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
