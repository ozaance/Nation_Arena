# NATIONS ARENA — *CHOOSE. PLAY. CONQUER.*

Jeu de football arcade 3D (5 contre 5) piloté par les commentaires d'un live TikTok. Les spectateurs rejoignent une nation en écrivant son nom, puis jouent un tournoi automatique à 8 nations.

## Lancement

```bash
npm install
npm run dev          # http://localhost:5173  (diffusion 9:16)
                     # http://localhost:5173/admin.html  (régie)
npm test             # tests du moteur et du tournoi
npm run build        # build de production dans dist/
```

Paramètres d'URL de la diffusion : `?q=low|medium|high` (qualité), `?reg=10` (durée des inscriptions en s), `?autostart=0`, `?sim=30` (debug : avance rapide de 30 s).

**OBS / TikTok LIVE Studio** : source navigateur `http://localhost:5173/?q=high` en **1080×1920**. La régie communique via le websocket du serveur de dev, donc elle fonctionne aussi avec la source navigateur d'OBS. Sans serveur de dev (build statique), le canal se replie sur `BroadcastChannel`, qui ne marche qu'entre onglets d'un même navigateur.

## Architecture

```
src/engine/   moteur pur TypeScript, sans DOM (testable sous Node)
  sim.ts         simulation 60 Hz : IA, physique du ballon, gardiens, tirs au but
  tournament.ts  tableau QF → DF → finale
  roster.ts      inscriptions + rotation équitable + joueurs virtuels
  commands.ts    analyse des commentaires (pays, emoji drapeau, TIR/PASSE/SPRINT) + anti-spam
  leaderboard.ts classement persistant (nations, buteurs) sur un stockage clé-valeur
src/game/     orchestration (Game) + commentateur événementiel (voix navigateur, ElevenLabs optionnel)
src/render/   Three.js : stade, joueurs semi-cartoon procéduraux, ralentis, confettis, trophée, audio synthétisé
src/adapters/ interface LiveSource + spectateurs simulés (point d'entrée du futur connecteur TikTok)
src/ui/       diffusion 9:16 (React) et régie (admin.html)
```

Le rendu lit l'état du moteur sans jamais le modifier. Toutes les entrées (commentaires simulés, régie, futur TikTok) passent par `Game.chat()` / `Game.gift()`. Les cadeaux ne déclenchent que des remerciements et des confettis, sans aucun effet sportif.

## Intégrer TikTok LIVE (à faire)

Implémenter `LiveSource` (`src/adapters/live.ts`) dans un petit service Node qui relaie les commentaires et les cadeaux vers la diffusion (message `chat` / `gift` du canal). Aucune connexion TikTok n'est incluse dans ce prototype.
