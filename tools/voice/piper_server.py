"""NATIONS ARENA — serveur de voix local (Piper TTS, gratuit, hors ligne).

Lancé et piloté par le serveur Vite (vite.config.ts, route /__voice). Protocole : une requête JSON par ligne
sur l'entrée standard {"id": n, "t": "texte"}, une réponse JSON par ligne {"id": n, "wav": "<base64>"} ou
{"id": n, "err": "..."}. Aucun réseau : le modèle est lu depuis .voice/models/ (installé par installer-voix.command).
"""
import base64, io, json, re, sys, time, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((ROOT / "tools/voice/voix.json").read_text(encoding="utf-8"))

# Prononciation : sigles et mots que la synthèse lit mal. Appliqué avant la synthèse, le texte affiché ne change pas.
LEXIQUE = [
    (r"\bRDC\b", "R D C"), (r"\bRD Congo\b", "R D Congo"), (r"\bDRC\b", "D R C"),
    # 04A-BIS : noms des bonus (affichés en anglais, prononcés à la française)
    (r"\b[Ss]peed\b", "Spide"), (r"\b[Ss]hoot\b", "Choute"), (r"\b[Aa]ttack\b", "Atake"), (r"\b[Dd]efense\b", "Défense"),
    (r"\b[Kk]eeper\b", "Kipeur"), (r"\b[Bb]oost\b", "boust"),
]


def prononcer(t: str) -> str:
    t = t.replace("_", " ")  # pseudos : « Léa_du_93 » -> « Léa du 93 »
    for a, b in LEXIQUE:
        t = re.sub(a, b, t)
    return t


def main() -> None:
    import onnxruntime
    from piper_tts import PiperVoice, SynthesisConfig

    choix = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] in CFG["voix"] else CFG["actif"]
    v = CFG["voix"][choix]
    model = ROOT / ".voice/models" / f"{v['modele']}.onnx"
    voice = PiperVoice.load(str(model))
    # 2 fils de calcul maximum : laisse le reste du processeur au jeu et à OBS.
    so = onnxruntime.SessionOptions(); so.intra_op_num_threads = 2; so.inter_op_num_threads = 1
    voice.session = onnxruntime.InferenceSession(str(model), sess_options=so, providers=["CPUExecutionProvider"])
    syn = SynthesisConfig(speaker_id=v["locuteur"], length_scale=v["vitesse"])
    print(json.dumps({"ready": choix, "modele": v["modele"], "locuteur": v["locuteur"]}), flush=True)
    for line in sys.stdin:
        try:
            req = json.loads(line); rid = req["id"]
        except Exception:
            continue
        try:
            b = io.BytesIO(); t0 = time.perf_counter()
            with wave.open(b, "wb") as w:
                voice.synthesize_wav(prononcer(str(req["t"])[:280]), w, syn_config=syn)
            out = {"id": rid, "wav": base64.b64encode(b.getvalue()).decode(), "ms": round((time.perf_counter() - t0) * 1000)}
        except Exception as e:  # une phrase ratée ne doit pas arrêter le serveur
            out = {"id": rid, "err": str(e)[:200]}
        sys.stdout.write(json.dumps(out) + "\n"); sys.stdout.flush()


if __name__ == "__main__":
    main()
