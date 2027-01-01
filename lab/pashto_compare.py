import os, subprocess, sys, time, jiwer
from faster_whisper import WhisperModel
from common import fleurs, norm
m = sys.argv[1]; d = "ct2"
subprocess.check_call(["ct2-transformers-converter", "--model", m, "--output_dir", d, "--quantization", "int8", "--copy_files", *sys.argv[2:]])
print("SIZE", sum(os.path.getsize(f"{d}/{f}") for f in os.listdir(d)) // 10**6, "MB", os.listdir(d))
rows = fleurs("ps_af", 100); w = WhisperModel(d, device="cpu", compute_type="int8", cpu_threads=4)
for beam, kw in ((1, {}), (5, {}), (5, {"vad_filter": True, "word_timestamps": True, "condition_on_previous_text": False})):
    t = time.time(); H = []; sec = 0
    for _, p, _r in rows:
        s, i = w.transcribe(p, language="ps", task="transcribe", beam_size=beam, **kw); H.append(" ".join(x.text for x in s)); sec += i.duration
    R = [norm(r[2], "ps") for r in rows]; N = [norm(h, "ps") for h in H]
    print(f"RESULT {m} beam={beam} {'full' if kw else ''} WER {100*jiwer.wer(R,N):.1f} CER {100*jiwer.cer(R,N):.1f} audio {sec:.0f}s took {time.time()-t:.0f}s", flush=True)
for r, h in list(zip(rows, H))[:5]: print("REF", r[2], "\nGOT", h)
