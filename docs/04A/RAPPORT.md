# Mission 04A — Préparation de la diffusion live : rapport

Date : 2026-12-14 (Claude Code). Branche `feature/visual-overhaul`, base `b7c5f3a`. **Non commité, en attente de validation.**

Guide d'utilisation : `docs/04A/GUIDE.md`.

## 1. Audit de l'ordinateur

| Élément | Constat |
|---|---|
| Modèle | MacBook Air 13" début 2015 (`MacBookAir7,2`) |
| macOS | 12.7.6 Monterey. **Dernière version possible** : macOS 13 n'est pas proposé pour ce modèle |
| Processeur | Intel Core i5-5350U, 1,8 GHz, 2 cœurs / 4 fils |
| Mémoire | 8 Go. En usage courant, la mémoire est saturée et le swap atteint 6,4 Go sur 7 avec l'éditeur, le navigateur, OBS et le jeu ouverts |
| Carte graphique | Intel HD Graphics 6000 (1,5 Go partagés), Metal pris en charge |
| Disque | 12,6 Go libres |
| Encodeurs vidéo (VideoToolbox) | **H.264 matériel disponible** (Quick Sync, `h264.gva`). HEVC logiciel seulement, à éviter |
| OBS Studio | Absent au départ. **Installé avec ton accord : 32.1.2 Intel**, dernière version compatible macOS 12. Image officielle GitHub, empreinte SHA-256 vérifiée, application notariée (*Developer ID : Wizards of OBS LLC*). Les versions 32.2 et suivantes exigent macOS 13 |
| Capture vidéo | Possible (capture d'écran ScreenCaptureKit à partir de macOS 12.5), mais demande l'autorisation « Enregistrement de l'écran » |
| Capture du son interne | **Impossible nativement sous macOS 12** (la capture audio d'application exige macOS 13). Contournement classique : pilote audio virtuel (BlackHole), à installer. **Non retenu** : voir §2 |
| Voix françaises locales | Thomas (fr-FR), Amélie (fr-CA) |

## 2. Méthode de capture retenue : source navigateur d'OBS

OBS affiche directement la page du jeu (**source navigateur**, moteur Chromium intégré, accélération matérielle active). Le son de la page est envoyé dans OBS (« Contrôler l'audio via OBS »).

Pourquoi c'est la méthode la moins gourmande :
- **Un seul rendu.** Il n'y a ni fenêtre Chrome à capturer, ni double composition, ni capture d'écran.
- **Aucune permission système** n'est nécessaire (ni enregistrement de l'écran, ni micro, ni caméra), et **aucun pilote audio** n'est à installer.
- **La page est cadencée à 30 i/s**, la fréquence de sortie : le jeu ne calcule pas d'images inutiles.

**Problème trouvé et corrigé.** Le commentateur utilisait la synthèse vocale du navigateur, jouée par le système hors de la page. OBS ne l'aurait donc **pas** capté.
- Ajout d'une **voix locale** : le serveur local synthétise chaque réplique et la page la joue elle-même. OBS la capte avec le reste du son.
- **Voix utilisée : Piper TTS**, modèle `fr_FR-mls-medium` sous CC BY 4.0. Elle remplace la voix Apple Thomas, interdite en diffusion publique par la licence macOS. Détails, licences et échantillons : `docs/04A/VOIX.md`, mesures : §12.
- En diffusion : Piper, sinon silence ; jamais de voix Apple.

## 3. Mode diffusion (`?diffusion=1`)

Audit de l'existant :
- **Déjà en place :**
  - format 9:16 ;
  - aucun bouton d'administration (la régie est une page séparée) ;
  - bouton « activer le son » masqué ;
  - score, chrono, pseudos et sous-titres lisibles.
- **Ajouts 04A :**
  - curseur masqué ;
  - icône vide pour supprimer l'erreur réseau `favicon.ico` ;
  - voix locale captée par OBS (§2).
- **Personnages 3D privés :** chargés depuis le disque local par le serveur du live, sans jamais être copiés dans `dist/`. Seuls les 4 fichiers `senegal-*` sont servis, et uniquement aux connexions locales. Vérifié : captures, vidéos et autres fichiers du dossier privé ne sont pas accessibles.
- **Direction artistique :** inchangée.

**Zones TikTok LIVE** (repérage approximatif, voir `scene-obs-zones-tiktok.jpg`) :
- score, chrono, consigne et sous-titres sont dans la bande sûre, entre 11 et 25 % de la hauteur ;
- le logo déborde légèrement sous le bandeau du haut (élément décoratif) ;
- **limite :** la caméra suit le ballon, qui passe souvent dans le tiers bas, recouvert par les commentaires TikTok. La caméra validée en 03C-BIS n'a pas été modifiée (pas de refonte graphique). C'est une piste pour une mission ultérieure : recadrer l'action plus haut.

## 4. Serveur local du live

| | Serveur de développement | **Version compilée (retenue)** |
|---|---|---|
| Jeu seul, 720×1280, qualité basse, 5 min | 57,3 FPS, pire fenêtre de 10 s à 30,8, 31 images > 100 ms, résolution réduite à 80 % | **59,4 FPS, pire fenêtre à 55,9**, 7 images > 100 ms, résolution 100 % |

Pour utiliser la version compilée, deux ajouts au serveur local (`vite preview`), sans dépendance nouvelle :
- **relais régie ↔ diffusion `/__relay`** (flux SSE + POST), qui remplace le websocket du mode développement. Testé entre deux navigateurs distincts : la régie affiche « Diffusion connectée », reçoit l'état du jeu et ses commandes sont appliquées ;
- lecture des personnages privés depuis le disque.

Tout est réservé aux connexions locales. Hors serveur local (Vercel), le jeu se replie comme avant sur `BroadcastChannel`.

L'état envoyé à la régie inclut désormais la mémoire graphique (géométries, textures), pour surveiller un live long.

## 5. Configuration OBS (`tools/live/obs/`)

- **Profil « NATIONS ARENA » :**
  - 720×1280, 30 i/s ;
  - sortie avancée, **encodeur matériel Apple VT H.264**, débit moyen 3 000 kb/s plafonné à 3 500 (le débit constant matériel exige macOS 13), image clé toutes les 2 s, profil Main, sans images B ;
  - audio AAC 128 kb/s, 48 kHz ;
  - enregistrement en MP4 hybride dans `~/Movies`, avec le même encodeur que la diffusion (aucun coût supplémentaire).
  - **Point technique :** le mode « simple » d'OBS ne propose pas l'encodeur matériel sur les Mac Intel (identifiant réservé à Apple Silicon dans le code d'OBS 32.1.2). D'où le mode avancé.
- **Service :** RTMP personnalisé, serveur et clé **vides**. L'animateur les colle depuis TikTok, aucun secret dans le dépôt.
- **Scène « LIVE » :**
  - une seule source navigateur `http://127.0.0.1:5173/?diffusion=1&q=low` (720×1280, 30 i/s, audio contrôlé par OBS, écoute et sortie) ;
  - source verrouillée ;
  - **aucun micro, aucune webcam, aucun son du bureau.**
- **Confirmation** demandée avant de démarrer et d'arrêter la diffusion ; assistant de premier lancement et mises à jour automatiques désactivés (32.1.2 est la dernière version compatible).
- **Bug corrigé pendant les tests :** la source était d'abord réglée sur « écoute seulement », donc le son n'aurait pas été diffusé. Corrigé en « écoute et sortie », puis vérifié dans l'enregistrement.

## 6. Lanceur unique (`tools/live/lancer-nations-arena.command`)

Double-clic dans le Finder :
1. compile le jeu et lance le serveur local ;
2. installe le profil et la scène OBS s'ils n'existent pas (rien n'est écrasé) ;
3. ouvre la régie dans le navigateur ;
4. ouvre OBS sur la scène « LIVE ».

La diffusion **n'est jamais démarrée automatiquement**.

## 7. Performances mesurées

Machine décrite au §1, applications habituelles ouvertes (éditeur, navigateur), réseau non sollicité. Qualité basse, 720×1280.

CPU : en % d'un cœur (la machine en offre 4 logiques). « CPU libre » : part inoccupée de toute la machine.

**A. Jeu seul dans Chrome (sans OBS)**

| Test | Durée | FPS moyen | Pire fenêtre de 10 s | Images > 100 ms | Remarques |
|---|---|---|---|---|---|
| Serveur de développement | 30 min, 13 matchs | 42,3 | 20,2 | 134 | **Perturbé** par des téléchargements en parallèle. CPU du jeu 74 % ; RAM 612 Mo, stable (aucune fuite) |
| Serveur de développement | 5 min | 57,3 | 30,8 | 31 | Résolution abaissée à 80 % par l'adaptation automatique |
| **Version compilée** | 5 min | **59,4** | **55,9** | 7 | Résolution 100 % |

**B. Jeu dans OBS (source navigateur, cadencée à 30 i/s)**

| Test | Durée | FPS du jeu (moy. / min) | Sortie OBS (moy. / min) | Perdues au rendu | Perdues à l'encodage | CPU OBS + navigateur intégré (moy. / max) | CPU libre (moy. / min) | RAM OBS |
|---|---|---|---|---|---|---|---|---|
| OBS ouvert, sans enregistrement | 5 min | 29,9 / 26 | 30,0 / 30 | 0 / 9 036 | — | 100 % / 116 % | 43 % / 33 % | 562 Mo |
| Enregistrement local | 10 min | 29,8 / 22 | 30,0 / 30 | 0 / 18 090 | 1 / 18 078 | 107 % / 130 % | 38 % / 21 % | 535 Mo |
| Endurance + enregistrement, **avant correctifs** | 30 min | 29,4 / 14 | 29,0 / 14,5 | 1 536 / 54 108 (2,8 %) | 325 (0,9 %) | 106 % / 144 % | 36 % / 15 % | 446 Mo |
| **Endurance + enregistrement, après correctifs** | 30 min | **29,3 / 16** | **29,97 / 21,3** | **62 / 54 124 (0,1 %)** | **335 / 54 109 (0,6 %)** | 112 % / 140 % | 33 % / 22 % | 441 Mo (max 633) |

**Endurance avant correctifs.**
- Rendu propre pendant 23 minutes, puis temps de rendu d'OBS dégradé (25 à 45 ms au lieu d'environ 11) jusqu'à la fin.
- La dégradation persistait après le test et a disparu au redémarrage d'OBS.
- Correctifs appliqués :
  - géométrie d'ombre partagée au lieu de 10 nouvelles par match ;
  - libération des drapeaux du match précédent ;
  - un seul élément audio réutilisé par le commentateur, au lieu d'un nouveau par réplique.

**Endurance après correctifs.**
- Aucune dégradation dans le temps : le temps de rendu baisse même de 17 à 9 ms.
- Mémoire graphique stable : 79 → 85 géométries.
- Les pertes à l'encodage viennent presque toutes d'un seul épisode d'environ 100 s vers la 4e minute, pendant lequel le jeu lui-même a ralenti (perturbation système probable, mémoire saturée).

**Couverture.** Plusieurs tournois complets, toutes transitions comprises : inscriptions, présentation, match, résultat, cérémonie et nouveau tournoi. Environ 13 matchs par demi-heure.

**Fichiers produits.**
- H.264 matériel 720×1280 à 30 i/s, environ 3 000 kb/s, et AAC 127 kb/s, 48 kHz.
- Pistes vidéo et audio de même durée (602,6 s et 1 803,7 s) : pas de dérive audio.
- Image et sous-titres d'un but simultanés ; niveau sonore qui monte dans la seconde du but.

**Encodage sous macOS 12.** Le journal d'OBS indique que le débit constant (CBR) de l'encodeur matériel exige macOS 13. La configuration utilise donc un **débit moyen de 3 000 kb/s plafonné à 3 500 kb/s** (fenêtre de 1,5 s), vérifié dans le journal.

**Non mesuré :** diffusion réelle vers TikTok (débit montant, stabilité réseau, latence).

## 8. Compatibilité TikTok

- **TikTok LIVE Studio n'existe que sous Windows** d'après les sources consultées. Quelques sites affirment l'inverse, sans source officielle.
- **Sur Mac, la voie est OBS + clé de diffusion** (URL RTMP + clé), obtenue dans **LIVE Center / LIVE Producer** (`livecenter.tiktok.com/producer`).
- **L'accès à la clé est une autorisation distincte du simple LIVE mobile.** TikTok ne publie pas de critères officiels.
  - Les guides tiers citent en général : au moins 1 000 abonnés, l'âge et l'historique du compte, le respect des règles, et des variations selon la région.
  - Seul le compte lui-même permet de vérifier : si la page renvoie ailleurs, l'accès n'est pas ouvert.
- **La clé peut être propre à chaque session** : la régénérer si OBS ne se connecte plus.
- **Réglages conseillés** (sources non officielles concordantes) : vertical, H.264, débit constant de 2 500 à 4 000 kb/s, image clé toutes les 2 s, 30 i/s, AAC 128 kb/s.
  - La configuration livrée les respecte, **sauf le débit constant** : impossible en matériel sous macOS 12. Elle utilise un débit moyen de 3 000 kb/s plafonné à 3 500, mesuré à environ 3 000 kb/s dans les enregistrements.
  - **Aucune page officielle TikTok** donnant ces exigences n'a été trouvée (deux recherches, uniquement des sites tiers). La conformité aux exigences officielles **n'est donc pas vérifiable** ; seul un premier live réel le confirmera.
- **Règles à faire vérifier avant tout live public :**
  - contenu automatisé ou non filmé ;
  - cadeaux sans effet sportif (déjà le cas) ;
  - usage de noms de pays et de drapeaux.
- Aucun LIVE n'a été lancé, aucune connexion à TikTok n'a été tentée, aucun contournement n'a été utilisé.

Sources : [OBS – versions macOS](https://obsproject.com/kb/macos-versions), [OBS – téléchargement](https://obsproject.com/download), [Guide stream key (streamer.guide)](https://streamer.guide/guides/how-to-go-live-on-tiktok), [Livepush – TikTok stream key](https://livepush.io/blog/tiktok-stream-key/), [BIGVU – stream key 2026](https://bigvu.tv/blog/how-to-get-a-tiktok-stream-key), [Metricool – TikTok LIVE Studio](https://metricool.com/what-is-tiktok-live-studio/), [OBS ↔ TikTok (obs-versions.com)](https://obs-versions.com/blog/obs-tiktok-live-streaming-guide).

## 9. Blocages et limites

0. ~~Bloquant : droits de la voix du commentateur.~~ **Levé** : la voix Apple est remplacée par Piper, sous CC BY 4.0, en citant la source (§12, `docs/04A/VOIX.md`).
1. **Clé de diffusion TikTok non vérifiée.** Il faut l'accès LIVE Producer du compte : c'est la condition bloquante principale.
2. **Aucune diffusion réelle testée** : ni débit montant, ni ingestion TikTok, ni latence. Seuls des enregistrements locaux ont été faits.
3. **OBS 32.1.2 n'est plus maintenu** pour macOS 12, et ce Mac ne peut pas passer à macOS 13.
4. **Mémoire saturée** quand l'éditeur et le navigateur restent ouverts : il faut les fermer pendant un live.
5. **Action souvent dans le tiers bas**, sous les commentaires TikTok (caméra non modifiée, §3).
6. **Synchronisation audio.**
   - Vérifiée par les pistes (durées identiques) et par le niveau sonore, qui monte dans la seconde qui suit chaque but.
   - Délai de la voix : voir §12, mesuré pendant l'endurance avec Piper.
   - Pas de mesure à l'image près ; écoute humaine recommandée.
7. **Capture de la fenêtre OBS elle-même non faite** : il aurait fallu accorder l'autorisation « Enregistrement de l'écran ». La capture livrée est l'image de sortie de la scène, prise par OBS.
8. **Endurance du jeu seul (30 min) perturbée** par des téléchargements faits en parallèle. Mesure conservée et signalée dans le tableau.
9. **Contrôle à distance d'OBS** (obs-websocket, protégé par mot de passe) activé seulement pendant les mesures, puis désactivé et mot de passe effacé.
10. **Enregistrements de test** conservés dans `~/Movies`, environ 2 Go : `2026-12-14 16-37-04.mp4`, `16-48-47.mp4`, `17-27-41.mp4`, `17-58-30.mp4`. À supprimer à ta convenance ; je n'ai rien supprimé.

11. ~~Serveur de développement exposé au réseau local.~~ **Corrigé** (§12) : `npm run dev` et `npm run preview` n'écoutent plus que sur 127.0.0.1, et `private-assets/` est filtré aussi en développement.

## 10. Livrables (privés, `private-assets/captures-04a/`)

- `scene-obs-LIVE.png` : image de sortie de la scène OBS « LIVE ».
- `scene-obs-zones-tiktok.jpg` : la même scène et deux images d'enregistrement, avec les zones TikTok superposées.
- `demo-obs-60s.mp4` : extrait de 60 s de l'enregistrement OBS (720×1280, son compris : stade + commentateur).
- Les enregistrements complets (10 et 30 min) restent dans `~/Movies`.

## 11. Vérifications finales avant commit (validation finale 04A)

| Vérification | Résultat |
|---|---|
| Relecture intégrale du diff | Faite. 10 fichiers modifiés (+ `docs/04A/`, `tools/live/`), aucun dans `src/engine/`. Une faiblesse trouvée et corrigée (ligne suivante). |
| Serveur local limité à la machine | Écoute uniquement sur `127.0.0.1:5173` ; connexion depuis l'adresse Wi-Fi du Mac refusée. |
| Fichiers privés non récupérables | Seuls `senegal-*.glb/png/json` sont servis. Captures, traversées de dossiers (`..%2f`, `%2e%2e`), `/@fs/…/.ssh`, `package.json`, `.env`, sources : la page d'accueil du jeu est renvoyée, jamais le fichier. Aucun fichier privé dans `dist/`. |
| Durcissement ajouté | Un site web ouvert sur le même Mac pouvait envoyer des commandes au relais ou faire synthétiser du texte. Désormais, `/__relay`, `/__voice` et les personnages privés refusent toute requête dont l'en-tête Origin vient d'un autre site (testé : 404) ou dont l'hôte n'est pas 127.0.0.1/localhost (anti « DNS rebinding », testé : 403). |
| Configuration OBS sans secret | `service.json` : serveur et clé vides. Aucun mot de passe, jeton ni clé dans `tools/live/`. Télécommande d'OBS (obs-websocket) désactivée, mot de passe vide, port 4455 fermé. |
| Encodage vs exigences TikTok | Conforme aux recommandations non officielles, sauf débit constant remplacé par un débit moyen plafonné. Exigences officielles introuvables (§8). |
| **Droits de la voix locale** | **Problème bloquant**, voir ci-dessous. Aucun fichier audio du système n'est dans le dépôt : la voix est synthétisée à la volée par `say` et jamais enregistrée dans le projet. |
| Lanceur après fermeture et réouverture | 1) Tout fermé : compile, sert le jeu, ouvre la régie et OBS sur le profil, la collection et la scène « LIVE ». 2) Relancé alors que tout est ouvert : réutilise le serveur, ne rouvre pas OBS (un seul processus). 3) Serveur arrêté puis relancé, OBS resté ouvert : la page dans OBS se reconnecte seule (match en cours, 27–28 FPS). Aucun démarrage de diffusion ni d'enregistrement dans le journal d'OBS. |
| Moteur sportif | Inchangé (`src/engine/` absent du diff). |
| Tests et compilation | `tsc --noEmit` OK ; 38 tests réussis, 1 ignoré ; `npm run build` OK. |

### Droits de la voix locale : problème bloquant

Le contrat de licence de macOS Monterey (https://www.apple.com/legal/sla/docs/macOSMonterey.pdf, §2.F « Voices ») indique :

> « Subject to the terms and conditions of this License, you may use the system voices included in the Apple Software ("System Voices") (i) while running the Apple Software and (ii) to create your own original content and projects for your personal, non-commercial use. No other use of the System Voices is permitted by this License, including but not limited to the use, reproduction, display, performance, recording, publishing or redistribution of any of the System Voices in a profit, non-profit, public sharing or commercial context. »

Un live TikTok public est un « public sharing context ». La voix Thomas ne peut donc pas être diffusée en public. Le même problème touchait déjà la voix du navigateur sur Mac, qui utilise les mêmes voix système.

Pistes gratuites à étudier (non faites, hors périmètre 04A) :
- moteur libre local (Piper avec une voix française dont la licence autorise la diffusion, à vérifier voix par voix ; ou eSpeak NG, plus robotique). L'architecture `/__voice` permet de changer de moteur sans toucher au jeu ;
- répliques enregistrées par l'animateur ;
- voix coupée pendant les lives publics (bandeaux écrits seulement) ; possible dès aujourd'hui depuis la régie.

Ceci est une lecture de la licence, pas un avis juridique.

## 12. Levée du blocage de la voix (option 2 retenue)

- **Voix du commentateur en diffusion : Piper TTS local**, modèle `fr_FR-mls-medium` (CC BY 4.0, usage commercial et public autorisé en citant la source). Elle remplace la voix Apple. Comparatif, licences exactes, sources officielles et échantillons : `docs/04A/VOIX.md`.
- **Voix Apple exclues de la diffusion.** `say` est retiré du serveur, et en mode diffusion la voix du navigateur n'est plus jamais utilisée, sans paramètre pour la réactiver. Si Piper manque ou tombe en panne, la diffusion reste muette.
- **Endurance de 30 min dans OBS avec Piper :**
  - 29,9 i/s en sortie, jeu à 29,7 FPS ;
  - 0,41 % d'images perdues au rendu et 0,21 % à l'encodage ;
  - Piper : 15 % d'un cœur et 272 Mo ;
  - délai de la voix : 0,54 s en moyenne, 95 % sous 1,3 s.
  - Détails : `docs/04A/VOIX.md` §8.
- **Sécurité :** les serveurs n'écoutent plus que sur la machine, `private-assets/` est filtré aussi en développement (`docs/04A/VOIX.md` §9).
- **Tests :** 12 nouveaux tests sur la voix (file, cache, priorité, plantages, délai, jamais deux voix à la fois, aucune voix Apple en diffusion). Au total, 50 tests réussis et 1 ignoré ; compilation OK.
- **Attribution :** le crédit CC BY 4.0 de la voix active est affiché à l'écran pendant les inscriptions (`docs/04A/VOIX.md` §5).
- **Clôture :** mission validée par le porteur du projet, voix A retenue.
- **Limites :**
  - crédit à reprendre aussi dans la description du live ;
  - la prononciation de certains pseudos peut nécessiter des corrections ;
  - 400 Mo d'installation et une connexion Internet au premier lancement ;
  - aucun live réel.

