"""Word error rate of TinyASR through our own tool, on FLEURS test clips (CC-BY 4.0)."""
import glob, os, subprocess, sys, jiwer
from common import fleurs, norm
code, lang, n = sys.argv[1], sys.argv[2], int((sys.argv + [200])[3])
rows = fleurs(code, n); out = f"/tmp/out-{lang}"; files = [r[1] for r in rows]
for i in range(0, len(files), 50):
    subprocess.check_call(["node", os.environ.get("CLI", "../skills/tinyasr-voice/scripts/tinyasr.mjs"), *files[i:i + 50], "--lang", lang, "--format", "txt", "--out", out], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
H = []
for f in files:
    p = os.path.join(out, os.path.splitext(os.path.basename(f))[0] + ".txt"); H.append(open(p, encoding="utf-8").read() if os.path.exists(p) else "")
R = [norm(r[2], lang) for r in rows]; N = [norm(h, lang) for h in H]
print(f"RESULT tinyasr {lang} clips {len(rows)} words {sum(len(r.split()) for r in R)} WER {100*jiwer.wer(R,N):.1f} CER {100*jiwer.cer(R,N):.1f} empty {sum(not h for h in N)}")
for r, h in list(zip(rows, H))[:2]: print("REF", r[2], "\nGOT", h.strip())
