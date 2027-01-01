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
if not hasattr(cleaners, cfg["text_cleaner"]): print("CLEANER missing, using whitespace only"); setattr(cleaners, cfg["text_cleaner"], lambda t: " ".join(t.split()))
from TTS.tts.configs.vits_config import VitsConfig
from TTS.tts.models.vits import Vits
for x in ("d_vector_file","speakers_file"): cfg[x] = a[x] = d + "/speakers.pth"
a["speaker_encoder_model_path"] = d + "/model_se.pth"; a["speaker_encoder_config_path"] = d + "/config_se.json"; cfg["datasets"] = []; cfg["test_sentences_file"] = ""
json.dump(cfg, open("rt.json", "w")); vc = VitsConfig(); vc.load_json("rt.json"); m = Vits.init_from_config(vc); m.load_checkpoint(vc, d + "/best_model.pth", eval=True); m.eval()
tk = m.tokenizer; T = "سلام، زما نوم نسيم دی او زه په کابل کې اوسېږم."
ids = tk.text_to_ids(T); print("IDS", ids[:30], "BLANK", tk.characters.blank_id, "VOCAB", json.dumps(tk.characters.vocab, ensure_ascii=False)); print("CLEAN", repr(tk.text_cleaner(T)) if tk.text_cleaner else None)
sm = m.speaker_manager; names = list(sm.name_to_id); print(len(names), names[:12])
os.makedirs("out", exist_ok=True); import soundfile as sf
sr = cfg["audio"]["sample_rate"]
for k in known:
    try:
        e = np.array(sm.get_mean_embedding(k["original_client_id"], num_samples=None, randomize=False), dtype=np.float32); np.save("out/" + k["label"] + ".npy", e)
        with torch.no_grad(): o = m.inference(torch.tensor([ids]), aux_input={"d_vectors": torch.tensor(e)[None], "speaker_ids": None, "language_ids": None})
        sf.write("out/" + k["label"] + ".wav", o["model_outputs"][0, 0].numpy(), sr)
    except Exception as x: print(k["label"], repr(x)[:300])
class W(torch.nn.Module):
    def __init__(s): super().__init__(); s.m = m
    def forward(s, input, input_lengths, scales, voice):
        s.m.inference_noise_scale = scales[0]; s.m.length_scale = scales[1]; s.m.inference_noise_scale_dp = scales[2]
        return s.m.inference(input, aux_input={"x_lengths": input_lengths, "d_vectors": voice, "speaker_ids": None, "language_ids": None, "durations": None})["model_outputs"]
m.disc = None; m.posterior_encoder = m.posterior_encoder; lab = sorted(f for f in os.listdir("out") if f.endswith(".npy"))[0]; v = torch.tensor(np.load("out/" + lab))[None]
x = torch.tensor([ids]); s = torch.tensor([m.inference_noise_scale, m.length_scale, m.inference_noise_scale_dp], dtype=torch.float32); print("SCALES", s)
m.forward = None if False else m.forward
torch.onnx.export(W(), (x, torch.tensor([x.shape[1]]), s, v), "out/voice.onnx", opset_version=17, dynamo=False, input_names=["input","input_lengths","scales","voice"], output_names=["output"], dynamic_axes={"input": {1: "t"}, "output": {2: "n"}})
import onnxruntime as ort
o = ort.InferenceSession("out/voice.onnx").run(None, {"input": x.numpy(), "input_lengths": np.array([x.shape[1]]), "scales": s.numpy(), "voice": v.numpy()})[0]; print("ONNX", o.shape, os.path.getsize("out/voice.onnx") // 10**6, "MB"); sf.write("out/onnx.wav", o.reshape(-1), sr)
