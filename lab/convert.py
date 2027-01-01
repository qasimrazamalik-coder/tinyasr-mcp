"""Pashto Ghag Whisper to CTranslate2 int8."""
import json, subprocess
from huggingface_hub import HfApi, snapshot_download
m = "Nasimbahar/pashto-ghag-whisper-medium-asr"; rev = HfApi().model_info(m).sha; print("REVISION", rev)
d = snapshot_download(m, revision=rev, local_dir="src", ignore_patterns=["*.pt", "optimizer*", "checkpoint*/*", "runs/*"]); t = d + "/tokenizer_config.json"
c = json.load(open(t, encoding="utf-8"))
if isinstance(c.get("extra_special_tokens"), list): del c["extra_special_tokens"]; json.dump(c, open(t, "w", encoding="utf-8"), ensure_ascii=False)
subprocess.check_call(["ct2-transformers-converter", "--model", d, "--output_dir", "ct2", "--quantization", "int8", "--copy_files", "tokenizer.json"])
