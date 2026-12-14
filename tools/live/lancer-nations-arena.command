#!/bin/zsh
# NATIONS ARENA — lanceur du live (mission 04A). Double-cliquer dans le Finder.
# 0. installe la voix du commentateur (Piper) si besoin ;
# 1. compile le jeu et lance le serveur local (régie, voix du commentateur, personnages privés lus sur le disque) ;
# 2. installe la configuration OBS « NATIONS ARENA » si elle n'existe pas encore (rien n'est écrasé) ;
# 3. ouvre la régie dans le navigateur et OBS sur la bonne scène.
# La diffusion n'est jamais démarrée automatiquement : c'est l'animateur qui clique sur « Démarrer le streaming » dans OBS.

cd "${0:A:h}/../.." || exit 1
PORT=5173
URL="http://127.0.0.1:$PORT"
OBSCFG="$HOME/Library/Application Support/obs-studio/basic"
LOG="${TMPDIR:-/tmp}/nations-arena-serveur.log"

echo ""
echo "  NATIONS ARENA — préparation du live"
echo "  ───────────────────────────────────"

# 0. Voix du commentateur (Piper, gratuite et locale) : installée une seule fois dans .voice/
if [[ ! -x .voice/venv/bin/python ]]; then
  echo "  • Première utilisation : installation de la voix du commentateur (environ 400 Mo, connexion Internet nécessaire)…"
  ./tools/voice/installer-voix.command || echo "  ⚠ Voix non installée : le live fonctionnera sans commentateur vocal."
fi

# 1. Serveur du jeu
if [[ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/__relay?probe")" == "204" ]]; then
  echo "  • Serveur du jeu déjà lancé ($URL)."
else
  if [[ ! -d node_modules ]]; then echo "  • Première utilisation : installation des dépendances…"; npm install || exit 1; fi
  echo "  • Compilation du jeu (version optimisée)…"
  npm run build > "$LOG" 2>&1 || { echo "  ✖ La compilation a échoué. Journal : $LOG"; exit 1; }
  echo "  • Lancement du serveur du jeu…"
  npx vite preview --host 127.0.0.1 --port $PORT --strictPort --bypass-lock >> "$LOG" 2>&1 &
  SERVER=$!
  for i in {1..60}; do
    [[ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/__relay?probe")" == "204" ]] && break
    sleep 1
  done
  if [[ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/__relay?probe")" != "204" ]]; then
    echo "  ✖ Le serveur ne répond pas. Le port $PORT est peut-être occupé. Journal : $LOG"; exit 1
  fi
  echo "  • Serveur prêt."
fi
if [[ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/__voice?t=")" == "204" ]]; then echo "  • Voix du commentateur prête (Piper).";
else echo "  ⚠ Voix du commentateur indisponible : le match sera diffusé sans commentaire vocal."; fi
[[ -d private-assets ]] || echo "  ⚠ Dossier private-assets absent : les joueurs procéduraux seront affichés."

# 2. Configuration OBS (copiée une seule fois)
if [[ -d /Applications/OBS.app ]]; then
  mkdir -p "$OBSCFG/profiles" "$OBSCFG/scenes"
  if [[ ! -d "$OBSCFG/profiles/NATIONS_ARENA" ]]; then cp -R tools/live/obs/profiles/NATIONS_ARENA "$OBSCFG/profiles/"; echo "  • Profil OBS « NATIONS ARENA » installé."; fi
  if [[ ! -f "$OBSCFG/scenes/NATIONS_ARENA.json" ]]; then cp tools/live/obs/scenes/NATIONS_ARENA.json "$OBSCFG/scenes/"; echo "  • Scène OBS « NATIONS ARENA » installée."; fi
else
  echo "  ⚠ OBS n'est pas installé dans Applications."
fi

# 3. Régie puis OBS
open "$URL/admin.html"
if [[ -d /Applications/OBS.app ]]; then
  if pgrep -xq OBS; then echo "  • OBS est déjà ouvert : vérifiez que le profil et la scène « NATIONS ARENA » sont sélectionnés.";
  else open -a /Applications/OBS.app --args --profile "NATIONS ARENA" --collection "NATIONS ARENA" --scene "LIVE"; fi
fi

echo ""
echo "  Prêt. Vérifiez l'image et le son dans OBS, puis cliquez sur « Démarrer le streaming »."
echo "  Ne pas ouvrir la page du jeu dans un autre onglet pendant le live (elle lancerait un second match)."
if [[ -n "$SERVER" ]]; then
  echo "  Laissez cette fenêtre ouverte pendant le live ; la fermer arrête le serveur du jeu."
  wait $SERVER
fi
