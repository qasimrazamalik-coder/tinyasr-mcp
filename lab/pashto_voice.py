"""Turn the Pashto Ghag voice (Apache-2.0, Nasimbahar/pashto-ghag-yourtts) into one ONNX file without pickles."""
import json, os, sys, numpy as np, torch, hashlib
from huggingface_hub import snapshot_download
d = snapshot_download("Nasimbahar/pashto-ghag-yourtts"); cfg = json.load(open(d + "/config.json", encoding="utf-8"))
known = json.load(open(d + "/KNOWN_SPEAKERS.json", encoding="utf-8")); print(json.dumps(known, ensure_ascii=False)[:1500])
a = cfg["model_args"]; c = cfg["characters"]; print({k: a.get(k) for k in ("num_chars","use_d_vector_file","d_vector_dim","use_sdp","use_language_embedding","embedded_language_dim","noise_scale","inference_noise_scale","length_scale","inference_noise_scale_dp","encoder_sample_rate")}); print("CHARS", json.dumps(c, ensure_ascii=False)); print({k: cfg.get(k) for k in ("add_blank","use_phonemes","text_cleaner","enable_eos_bos_chars","audio")})
print("FILES", sorted(os.listdir(d)))
import glob
for f in glob.glob(d + "/*.md") + glob.glob(d + "/*.py"):
    t = open(f, encoding="utf-8").read(); print("FILE", f.split("/")[-1], len(t)); print(t[:6000] if f.endswith(".py") else "\n".join(l for l in t.split("\n") if "clean" in l.lower()))
from TTS.tts.utils.text import cleaners
if not hasattr(cleaners, cfg["text_cleaner"]): print("CLEANER missing, using whitespace only"); setattr(cleaners, cfg["text_cleaner"], lambda t, lang=None: " ".join(t.split()))
from TTS.tts.configs.vits_config import VitsConfig
from TTS.tts.models.vits import Vits
# The release names its speakers but does not carry their voice vectors. We do not copy one person's voice:
# each voice here is the average of many anonymous FLEURS speakers (CC-BY 4.0).
import csv, glob, soundfile as sf
from TTS.tts.utils.speakers import SpeakerManager
from common import fleurs, norm
rows = fleurs("ps_af", 0); gender = {}
from huggingface_hub import hf_hub_download
for l in open(hf_hub_download("google/fleurs", "data/ps_af/test.tsv", repo_type="dataset"), encoding="utf-8"):
    r = l.rstrip("\n").split("\t"); gender[r[1]] = r[-1]
enc = SpeakerManager(encoder_model_path=d + "/model_se.pth", encoder_config_path=d + "/config_se.json", use_cuda=False)
vec = {"MALE": [], "FEMALE": []}
for _, p, _t in rows:
    g = gender.get(os.path.basename(p), "").upper()
    if g in vec and len(vec[g]) < 60:
        e = np.array(enc.compute_embedding_from_clip(p), dtype=np.float32).reshape(-1); vec[g].append(e)
print("CLIPS", {k: len(v) for k, v in vec.items()}, "NORM", np.linalg.norm(next(v for v in vec.values() if v)[0]))
voices = {}
for g, v in vec.items():
    if v:
        v = np.stack(v); n = np.linalg.norm(v, axis=1).mean(); mean = v.mean(0); print(g, "mean norm", np.linalg.norm(mean)); voices[g.lower()] = mean / np.linalg.norm(mean) * n
json.dump({k: {"name": k, "embedding": v.tolist()} for k, v in voices.items()}, open("dv.json", "w"))
for x in ("d_vector_file", "speakers_file"): cfg[x] = a[x] = None
cfg["d_vector_file"] = a["d_vector_file"] = ["dv.json"]
a["speaker_encoder_model_path"] = d + "/model_se.pth"; a["speaker_encoder_config_path"] = d + "/config_se.json"; cfg["datasets"] = []; cfg["test_sentences_file"] = ""
json.dump(cfg, open("rt.json", "w")); vc = VitsConfig(); vc.load_json("rt.json"); m = Vits.init_from_config(vc); m.load_checkpoint(vc, d + "/best_model.pth", eval=True); m.eval()
tk = m.tokenizer; T = "سلام، زما نوم نسيم دی او زه په کابل کې اوسېږم."
ids = tk.text_to_ids(T); print("IDS", ids[:30], "BLANK", tk.characters.blank_id, "VOCAB", json.dumps(tk.characters.vocab, ensure_ascii=False)); print("CLEAN", repr(tk.text_cleaner(T)) if tk.text_cleaner else None)
os.makedirs("out", exist_ok=True); sr = cfg["audio"]["sample_rate"]
for k, e in voices.items(): np.save(f"out/{k}.npy", e)
json.dump({"vocab": tk.characters.vocab, "blank": tk.characters.blank_id}, open("out/vocab.json", "w"), ensure_ascii=False)
class W(torch.nn.Module):
    def __init__(s): super().__init__(); s.m = m
    def forward(s, input, input_lengths, scales, voice):
        s.m.inference_noise_scale = scales[0]; s.m.length_scale = scales[1]; s.m.inference_noise_scale_dp = scales[2]
        return s.m.inference(input, aux_input={"x_lengths": input_lengths, "d_vectors": voice, "speaker_ids": None, "language_ids": None, "durations": None})["model_outputs"]
m.disc = None; m.posterior_encoder = m.posterior_encoder; v = torch.tensor(next(iter(voices.values())))[None]
x = torch.tensor([ids]); s = torch.tensor([m.inference_noise_scale, m.length_scale, m.inference_noise_scale_dp], dtype=torch.float32); print("SCALES", s)
m.forward = None if False else m.forward
torch.onnx.export(W(), (x, torch.tensor([x.shape[1]]), s, v), "out/voice.onnx", opset_version=17, dynamo=False, input_names=["input","input_lengths","scales","voice"], output_names=["output"], dynamic_axes={"input": {1: "t"}, "output": {2: "n"}})
import onnxruntime as ort
o = ort.InferenceSession("out/voice.onnx").run(None, {"input": x.numpy(), "input_lengths": np.array([x.shape[1]]), "scales": s.numpy(), "voice": v.numpy()})[0]; print("ONNX", o.shape, os.path.getsize("out/voice.onnx") // 10**6, "MB"); sf.write("out/onnx.wav", o.reshape(-1), sr)

# round trip: does a Pashto listener model understand the voice?
import subprocess, jiwer
from huggingface_hub import snapshot_download as sd
src = sd("Nasimbahar/pashto-ghag-whisper-medium-asr", local_dir="src", ignore_patterns=["*.pt", "optimizer*", "checkpoint*/*"])
tc = json.load(open(src + "/tokenizer_config.json", encoding="utf-8")); tc.pop("extra_special_tokens", None) if isinstance(tc.get("extra_special_tokens"), list) else None; json.dump(tc, open(src + "/tokenizer_config.json", "w", encoding="utf-8"), ensure_ascii=False)
subprocess.check_call(["ct2-transformers-converter", "--model", src, "--output_dir", "ct2", "--quantization", "int8", "--copy_files", "tokenizer.json"])
from faster_whisper import WhisperModel
import torchaudio
w = WhisperModel("ct2", device="cpu", compute_type="int8", cpu_threads=4); ses = ort.InferenceSession("out/voice.onnx"); texts = [r[2] for r in rows if len(r[2]) < 120][:25]
for k, e in voices.items():
    for sc in ([0.667, 1.0, 0.8], [0.4, 1.1, 0.5], [0.3, 1.2, 0.3]):
        H = []; np.random.seed(1)
        for n, t in enumerate(texts):
            z = np.array([tk.text_to_ids(t)]); o = ses.run(None, {"input": z, "input_lengths": np.array([z.shape[1]]), "scales": np.array(sc, dtype=np.float32), "voice": e[None].astype(np.float32)})[0].reshape(-1)
            if n < 2: sf.write(f"out/{k}_{sc[0]}_{n}.wav", o, sr)
            H.append(" ".join(x.text for x in w.transcribe(torchaudio.functional.resample(torch.tensor(o), sr, 16000).numpy(), language="ps", beam_size=5)[0]))
        print("RESULT voice", k, sc, "CER %.1f WER %.1f" % (100 * jiwer.cer([norm(t, "ps") for t in texts], [norm(h, "ps") for h in H]), 100 * jiwer.wer([norm(t, "ps") for t in texts], [norm(h, "ps") for h in H])), flush=True)
