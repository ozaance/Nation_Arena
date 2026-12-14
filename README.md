# NATIONS ARENA — *CHOOSE. PLAY. CONQUER.*

Jeu de football arcade 3D (5 contre 5) piloté par les commentaires d'un live TikTok. Les spectateurs rejoignent une nation en écrivant son nom, puis jouent un tournoi automatique à 8 nations, tirées d'une réserve de 9 (France, Brésil, Argentine, Maroc, Sénégal, Espagne, Portugal, Algérie, RD Congo) avec rotation équitable : une nation différente se repose à chaque tournoi.

## Lancement

```bash
npm install
npm run dev          # http://localhost:5173  (diffusion 9:16)
                     # http://localhost:5173/admin.html  (régie)
npm test             # tests du moteur et du tournoi
npm run build        # build de production dans dist/
```

Paramètres d'URL de la diffusion : `?q=low|medium|high` (qualité), `?reg=10` (durée des inscriptions en s), `?autostart=0`, `?sim=30` (debug : avance rapide de 30 s), `?demoGifts=12&demoKind=super&demoNation=cod` (démonstration : cadeaux simulés toutes les 12 s).

**Live (OBS, macOS)** : double-cliquer sur `tools/live/lancer-nations-arena.command`. Le lanceur compile le jeu, démarre le serveur local `http://127.0.0.1:5173`, ouvre la régie et OBS sur la scène « LIVE ». La scène est une source navigateur 720×1280 à 30 i/s, `?diffusion=1&q=low`, son capté par OBS. Guide : `docs/04A/GUIDE.md` ; configuration OBS : `tools/live/obs/`.
Le serveur local (dev comme `vite preview`) fournit :
- le relais régie ↔ diffusion (websocket en dev, `/__relay` en preview) ;
- la voix du commentateur (`/__voice`) : **Piper TTS** local, modèle `fr_FR-mls-medium` sous CC BY 4.0, installé dans `.voice/` (ignoré par Git) par `tools/voice/installer-voix.command`. Choix de la voix : `tools/voice/voix.json`. Licences et crédit à afficher : `docs/04A/VOIX.md` ;
- les personnages privés `senegal-*`, lus sur le disque. Le reste de `private-assets/` n'est jamais servi.

Les serveurs n'écoutent que sur 127.0.0.1 : ils ne sont pas accessibles depuis le Wi-Fi. En diffusion (`?diffusion=1`), la voix est Piper ou rien : la voix du navigateur, qui utilise sur Mac les voix Apple réservées à un usage personnel, n'est jamais employée. Hors diffusion (tests privés, aperçu Vercel), le commentateur utilise la voix du navigateur, et le canal se replie sur `BroadcastChannel` (onglets d'un même navigateur).

## Architecture

```
src/engine/   moteur pur TypeScript, sans DOM (testable sous Node)
  sim.ts         simulation 60 Hz : IA, physique du ballon, gardiens, tirs au but
  tournament.ts  tableau QF → DF → finale
  roster.ts      inscriptions + rotation équitable + joueurs virtuels
  commands.ts    analyse des commentaires (pays, emoji drapeau, TIR/PASSE/SPRINT) + anti-spam
  leaderboard.ts classement persistant (nations, buteurs) sur un stockage clé-valeur
  boosts.ts      GIFT POWER SYSTEM : six bonus temporaires plafonnés (04A-BIS)
  rotation.ts    choix des 8 nations d'un tournoi dans la réserve (rotation équitable)
src/game/     orchestration (Game) + commentateur événementiel (voix navigateur, ElevenLabs optionnel)
src/render/   Three.js : stade, joueurs semi-cartoon procéduraux, ralentis, confettis, trophée, audio synthétisé
src/adapters/ interface LiveSource + spectateurs simulés (point d'entrée du futur connecteur TikTok)
src/ui/       diffusion 9:16 (React) et régie (admin.html)
```

Le rendu lit l'état du moteur sans jamais le modifier. Toutes les entrées (commentaires simulés, régie, futur TikTok) passent par `Game.chat()`, `Game.simulatedGift()` (régie, démonstrations) ou `Game.realGift()` (futur connecteur TikTok).

## GIFT POWER SYSTEM (04A-BIS, expérimental)

**Règle validée du cahier des charges (04A-BIS)** : « Les cadeaux TikTok pourront déclencher des bonus sportifs temporaires, plafonnés et équilibrés, susceptibles d'influencer indirectement le résultat d'un match. Aucun cadeau ne doit garantir un but, une victoire ou une récompense financière. La participation gratuite reste accessible à tous. Les cadeaux réels ne seront activés qu'après validation de la conformité TikTok et de l'intégration officielle. » Elle remplace l'ancienne règle « cadeaux : animations et remerciements seulement ».

Décisions validées par le porteur du projet (14 décembre 2026) : six bonus et paramètres actuels conservés ; plafond accepté (≈ 66 % de victoires au maximum simulé) ; « Congo » désigne la RDC ; rotation des neuf nations ; GIFT POWER SYSTEM validé en mode simulation uniquement.

Un cadeau peut donner à la nation que soutient le spectateur un bonus sportif **temporaire et plafonné** : SPEED, SHOOT, ATTACK, DEFENSE, KEEPER ou SUPER (5 à 15 %, 5 à 15 s de jeu). Plafonds : +15 % par caractéristique, 20 points par équipe, 3 bonus actifs par équipe, pas de cumul d'un même bonus (prolongation seulement), délais anti-spam. Aucun bonus ne marque de but ni ne garantit une victoire ; tout est réglable et **coupable instantanément** dans la régie. Les **cadeaux réels n'ont aucun effet sportif** (`REAL_GIFT_EFFECTS_ENABLED = false`) tant que la conformité TikTok et l'intégration officielle ne sont pas validées ; seuls les cadeaux simulés de la régie déclenchent des bonus. Rapports : `docs/04A-BIS/`.

## Intégrer TikTok LIVE (à faire)

Implémenter `LiveSource` (`src/adapters/live.ts`) dans un petit service Node qui relaie les commentaires (message `chat`) et les cadeaux réels vers `Game.realGift()`. Le message `gift` du canal est réservé aux cadeaux simulés de la régie. Aucune connexion TikTok n'est incluse dans ce prototype.
