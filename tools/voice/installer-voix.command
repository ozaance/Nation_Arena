#!/bin/zsh
# NATIONS ARENA — installe la voix du commentateur (Piper TTS, gratuite, locale) dans .voice/ (ignoré par Git).
# Rien n'est installé dans le système : un environnement Python isolé + les modèles vocaux vérifiés (SHA-256).
set -e
cd "${0:A:h}/../.."
echo "\n  NATIONS ARENA — installation de la voix du commentateur\n"
[[ -x .voice/venv/bin/python ]] || /usr/bin/python3 -m venv .voice/venv
.voice/venv/bin/pip install -q --disable-pip-version-check "piper-tts==1.9.1" "onnxruntime==1.19.2"
mkdir -p .voice/models
for m in $(/usr/bin/python3 -I -c "import json;print(' '.join(json.load(open('tools/voice/voix.json'))['modeles']))"); do
  read url sha csha <<< $(/usr/bin/python3 -I -c "import json,sys;d=json.load(open('tools/voice/voix.json'))['modeles'][sys.argv[1]];print(d['url'],d['sha256'],d['config_sha256'])" $m)
  for f in "$m.onnx:$url:$sha" "$m.onnx.json:$url.json:$csha"; do
    n=${f%%:*}; rest=${f#*:}; h=${rest##*:}; u=${rest%:*}
    if [[ ! -f .voice/models/$n ]] || [[ $(shasum -a 256 .voice/models/$n | cut -d' ' -f1) != $h ]]; then
      echo "  • Téléchargement de $n…"; curl -fsSL "$u" -o .voice/models/$n.part
      [[ $(shasum -a 256 .voice/models/$n.part | cut -d' ' -f1) == $h ]] || { echo "  ✗ Empreinte invalide pour $n"; rm -f .voice/models/$n.part; exit 1; }
      mv .voice/models/$n.part .voice/models/$n
    fi
  done
done
echo '{"id":0,"t":"Test"}' | .voice/venv/bin/python -I -W ignore tools/voice/piper_server.py | grep -q '"wav"' && echo "  ✓ Voix installée et testée." || { echo "  ✗ La voix ne répond pas."; exit 1; }
