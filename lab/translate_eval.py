import csv, sys, time, sacrebleu, ctranslate2, sentencepiece
from huggingface_hub import snapshot_download, hf_hub_download
C = {"en": "en_us", "ur": "ur_pk", "hi": "hi_in", "pa": "pa_in", "ps": "ps_af"}; S = {}
for l, c in C.items():
    S[l] = {}
    for r in open(hf_hub_download("google/fleurs", f"data/{c}/test.tsv", repo_type="dataset"), encoding="utf-8"):
        r = r.rstrip("\n").split("\t"); S[l].setdefault(r[0], r[2].strip())
d = snapshot_download("santhosh/madlad400-3b-ct2"); sp = sentencepiece.SentencePieceProcessor(model_file=d + "/sentencepiece.model")
t = ctranslate2.Translator(d, device="cpu", compute_type="int8", intra_threads=4)
import itertools
for KW, (a, b) in itertools.product(({}, {"no_repeat_ngram_size": 5, "repetition_penalty": 1.1}), [("ur","en"),("en","ur"),("hi","en"),("en","hi"),("pa","en"),("en","pa"),("ps","en"),("en","ps")]):
    ids = sorted(set(S[a]) & set(S[b]), key=int)[:80]; t0 = time.time()
    r = t.translate_batch([sp.encode(f"<2{b}> {S[a][i]}", out_type=str) + ["</s>"] for i in ids], beam_size=4, max_batch_size=1024, batch_type="tokens", **KW, max_decoding_length=400)
    H = [sp.decode(x.hypotheses[0]) for x in r]; R = [S[b][i] for i in ids]
    print(f"RESULT eos {'penalty' if KW else 'plain'} {a}->{b} n={len(ids)} chrF {sacrebleu.corpus_chrf(H,[R]).score:.1f} BLEU {sacrebleu.corpus_bleu(H,[R]).score:.1f} {time.time()-t0:.0f}s", flush=True)
    for i, h in list(zip(ids, H))[:2]: print("SRC", S[a][i], "\nREF", S[b][i], "\nGOT", h)
