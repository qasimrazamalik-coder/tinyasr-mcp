"""Pack the model files that the extras download, and print their fingerprints."""
import hashlib, json, os, shutil, sys, tarfile, numpy as np
from huggingface_hub import snapshot_download
os.makedirs("rel", exist_ok=True)
def pack(name, folder, mode="w:gz"):
    p = f"rel/{name}"
    with tarfile.open(p, mode) as t:
        for root, _, files in sorted(os.walk(folder)):
            for f in sorted(files):
                full = os.path.join(root, f); i = t.gettarinfo(full, os.path.relpath(full, folder)); i.uid = i.gid = i.mtime = 0; i.uname = i.gname = ""; i.mode = 0o644
                with open(full, "rb") as h: t.addfile(i, h)
    d = hashlib.sha256(open(p, "rb").read()).hexdigest(); print("PACK", name, os.path.getsize(p), d, flush=True)
for lang, rev in (("hindi", "0ec944736087f6815201c3efc6403e58b24ae091"), ("punjabi", "0a5769ef4ff9ec823cd64ba6b216bd6c8f3c4ca3")):
    d = snapshot_download(f"sulabhkatiyar/indic-tiny-tts-{lang}", revision=rev, local_dir=lang, allow_patterns=["LICENSE.md", "README.md", "MANIFEST.json", "config.json", "onnx/*", "indic_tiny_tts/*"], ignore_patterns=["*/_data/romanised/*"])
    shutil.rmtree(f"{lang}/.cache", ignore_errors=True); pack(f"voice-{lang}.tar.gz", lang)
v = json.load(open("voice/vocab.json", encoding="utf-8")); g = sys.argv[1]; scales = [float(x) for x in sys.argv[2].split(",")]
os.makedirs("vp"); shutil.copy("voice/voice.onnx", "vp/voice.onnx")
ids = {c: i for i, c in enumerate(v["vocab"])} if isinstance(v["vocab"], list) else v["vocab"]
chars = [None] * (max(ids.values()) + 1)
for c, i in ids.items(): chars[i] = c
json.dump({"characters": chars, "blank": v["blank"], "noise": scales[0], "length": scales[1], "noise_w": scales[2], "rate": 22050, "voice": [round(float(x), 6) for x in np.load(f"voice/{g}.npy")],
           "replace": {".": "۔", "!": "۔", "।": "۔", "?": "؟", ",": "،", ";": "،", "؛": "،", ":": "،", "-": " ", "ہ": "ه", "ھ": "ه", "ے": "ې", "ك": "ک", "ۀ": "هٔ"}}, open("vp/voice.json", "w", encoding="utf-8"), ensure_ascii=False)
open("vp/README.txt", "w", encoding="utf-8").write("Pashto voice. Model: Nasimbahar/pashto-ghag-yourtts by Nasim Bahar (Apache-2.0), changed to ONNX by Qasim Raza Malik.\nThe voice is an average of 60 anonymous speakers of Google's FLEURS test set (CC-BY 4.0). It is not any real person's voice.\n")
pack("voice-pashto.tar.gz", "vp")
open("ct2/README.txt", "w", encoding="utf-8").write(sys.argv[3] + "\nChanged to CTranslate2 int8 by Qasim Raza Malik.\n")
pack("pashto-speech.tar.gz", "ct2")
