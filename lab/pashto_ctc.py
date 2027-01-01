import sys, torch, soundfile as sf, jiwer
from transformers import AutoProcessor, AutoModelForCTC
from common import fleurs, norm
m = sys.argv[1]; rows = fleurs("ps_af", 100); p = AutoProcessor.from_pretrained(m); w = AutoModelForCTC.from_pretrained(m).eval(); H = []
for _, f, _r in rows:
    a = sf.read(f, dtype="float32")[0]
    with torch.no_grad(): H.append(p.batch_decode(w(**p(a, sampling_rate=16000, return_tensors="pt")).logits.argmax(-1))[0])
R = [norm(r[2], "ps") for r in rows]; N = [norm(h, "ps") for h in H]
print(f"RESULT {m} WER {100*jiwer.wer(R,N):.1f} CER {100*jiwer.cer(R,N):.1f}")
