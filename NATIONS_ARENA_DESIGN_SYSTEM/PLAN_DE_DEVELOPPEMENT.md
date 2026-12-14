# Plan de développement — mission 03

## Contexte rapporté (à revérifier dans Git)
Mission 02 : feature/gameplay-stabilization, c5c2eb7 ; 9 tests, build réussi, 5 000 matchs, 2 497 / 2 503 victoires, 16 020 buts, 1 276 séances de penalties, aucun blocage ni NaN. Production main/e9ba454 selon dernier rapport. Mission 03 : feature/visual-overhaul poussée, preview prête, premier lot dans arena.ts ; non validé artistiquement. Claude a mesuré environ 5 FPS sur Mac Intel HD 6000, sans comparaison directe. Mission 02 : 44,8 FPS bas / 23,7 haut à 1080×1920 sur machine de référence, heap ~39 Mo ; conditions non nécessairement identiques.

## 03A — Diagnostic prioritaire
Lire AGENTS.md et PROJECT_STATUS.md ; vérifier branches, worktrees, changements et agents actifs. Ne rien écraser. Comparer mission 02 et preview actuelle sur même machine, navigateur, viewport, DPR, qualité, scénario, durée. Vérifier accélération matérielle/WebGL, GPU, draw calls, triangles, ombres, postprocessing, résolution, DOM, temps CPU/GPU si disponible. Mesurer FPS et temps de frame. Identifier les causes et optimiser avant d'ajouter des détails. Si accès au Mac impossible, fournir protocole reproductible et signaler la limite. Git/npm via accès hôte approuvé si sandbox bloque ; ne pas contourner les permissions.

## 03B — Personnages
Prototype d'un modèle léger riggé et animé, import GLB, test à dix joueurs. Valider visuellement et mesurer FPS avant déclinaisons. Si aucun asset gratuit/licencié satisfaisant, signaler le blocage et proposer options, ne pas acheter.

## 03C — Stade
Stade unique, foule par textures/billboards/instancing, éclairage précalculé ou simplifié, drapeaux, pelouse, trophée. Éviter les effets lourds permanents.

## 03D — Match et interface
Adapter maquette 2 au gameplay 5v5, caméra stable, HUD, pseudos, ballon, CTA et zones de sécurité.

## 03E — Spectacle
But, penalties, victoire et commentateur ; effets courts et plafonnés, qualité basse fonctionnelle. Ne pas modifier les règles du moteur.

## 03F — Validation
Tests, build, simulation de non-régression, mesures comparables, captures avant/après, aperçu Vercel, audit indépendant Claude Code après arrêt des modifications Codex. Mettre à jour PROJECT_STATUS.md à chaque lot. Ne pas fusionner main ni modifier production sans validation explicite.

Mission 04 (ultérieure) : infrastructure temps réel sécurisée puis connexion TikTok LIVE réelle ; pas dans le périmètre actuel.
