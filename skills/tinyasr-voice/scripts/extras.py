"""Optional helper for tinyasr.mjs: Pashto speech, offline translation, spoken replies and speaker labels.

tinyasr.mjs starts it and talks to it in JSON, one message per line. Everything runs on this computer.
Models are downloaded once, from fixed versions, and checked against a SHA-256 fingerprint.
"""
import base64, glob, hashlib, io, json, os, re, shutil, subprocess, sys, tarfile, time, unicodedata, wave

HOME = os.environ.get("TINYASR_HOME") or os.path.join(os.path.expanduser("~"), ".cache", "tinyasr")
STORE = os.path.join(HOME, "extras", "models")
RATE = 16000
real_out = sys.stdout
sys.stdout = sys.stderr  # libraries may print; only answers go to the real output


class Problem(Exception):
    pass


def send(message):
    real_out.write(json.dumps(message, ensure_ascii=True) + "\n")
    real_out.flush()


def note(text):
    send({"note": text})


# ---- downloads ----
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "models.json"), encoding="utf-8") as f:
    MODELS = json.load(f)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def download(url, path, want, size):
    import urllib.request
    os.makedirs(os.path.dirname(path), exist_ok=True)
    part = "%s.%d.part" % (path, os.getpid())
    last = None
    for attempt in range(4):
        try:
            have = os.path.getsize(part) if os.path.exists(part) else 0
            request = urllib.request.Request(url, headers={"User-Agent": "tinyasr-mcp", **({"Range": "bytes=%d-" % have} if have else {})})
            with urllib.request.urlopen(request, timeout=60) as r, open(part, "ab" if have and r.status == 206 else "wb") as f:
                shutil.copyfileobj(r, f, 1 << 20)
            if sha256(part) == want:
                os.replace(part, path)
                return
            os.remove(part)
            last = "the file did not pass its checksum"
        except OSError as e:
            last = str(e)
            time.sleep(2 * (attempt + 1))
    if os.path.exists(part):
        os.remove(part)
    raise Problem("Could not download %s: %s" % (os.path.basename(path), last))


def model(name):
    """Folder of a model, downloaded on first use."""
    spec = MODELS[name]
    folder = os.path.join(STORE, name + "-" + spec["version"])
    done = os.path.join(folder, ".ready")
    if os.path.exists(done):
        return folder
    size = sum(f["mb"] for f in spec["files"])
    note("Downloading %s, %s (first use only)..." % (spec["title"], "%.1f GB" % (size / 1000) if size >= 1000 else "%d MB" % size))
    for f in spec["files"]:
        to = os.path.join(folder, *f["to"].split("/"))
        if not (os.path.exists(to) and sha256(to) == f["sha256"]):
            download(f["url"], to, f["sha256"], f["mb"])
        if f.get("unpack"):
            with tarfile.open(to) as t:
                root = os.path.realpath(folder)
                for m in t.getmembers():
                    if not (m.isfile() or m.isdir()) or os.path.commonpath([root, os.path.realpath(os.path.join(folder, m.name))]) != root:
                        raise Problem("Unsafe archive: " + f["to"])
                t.extractall(folder)
            os.remove(to)
    with open(done, "w") as f:
        f.write("ok")
    return folder


# ---- processor or graphics card ----
_device = None


def device():
    global _device
    if _device is None:
        _device = ("cpu", "int8")
        if os.environ.get("TINYASR_GPU") != "0":
            try:
                if sys.platform == "win32":
                    for d in glob.glob(os.path.join(sys.prefix, "Lib", "site-packages", "nvidia", "*", "bin")):
                        os.add_dll_directory(d)
                        os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]
                import ctranslate2
                if ctranslate2.get_cuda_device_count():
                    _device = ("cuda", "int8_float16")
            except Exception:
                pass
    return _device


def with_fallback(load, try_it):
    """Use the graphics card if it really works, otherwise the processor."""
    global _device
    kind, precision = device()
    if kind == "cuda":
        try:
            m = load(kind, precision)
            try_it(m)
            return m
        except Exception as e:
            note("The graphics card could not be used (%s). Using the processor." % str(e).split("\n")[0][:120])
            _device = ("cpu", "int8")
    return load("cpu", "int8")


def threads():
    return max(1, min(8, (os.cpu_count() or 2) // 2))


loaded = {}


def once(name, make):
    if name not in loaded:
        loaded[name] = make()
    return loaded[name]


# ---- translation (MADLAD-400) ----
TAGS = {"en": "en", "ur": "ur", "hi": "hi", "pa": "pa", "ps": "ps", "ar": "ar", "fa": "fa", "bn": "bn", "tr": "tr", "fr": "fr", "de": "de", "es": "es", "it": "it",
        "pt": "pt", "ru": "ru", "uk": "uk", "zh": "zh", "ja": "ja", "ko": "ko", "id": "id", "ms": "ms", "nl": "nl", "pl": "pl", "gu": "gu", "mr": "mr", "ta": "ta",
        "te": "te", "sd": "sd", "ne": "ne", "sw": "sw", "he": "iw", "vi": "vi", "th": "th", "ro": "ro", "el": "el", "sv": "sv", "da": "da", "fi": "fi", "hu": "hu", "cs": "cs"}


def translator():
    def make():
        import ctranslate2, sentencepiece
        folder = model("translate")
        sp = sentencepiece.SentencePieceProcessor(model_file=os.path.join(folder, "sentencepiece.model"))
        m = with_fallback(lambda d, p: ctranslate2.Translator(folder, device=d, compute_type=p, inter_threads=1, intra_threads=threads()),
                          lambda t: t.translate_batch([sp.encode("<2ur> Hello.", out_type=str) + ["</s>"]], max_decoding_length=8))
        return m, sp
    return once("translate", make)


def sentences(text):
    return [s.strip() for s in re.findall(r".+?(?:[.!?؟۔।]+[\"'”»)]*(?=\s|$)|$)", text, re.S) if s.strip()]


def pieces(sentence, sp, limit=180):
    """Very long sentences are cut at a comma or a space, so that nothing is dropped."""
    if len(sp.encode(sentence)) <= limit:
        return [sentence]
    words, out, cur = sentence.split(), [], []
    for w in words:
        cur.append(w)
        n = len(sp.encode(" ".join(cur)))
        if n > limit or (n > limit * 0.6 and w[-1] in ",،;:"):
            out.append(" ".join(cur))
            cur = []
    return out + ([" ".join(cur)] if cur else [])


def translate(lines, to):
    tag = TAGS.get(re.split(r"[-_]", to)[0])
    if not tag:
        raise Problem('Offline translation into "%s" is not set up. Choose from: %s' % (to, ", ".join(sorted(TAGS))))
    m, sp = translator()
    jobs = []
    for i, line in enumerate(lines):
        for s in sentences(line):
            jobs += [(i, p) for p in pieces(s, sp)]
    out = [[] for _ in lines]
    order = sorted(range(len(jobs)), key=lambda j: len(jobs[j][1]))
    got = {}
    for k in range(0, len(order), 64):
        part = order[k:k + 64]
        # without the end marker the model does not know where to stop, and makes up more text
        tokens = [sp.encode("<2%s> %s" % (tag, jobs[j][1]), out_type=str) + ["</s>"] for j in part]
        longest = max(map(len, tokens))
        res = m.translate_batch(tokens, beam_size=4, max_batch_size=2048, batch_type="tokens", no_repeat_ngram_size=8,
                                max_decoding_length=min(512, longest * 3 + 20))
        for j, r in zip(part, res):
            got[j] = re.sub(r"(?<=\d): (?=\d\d\b)", ":", re.sub(r"^[-–] +", "", sp.decode(r.hypotheses[0]).strip()))  # 7: 30 is 7:30
        if len(order) > 64:
            note("Translated %d of %d" % (min(k + 64, len(order)), len(order)))
    for j, (i, _) in enumerate(jobs):
        out[i].append(got[j])
    return [" ".join(x) for x in out]


# ---- sound files ----
def read_sound(path):
    import numpy as np
    with wave.open(path, "rb") as w:
        if w.getframerate() != RATE or w.getnchannels() != 1 or w.getsampwidth() != 2:
            raise Problem("The helper needs 16 kHz mono sound.")
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768


def write_sound(path, samples, rate):
    import numpy as np
    peak = float(np.max(np.abs(samples))) if len(samples) else 0
    if peak > 0:
        samples = samples * min(0.95 / peak, 4.0)
    with open(path, "xb") as f, wave.open(f, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes())


# ---- Pashto speech ----
def pashto(path, words):
    def make():
        import numpy as np
        from faster_whisper import WhisperModel
        folder = model("pashto-speech")
        return with_fallback(lambda d, p: WhisperModel(folder, device=d, compute_type=p, cpu_threads=threads()),
                             lambda m: list(m.transcribe(np.zeros(RATE, dtype=np.float32), language="ps")[0]))
    from faster_whisper import BatchedInferencePipeline
    from faster_whisper.vad import VadOptions, get_speech_timestamps
    m = once("pashto", make)
    sound = read_sound(path)
    # This model was trained without time marks. Read one stretch of speech at a time, each exactly once:
    # the usual way of moving through a recording goes back for leftovers and makes up text there.
    parts = []
    for t in get_speech_timestamps(sound, VadOptions(min_silence_duration_ms=600, max_speech_duration_s=25, speech_pad_ms=300)):
        a, b = t["start"] / RATE, t["end"] / RATE
        if parts and (b - parts[-1]["start"] < 8 or min(b - a, parts[-1]["end"] - parts[-1]["start"]) < 1.5 and b - parts[-1]["start"] < 25):
            parts[-1]["end"] = b  # very short pieces are understood better together
        else:
            parts.append({"start": a, "end": b})
    if not parts:
        return []
    got, info = BatchedInferencePipeline(m).transcribe(sound, language="ps", task="transcribe", beam_size=5, batch_size=8 if device()[0] == "cuda" else 1,
                                                       clip_timestamps=parts, word_timestamps=True, hotwords=words or None)
    out, told = [], 0
    for s in got:
        if s.no_speech_prob > 0.8 and s.avg_logprob < -1 or s.compression_ratio > 2.8 or len(s.text) > 35 * max(s.end - s.start, 0.1):
            continue
        out += [{"text": w.word.strip().replace(",", "،").replace("?", "؟"), "start": round(w.start, 3), "end": round(min(w.end, info.duration), 3)} for w in s.words or [] if w.word.strip()]
        if s.end - told > 60:
            told = s.end
            note("Pashto: %d of %d s" % (s.end, info.duration))
    return out


# ---- who is speaking ----
def speakers(path, count):
    def make():
        import sherpa_onnx
        folder = model("speakers")
        def build(n):
            c = sherpa_onnx.OfflineSpeakerDiarizationConfig(
                segmentation=sherpa_onnx.OfflineSpeakerSegmentationModelConfig(
                    pyannote=sherpa_onnx.OfflineSpeakerSegmentationPyannoteModelConfig(model=os.path.join(folder, "sherpa-onnx-pyannote-segmentation-3-0", "model.onnx")),
                    num_threads=threads()),
                embedding=sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=os.path.join(folder, "voice.onnx"), num_threads=threads()),
                clustering=sherpa_onnx.FastClusteringConfig(num_clusters=n or -1, threshold=0.5),
                min_duration_on=0.3, min_duration_off=0.5)
            if not c.validate():
                raise Problem("The speaker model could not be loaded.")
            return sherpa_onnx.OfflineSpeakerDiarization(c)
        return build
    sound = read_sound(path)
    if len(sound) < RATE:
        return []
    turns = once("speakers", make)(count).process(sound).sort_by_start_time()
    return [{"start": round(t.start, 2), "end": round(t.end, 2), "speaker": t.speaker} for t in turns]


# ---- voices ----
VOICES = {"en": "voice-en", "ur": "voice-ur", "hi": "voice-hi", "pa": "voice-pa", "ps": "voice-ps"}


def piper(name):
    def make():
        import sherpa_onnx
        folder = model(name)
        inner = next(d for d in glob.glob(os.path.join(folder, "*")) if os.path.isdir(d))
        c = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
            vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=glob.glob(os.path.join(inner, "*.onnx"))[0], tokens=os.path.join(inner, "tokens.txt"),
                                                       data_dir=os.path.join(inner, "espeak-ng-data"),
                                                       noise_scale=0.333, noise_scale_w=0.333, length_scale=1.1),  # calmer and a little slower: much clearer in Urdu
            num_threads=threads()), max_num_sentences=1)
        if not c.validate():
            raise Problem("The voice could not be loaded.")
        return sherpa_onnx.OfflineTts(c)
    t = once(name, make)

    def say(text, speed):
        import numpy as np
        a = t.generate(text, sid=0, speed=speed)
        return np.asarray(a.samples, dtype=np.float32), a.sample_rate
    return say


def tiny(name):
    def make():
        folder = model(name)
        sys.path.append(folder)  # both languages ship the same reader, so the first one found serves both
        from indic_tiny_tts.export.onnx_infer import TinyTTSOnnx
        return TinyTTSOnnx(folder, threads=threads())
    t = once(name, make)
    return lambda text, speed: (t.synthesize(text, speed=speed, seed=1), t.sample_rate)


PS_LOW = "صفر یو دوه درې څلور پنځه شپږ اوه اته نهه لس یوولس دولس دیارلس څوارلس پنځلس شپاړس اوولس اتلس نولس".split()
PS_TENS = [None, None, "ویشت", "دېرش", "څلوېښت", "پنځوس", "شپېته", "اویا", "اتیا", "نوي"]


def pashto_number(digits):
    """The Pashto voice cannot read digits, so numbers are written as words."""
    n = int(digits)
    if len(digits) > 6 or (digits[0] == "0" and len(digits) > 1):
        return " ".join(PS_LOW[int(d)] for d in digits)
    if n < 20:
        return PS_LOW[n]
    if n < 100:
        if n == 20:
            return "شل"
        return (PS_LOW[n % 10] + " " if n % 10 else "") + PS_TENS[n // 10]
    size, one, many = (1000, "زر", "زره") if n >= 1000 else (100, "سل", "سوه")
    head = ("یو " if n % size else "") + one if n // size == 1 else pashto_number(str(n // size)) + " " + many
    return head + (" " + pashto_number(str(n % size)) if n % size else "")


def pashto_voice(name):
    def make():
        import onnxruntime as ort
        folder = model(name)
        with open(os.path.join(folder, "voice.json"), encoding="utf-8") as f:
            cfg = json.load(f)
        o = ort.SessionOptions()
        o.intra_op_num_threads = threads()
        return ort.InferenceSession(os.path.join(folder, "voice.onnx"), o, providers=["CPUExecutionProvider"]), cfg
    s, cfg = once(name, make)
    ids = {c: i for i, c in enumerate(cfg["characters"])}

    def say(text, speed):
        import numpy as np
        text = re.sub(r"(?<=\d)[,٬](?=\d)", "", unicodedata.normalize("NFC", text))
        text = re.sub(r"\d+", lambda m: " %s " % pashto_number(m.group()), text)
        for a, b in cfg["replace"].items():
            text = text.replace(a, b)
        seq = [ids[c] for c in re.sub(r"\s+", " ", text).strip() if c in ids]
        if not seq:
            return np.zeros(0, dtype=np.float32), cfg["rate"]
        full = [cfg["blank"]] * (2 * len(seq) + 1)
        full[1::2] = seq
        feed = {"input": np.array([full], dtype=np.int64), "input_lengths": np.array([len(full)], dtype=np.int64),
                "scales": np.array([cfg["noise"], cfg["length"] / speed, cfg["noise_w"]], dtype=np.float32),
                "voice": np.array([cfg["voice"]], dtype=np.float32)}
        return s.run(None, feed)[0].reshape(-1), cfg["rate"]
    return say


def speak(text, lang, out, speed=1.0):
    import numpy as np
    lang = re.split(r"[-_]", lang)[0]
    if lang not in VOICES:
        raise Problem('There is no voice for "%s". Voices: %s' % (lang, ", ".join(sorted(VOICES))))
    name = VOICES[lang]
    say = {"en": piper, "ur": piper, "hi": tiny, "pa": tiny, "ps": pashto_voice}[lang](name)
    parts, rate = [], 16000
    for s in sentences(text):
        a, rate = say(s, float(speed))
        parts += [a, np.zeros(int(rate * 0.25), dtype=np.float32)]
    if not parts or not sum(len(p) for p in parts[::2]):
        raise Problem("There is nothing to say in this text.")
    samples = np.concatenate(parts)
    write_sound(out, samples, rate)
    return round(len(samples) / rate, 2)


# ---- conversation: cut the microphone into sentences ----
class Listener:
    LEAD = int(RATE * 0.35)  # the detector notices speech a little late: keep what came just before

    def __init__(self, vad):
        import sherpa_onnx
        self.config = sherpa_onnx.VadModelConfig(silero_vad=sherpa_onnx.SileroVadModelConfig(
            model=vad, threshold=0.5, min_silence_duration=0.7, min_speech_duration=0.3, max_speech_duration=25), sample_rate=RATE)
        self.window = self.config.silero_vad.window_size
        self.reset()

    def reset(self):
        import numpy as np
        import sherpa_onnx
        self.v = sherpa_onnx.VoiceActivityDetector(self.config, buffer_size_in_seconds=60)
        self.sound = np.zeros(0, dtype=np.float32)  # recent sound, starting at sample number self.first
        self.first = self.given = self.used = 0

    def push(self, raw, end):
        import numpy as np
        if raw:
            self.sound = np.concatenate([self.sound, np.frombuffer(base64.b64decode(raw), dtype=np.float32)])
        while self.first + len(self.sound) - self.given >= self.window:
            i = self.given - self.first
            self.v.accept_waveform(self.sound[i:i + self.window])
            self.given += self.window
        if end:
            self.v.flush()
        out = []
        while not self.v.empty():
            start, stop = self.v.front.start, self.v.front.start + len(self.v.front.samples)
            a = max(start - self.LEAD, self.used, self.first)
            self.used = stop
            out.append(base64.b64encode(self.sound[a - self.first:stop - self.first].tobytes()).decode())
            self.v.pop()
        extra = len(self.sound) - 60 * RATE
        if extra > 0:
            self.sound = self.sound[extra:]
            self.first += extra
        return out


def handle(m):
    op = m["op"]
    if op == "translate":
        return translate(m["lines"], m["to"])
    if op == "pashto":
        return pashto(m["file"], m.get("words"))
    if op == "speakers":
        return speakers(m["file"], m.get("count") or 0)
    if op == "speak":
        return speak(m["text"], m["lang"], m["out"], m.get("speed") or 1.0)
    if op == "listen":
        if m.get("vad"):
            loaded["listener"] = Listener(m["vad"])
        if m.get("reset"):
            loaded["listener"].reset()
        return loaded["listener"].push(m.get("sound"), m.get("end"))
    if op == "get":
        for name in m["models"]:
            model(name)
        return True
    if op == "check":
        import ctranslate2, faster_whisper, onnxruntime, sentencepiece, sherpa_onnx  # noqa: F401
        ready = [n for n, s in MODELS.items() if os.path.exists(os.path.join(STORE, n + "-" + s["version"], ".ready"))]
        return {"device": device()[0], "ready": ready}
    raise Problem("Unknown request " + op)


def main():
    for line in io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8"):
        if not line.strip():
            continue
        try:
            send({"ok": handle(json.loads(line))})
        except Problem as e:
            send({"error": str(e)})
        except Exception as e:
            import traceback
            traceback.print_exc()
            send({"error": "%s: %s" % (type(e).__name__, str(e).split("\n")[0][:300])})


if __name__ == "__main__":
    main()
