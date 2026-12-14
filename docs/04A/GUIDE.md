# NATIONS ARENA — Guide de démarrage du live

Pour : l'animateur, sur le MacBook Air (macOS 12). Durée : 2 minutes.

## Avant le premier live (une seule fois)

1. Ouvrir **LIVE Center / LIVE Producer** de TikTok dans le navigateur, avec le compte qui diffusera.
2. Si TikTok propose une **URL de serveur** et une **clé de diffusion** : les copier.
   - Si la page renvoie ailleurs, le compte n'a pas encore l'accès « clé de diffusion ». Le live depuis OBS est alors impossible : voir « Blocages » dans `docs/04A/RAPPORT.md`.
3. Dans OBS, aller dans **Réglages → Stream** :
   - Service : **Personnalisé** ;
   - coller l'URL du serveur et la clé ;
   - **OK**.
   - Ne jamais partager cette clé : elle permet de diffuser sur votre compte. Elle reste dans OBS, jamais dans GitHub.
   - TikTok peut générer une nouvelle clé à chaque live. Dans ce cas, la recoller avant chaque diffusion.
4. **Crédit de la voix du commentateur** (exigé par sa licence CC BY 4.0) : ajouter dans la description du compte ou du live :
   « Voix du commentateur : synthèse Piper, modèle fr_FR-mls-medium, données Multilingual LibriSpeech, CC BY 4.0, openslr.org/94 ».
5. La voix s'installe toute seule au premier lancement (environ 400 Mo, connexion Internet nécessaire une fois).

## À chaque live

### 1. Lancer NATIONS ARENA

Dans le Finder, ouvrir le dossier du projet, puis `tools/live/`, et double-cliquer sur **`lancer-nations-arena.command`**.

- La première fois, macOS peut demander une confirmation : clic droit → **Ouvrir**.
- Une fenêtre Terminal s'ouvre et prépare le jeu (environ 20 s).
- Elle ouvre ensuite **la régie** dans le navigateur et **OBS** sur la scène « LIVE ».
- **Laisser la fenêtre Terminal ouverte pendant tout le live.**

### 2. Vérifier l'image et le son

Dans OBS :

- **Image :** la scène « LIVE » montre le jeu en format vertical, sans bouton ni curseur.
- **Son :** la jauge « Jeu NATIONS ARENA » du mélangeur audio bouge. On entend le stade et le commentateur dans les haut-parleurs du Mac.
- **Micro et webcam :** il n'y en a pas dans la scène. Ils sont désactivés par défaut.
- **Écran noir ou message d'erreur :** clic droit sur « Jeu NATIONS ARENA » → **Propriétés** → **Actualiser le cache de la page actuelle**.

Dans la régie (navigateur) :

- **« Diffusion connectée »** et un nombre de FPS proche de 30 ou plus.
- **Nouveau tournoi** pour repartir de zéro ; **Clore les inscriptions** pour lancer les matchs plus vite.

### 3. Démarrer la diffusion

Dans OBS, cliquer sur **Démarrer le streaming**. OBS demande une confirmation, puis le live commence.

- En bas d'OBS, surveiller :
  - les **images perdues** (doivent rester proches de 0 %) ;
  - le **voyant** (vert = bon).
- Pour arrêter : **Arrêter le streaming** dans OBS, puis fermer OBS et la fenêtre Terminal.

## Bonnes pratiques sur ce Mac

- Fermer les autres applications (navigateur avec de nombreux onglets, éditeurs…) : la machine n'a que 2 cœurs et 8 Go.
- Brancher le chargeur. Poser le Mac sur une surface dure (ventilation).
- Ne **pas** ouvrir la page du jeu dans un onglet : elle lancerait un second match indépendant. Seule la régie doit être ouverte dans le navigateur.
- Connexion : un débit montant d'au moins 5 Mb/s est conseillé pour 3 000 kb/s de vidéo.
  - En cas d'images perdues côté réseau : **Réglages → Sortie → Débit** à 2 500.

## En cas de problème

| Symptôme | Solution |
|---|---|
| La fenêtre Terminal affiche « port occupé » | Un ancien serveur tourne encore : fermer les anciennes fenêtres Terminal, ou redémarrer le Mac |
| Pas de voix du commentateur | Régie → Commentateur vocal activé ; le lanceur doit afficher « Voix du commentateur prête (Piper) ». Sinon, double-cliquer sur `tools/voice/installer-voix.command` (connexion Internet, une seule fois), puis relancer. Vérifier que la jauge audio bouge dans OBS |
| Image saccadée | Fermer les autres applications. Le jeu est en qualité « basse » par défaut, déjà la plus légère |
| OBS propose une mise à jour | Refuser : la version 32.1.2 est la dernière compatible avec macOS 12 |
