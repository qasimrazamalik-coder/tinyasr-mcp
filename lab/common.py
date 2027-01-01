import csv, glob, os, random, re, subprocess, tarfile, unicodedata
from huggingface_hub import hf_hub_download

ONE = {"ps": {"ي": "ی", "ى": "ی", "ې": "ی", "ۍ": "ی", "ئ": "ی", "ك": "ک", "گ": "ګ", "ہ": "ه", "ة": "ه", "ۀ": "ه"}}
def norm(s, lang=""):
    s = unicodedata.normalize("NFKC", s)
    if lang in ("ur", "ps", "ar"):
        s = "".join(c for c in s if unicodedata.category(c) != "Mn").replace("\u200c", "").replace("\u0640", "")
    for a, b in ONE.get(lang, {}).items():
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", "".join(c if c.isalnum() or unicodedata.category(c) in ("Mn", "Mc") else " " for c in s)).strip().lower()

def fleurs(code, n, seed=1):
    """n random clips of the FLEURS test set: (id, wav path, reference)"""
    tsv = hf_hub_download("google/fleurs", f"data/{code}/test.tsv", repo_type="dataset")
    tar = hf_hub_download("google/fleurs", f"data/{code}/audio/test.tar.gz", repo_type="dataset")
    d = f"/tmp/fleurs/{code}"
    if not os.path.isdir(d):
        os.makedirs(d)
        with tarfile.open(tar) as t: t.extractall(d, filter="data")
    wav = {os.path.basename(p): p for p in glob.glob(d + "/**/*.wav", recursive=True)}
    rows = [r.rstrip("\n").split("\t") for r in open(tsv, encoding="utf-8")]
    rows = [(r[0], wav[r[1]], r[2]) for r in rows if r[1] in wav]
    random.Random(seed).shuffle(rows)
    return rows[:n] if n else rows
