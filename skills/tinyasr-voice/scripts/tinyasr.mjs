#!/usr/bin/env node
// Speech to text on this computer with Telegram's TinyASR (Apache-2.0, github.com/dkaraush/tinyasr).
// Needs Node 18+ and FFmpeg. Nothing to compile or npm install. Audio never leaves the computer.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';

const COMMIT = 'c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
const SOURCE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${COMMIT}/`;
const CACHE = process.env.TINYASR_HOME || path.join(os.homedir(), '.cache', 'tinyasr');
const RATE = 16000;

// model file: the language codes it knows (read from the files themselves)
const PACKS = {
  'am': "am",
  'ar': "ar ar-EG ar-Levantine ar-Gulf ar-IQ ar-MA ar-DZ ar-TN ar-LY ar-SD ar-YE ar-MR",
  'be': "be",
  'bg-sr-hr-bs-sl-mk': "bg sr sr_latn hr bs sl mk",
  'bn': "bn",
  'el': "el",
  'en-es-it-pt': "es it pt",
  'en-km': "km",
  'en-ru-uk': "en ru uk",
  'fa': "fa",
  'fr-de': "fr de",
  'gu-bn-pa-si-or-as': "gu pa si or as",
  'he': "he",
  'hi-mr-ur': "hi hi-Deva mr mr-Deva ur",
  'hu-fi-et': "hu fi et",
  'id-ms': "id ms",
  'ja': "ja ja-Hira ja-Kana",
  'ka-hy': "ka hy",
  'kk-ky': "kk ky",
  'ko': "ko",
  'ku': "ku-Kurmanji ku-Sorani",
  'lt-lv': "lt lv",
  'mn': "mn",
  'my': "my",
  'nl-sv-no-da-is-af': "nl sv no-Bokmål no-Nynorsk da is af",
  'pl-cs-sk': "pl cs sk",
  'ro-sq': "ro sq",
  'ta-te-kn-ml': "ta te kn ml",
  'tg': "tg",
  'th-lo': "th lo",
  'tk': "tk",
  'tr-az': "tr az",
  'tt-ba': "tt ba",
  'uz': "uz-Latn uz-Latin-Russian uz-Cyrl",
  'vi': "vi",
  'yue': "yue",
  'zh': "zh-Hans zh-Hant"
};
const SHA256 = {
  'models/am.tzf.gz': '51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827',
  'models/ar.tzf.gz': '5fe1ead077de58c3ad899b9ca8f25bf64797872ca8f8a380d41a8ed927e8cbb4',
  'models/be.tzf.gz': '550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744',
  'models/bg-sr-hr-bs-sl-mk.tzf.gz': '633afa5ce0d5f8395bf340c40d74135e8c688e9039d7a29b2f3793ceb1fe55a9',
  'models/bn.tzf.gz': 'acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791',
  'models/el.tzf.gz': 'd3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361',
  'models/en-es-it-pt.tzf.gz': '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20',
  'models/en-km.tzf.gz': '3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590',
  'models/en-ru-uk.tzf.gz': '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53',
  'models/fa.tzf.gz': 'aaec798b1752cac92070a21f76ade1eb5773d118990345006f92891978a81514',
  'models/fr-de.tzf.gz': 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226',
  'models/gu-bn-pa-si-or-as.tzf.gz': '5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d',
  'models/he.tzf.gz': 'dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365',
  'models/hi-mr-ur.tzf.gz': '5f537351717b1770462a9d5b5c073e02a8f861b7610afcf517f7b7127cff3840',
  'models/hu-fi-et.tzf.gz': '1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353',
  'models/id-ms.tzf.gz': '6182c427226c7ac59e92690fb86cde8414eba8ecb41af1d048bfb19d0e552756',
  'models/ja.tzf.gz': 'a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7',
  'models/ka-hy.tzf.gz': '28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b',
  'models/kk-ky.tzf.gz': '8cebf29c2f128fbbeed46a93681f47303dc80d0418a723671ba56fe2c2da1f06',
  'models/ko.tzf.gz': '90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0',
  'models/ku.tzf.gz': '9036cad19914bbdef6e57e75632c397bfea8a38fa2c247ac07098deb73e4b04a',
  'models/lt-lv.tzf.gz': '908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991',
  'models/mn.tzf.gz': '4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295',
  'models/my.tzf.gz': 'd0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce',
  'models/nl-sv-no-da-is-af.tzf.gz': 'f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234',
  'models/pl-cs-sk.tzf.gz': '571550b959e5214de3d8426db75cf108eda63bb532795200c32f0838fbb91849',
  'models/ro-sq.tzf.gz': '3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91',
  'models/silero_vad.onnx.gz': '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  'models/ta-te-kn-ml.tzf.gz': '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853',
  'models/tg.tzf.gz': '33eaf337b15c98673606e8865be06aa5847c329aed16fd623ac80cdf46592785',
  'models/th-lo.tzf.gz': 'eb8454822468b5d6b84846cd51ad92b1714278d435cefb818f8b43de68916e5c',
  'models/tinylid.bin.gz': '3c5a84e8ef21c8245f07a9fe1f3ea2c0bf1366b2a2db7ecc26668d491ecf8e79',
  'models/tinypar.tpar.gz': 'e8b35212b43fd673de7fd86ced813fe44a2b126132a52b1c394d227e04917f4c',
  'models/tk.tzf.gz': '17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967',
  'models/tr-az.tzf.gz': '84120b4649fa4d0d44888ef149d03cac9e4cdfd895d3dd17739f07cc63c85f67',
  'models/tt-ba.tzf.gz': 'ef115fb5378a2dfed47504c39383fb64a57561fdc417044e1732a2959b7feb7c',
  'models/uz.tzf.gz': '525696fb30a35ca5adb5615faec55553f451b9c2aa5401b33fa15bec2ae833b6',
  'models/vi.tzf.gz': '3181dd5e2382c447fb09e204b90dd43f5cf93d44dab32ee20bb2b162cee139bb',
  'models/yue.tzf.gz': '8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e',
  'models/zh.tzf.gz': '5c381dab6ed388ac485c957835e3fe0d67edaebf00c98163b0666dabab478eea',
  'web/tinyasr-mt-relaxed.wasm': 'a129bb4e1eb5beabd3bdf544fc0491c7d3231d2f01aad5d1273eeb960dc4923f',
  'web/tinyasr-mt.wasm': '80207fee72bef4b7302531f47707c33529e33c2d49f2e6cb9b9f227e8c91676e',
  'web/tinyasr-relaxed.wasm': '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d',
  'web/tinyasr.wasm': 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7'
};
const NAMES = {
  english: 'en', urdu: 'ur', hindi: 'hi', punjabi: 'pa', arabic: 'ar', persian: 'fa', farsi: 'fa', turkish: 'tr', bengali: 'bn', bangla: 'bn',
  french: 'fr', german: 'de', spanish: 'es', italian: 'it', portuguese: 'pt', russian: 'ru', ukrainian: 'uk', chinese: 'zh-Hans', mandarin: 'zh-Hans',
  cantonese: 'yue', japanese: 'ja', korean: 'ko', vietnamese: 'vi', thai: 'th', indonesian: 'id', malay: 'ms', dutch: 'nl', polish: 'pl',
  swedish: 'sv', danish: 'da', norwegian: 'no-Bokmål', finnish: 'fi', greek: 'el', hebrew: 'he', tamil: 'ta', telugu: 'te', gujarati: 'gu', marathi: 'mr',
  kurdish: 'ku-Sorani', uzbek: 'uz-Latn', romanian: 'ro', hungarian: 'hu', czech: 'cs', zh: 'zh-Hans', no: 'no-Bokmål', nb: 'no-Bokmål', nn: 'no-Nynorsk',
  uz: 'uz-Latn', ku: 'ku-Sorani', iw: 'he', sinhala: 'si', nepali: null, pashto: null, hindko: null,
};
const HELP = `Speech to text on this computer (TinyASR by Telegram, 75 languages)

  node tinyasr.mjs FILE [FILE...] [--lang ur] [--format txt,srt] [--out FOLDER]
  node tinyasr.mjs --detect FILE        which language is spoken
  node tinyasr.mjs --live [--lang ur]   microphone, prints each sentence (Ctrl+C stops)
  node tinyasr.mjs --mics               list microphones
  node tinyasr.mjs --setup ur,en        download languages now, for offline use later
  node tinyasr.mjs --languages          every language code
  node tinyasr.mjs --doctor             check that everything works

  --lang CODE     language spoken (name or code). Left out: detected from the first minute
  --among a,b     detect only among these languages
  --format LIST   txt, srt, vtt, json, tsv (default: txt)
  --out FOLDER    save files there (default: txt is printed; other formats are saved beside the audio)
  --words "A,B"   names or terms to listen for
  --mic NAME      microphone to use with --live
  --convert FILE  make other formats from a .json transcript (no new transcription)
  --fast          a little quicker, a little less accurate
`;

class Problem extends Error {}
const say = text => process.stderr.write(text + '\n');
const codes = () => Object.values(PACKS).flatMap(s => s.split(' '));
const packOf = lang => Object.keys(PACKS).find(k => PACKS[k].split(' ').includes(lang));

function languageCode(text) {
  const t = text.trim().normalize('NFC');
  const exact = codes().find(c => c.toLowerCase() === t.toLowerCase());
  if (exact) return exact;
  const key = t.toLowerCase();
  if (NAMES[key]) return NAMES[key];
  const base = codes().find(c => c.toLowerCase() === key.split(/[-_]/)[0]);
  if (base && /[-_]/.test(key)) return base;
  throw new Problem(`TinyASR has no "${text}" language. Run with --languages to see the list.`);
}

async function asset(name) {
  const file = path.join(CACHE, COMMIT.slice(0, 8), ...name.split('/'));
  const good = b => crypto.createHash('sha256').update(b).digest('hex') === SHA256[name];
  if (fs.existsSync(file)) {
    const b = fs.readFileSync(file);
    if (good(b)) return b;
    say(`${path.basename(name)} is damaged, downloading it again`);
  }
  let last;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      say(`Downloading ${path.basename(name)} (first use only)...`);
      const r = await fetch(SOURCE + name, { signal: AbortSignal.timeout(300000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const b = Buffer.from(await r.arrayBuffer());
      if (!good(b)) throw new Error('the file did not pass its checksum');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const part = `${file}.${process.pid}.part`;
      fs.writeFileSync(part, b);
      fs.renameSync(part, file);
      return b;
    } catch (e) {
      last = e;
      if (viaCurl(name, file, good)) return fs.readFileSync(file);
      await new Promise(r => setTimeout(r, attempt * 1000));
    }
  }
  throw new Problem(`Could not download ${name}: ${last.cause?.code || last.message}. Check the internet connection, or that raw.githubusercontent.com is allowed.`);
}

// Node's fetch ignores proxy settings; curl (part of Windows 10+, macOS and most Linux) follows them
function viaCurl(name, file, good) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.curl`;
  const r = spawnSync('curl', ['-fsSL', '--max-time', '300', '-o', part, SOURCE + name], { windowsHide: true });
  const ok = r.status === 0 && fs.existsSync(part) && good(fs.readFileSync(part));
  if (ok) fs.renameSync(part, file); else fs.rmSync(part, { force: true });
  return ok;
}
const unpacked = async name => zlib.gunzipSync(await asset(name));

// ---- the engine ----
let x, MEM, helpers = [];
const CORES = Math.max(1, Math.min(4, Math.floor((os.availableParallelism?.() ?? os.cpus().length) / 2)));
async function engine() {
  if (x) return x;
  const threads = Math.max(1, Math.min(16, Number(process.env.TINYASR_THREADS) || CORES));
  const load = async kind => {
    const fast = await asset(`web/tinyasr${kind}-relaxed.wasm`);
    return new WebAssembly.Module(WebAssembly.validate(fast) ? fast : await asset(`web/tinyasr${kind}.wasm`));
  };
  if (threads > 1) {
    try { return (x = await manyCores(await load('-mt'), threads)); } catch (e) {
      stopHelpers();
      if (process.env.TINYASR_DEBUG) say(`Using one core: ${e.message}`);
    }
  }
  x = new WebAssembly.Instance(await load(''), { env: { now } }).exports;
  MEM = x.memory;
  return x;
}
const now = () => performance.now() / 1000;

// The engine's threaded build: helpers share its memory and take tasks from a counter. Same results as one core.
const HELPER = `
const { parentPort, workerData: w } = require('node:worker_threads');
const e = new WebAssembly.Instance(w.mod, { env: { memory: w.memory, now: () => performance.now() / 1000, parallel_for() { throw new Error('nested step'); } } }).exports;
e.__stack_pointer.value = w.top; e.__wasm_init_tls(w.tls);
const c = w.ctl; let seen = 0;
parentPort.postMessage('up');
for (;;) {
  for (let k = 0; Atomics.load(c, 0) === seen; k++) if (k > 2000) Atomics.wait(c, 0, seen);
  seen = Atomics.load(c, 0);
  const n = c[1], task = c[4], ctx = c[5];
  for (let i; (i = Atomics.add(c, 2, 1)) < n;) e.tinyasr_web_task(task, ctx, i);
  Atomics.add(c, 3, 1); Atomics.notify(c, 3);
}`;
async function manyCores(mod, threads) {
  MEM = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
  const ctl = new Int32Array(new SharedArrayBuffer(64)); // step, count, next task, helpers done, task, context
  const STACK = 1 << 20;
  let e;
  const parallel_for = (n, task, ctx) => {
    ctl[1] = n; ctl[4] = task; ctl[5] = ctx;
    Atomics.store(ctl, 2, 0); Atomics.store(ctl, 3, 0);
    Atomics.add(ctl, 0, 1); Atomics.notify(ctl, 0);
    for (let i; (i = Atomics.add(ctl, 2, 1)) < n;) e.tinyasr_web_task(task, ctx, i);
    for (let k = 0, done; (done = Atomics.load(ctl, 3)) < helpers.length; k++) if (k > 2000) Atomics.wait(ctl, 3, done, 1);
  };
  e = new WebAssembly.Instance(mod, { env: { memory: MEM, now, parallel_for } }).exports;
  await Promise.all(Array.from({ length: threads - 1 }, () => new Promise((ok, no) => {
    const w = new Worker(HELPER, { eval: true, workerData: { mod, memory: MEM, ctl, top: e.tinyasr_alloc(STACK) + STACK, tls: e.tinyasr_alloc(e.__tls_size.value) } });
    helpers.push(w);
    const late = setTimeout(() => no(new Error('helper did not start')), 10000);
    w.once('message', () => { clearTimeout(late); ok(); });
    w.once('error', err => { clearTimeout(late); no(err); });
  })));
  return e;
}
function stopHelpers() { for (const w of helpers.splice(0)) w.terminate(); }
const memory = () => new Uint8Array(MEM.buffer);
function read(p) {
  if (!p) return null;
  const m = memory();
  let e = p;
  while (m[e]) e++;
  return Buffer.from(m.buffer, p, e - p).toString('utf8');
}
function buffer(bytes, use) {
  const p = x.tinyasr_alloc(bytes.length);
  if (!p) throw new Problem('Not enough memory.');
  memory().set(bytes, p);
  try { return use(p, bytes.length); } finally { x.tinyasr_dealloc(p, bytes.length); }
}
const text = (s, use) => buffer(Buffer.from(String(s || '').replaceAll('\0', ' ') + '\0'), use);
const audio = (a, use) => buffer(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p => use(p, a.length));
const failing = use => buffer(new Uint8Array(512), p => {
  const r = use(p, 512);
  if (!r) throw new Problem(read(p) || 'TinyASR could not start.');
  return r;
});

const loaded = {};
async function model(lang) {
  const pack = packOf(lang);
  if (loaded[pack]) return loaded[pack];
  await engine();
  const vad = await unpacked('models/silero_vad.onnx.gz');
  const paragraphs = await unpacked('models/tinypar.tpar.gz');
  const net = await unpacked(`models/${pack}.tzf.gz`);
  const m = buffer(net, (a, an) => buffer(vad, (v, vn) => failing((e, n) => x.tinyasr_load(a, an, v, vn, e, n))));
  buffer(paragraphs, (p, n) => failing((e, en) => x.tinyasr_set_para(m, p, n, e, en)));
  if (helpers.length) x.tinyasr_set_parallel_for(m, x.tinyasr_web_parallel_for(), 0, helpers.length + 1);
  return (loaded[pack] = m);
}

let lid;
async function detect(pcm, among) {
  await engine();
  if (!lid) {
    lid = buffer(await unpacked('models/tinylid.bin.gz'), (p, n) => x.tinylid_load(p, n));
    if (!lid) throw new Problem('The language detector could not be loaded.');
    buffer(await unpacked('models/silero_vad.onnx.gz'), (p, n) => x.tinylid_set_vad(lid, p, n));
    if (helpers.length) x.tinylid_set_parallel_for(lid, x.tinyasr_web_parallel_for(), 0, helpers.length + 1);
  }
  const list = among || codes().filter(c => !/^(ar-|ja-|hi-|mr-|zh-Hant|sr_|uz-L.*-|uz-Cyrl)/.test(c));
  return buffer(new Uint8Array(36), out => text(list.join(','), c => audio(pcm, (a, n) => {
    const rc = x.tinylid_detect(lid, a, n, c, out, 32, out + 32);
    if (rc !== 1) return { lang: null, sure: 0 };
    return { lang: read(out), sure: new DataView(MEM.buffer).getFloat32(out + 32, true) };
  })));
}

// ---- audio, always through FFmpeg ----
function ffmpegHint() {
  return process.platform === 'win32' ? 'winget install Gyan.FFmpeg' : process.platform === 'darwin' ? 'brew install ffmpeg' : 'sudo apt install ffmpeg';
}
// only local files: a playlist inside the file cannot make FFmpeg open web addresses
const fromFile = f => ['-protocol_whitelist', 'file,pipe,crypto,data', '-i', `file:${f}`];
async function* samples(input, seconds) {
  const args = ['-nostdin', '-v', 'error', ...input, '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'];
  const p = spawn('ffmpeg', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  p.stderr.on('data', d => { err = (err + d).slice(-4000); });
  const ended = new Promise(r => { p.on('error', e => r(e)); p.on('close', c => r(c)); });
  const size = Math.round(RATE * seconds) * 4;
  let rest = Buffer.alloc(0), any = false;
  try {
    for await (const d of p.stdout) {
      rest = rest.length ? Buffer.concat([rest, d]) : d;
      while (rest.length >= size) {
        any = true;
        yield floats(rest.subarray(0, size));
        rest = rest.subarray(size);
      }
    }
    const code = await ended;
    if (code?.code === 'ENOENT') throw new Problem(`FFmpeg is missing. Install it with: ${ffmpegHint()}`);
    const n = rest.length - rest.length % 4;
    if (n) { any = true; yield floats(rest.subarray(0, n)); }
    if (!any) throw new Problem(/matches no streams/.test(err) ? 'This file has no sound in it.' : `FFmpeg could not read the audio: ${err.trim().split('\n').pop() || 'no sound found'}`);
    if (code) say(`Warning: the audio ends early or is damaged (${err.trim().split('\n').pop()})`);
  } finally {
    p.kill();
  }
}
function floats(b) {
  const a = new Float32Array(b.length / 4);
  Buffer.from(a.buffer).set(b);
  return a;
}
function join(list) {
  const all = new Float32Array(list.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of list) { all.set(a, at); at += a.length; }
  return all;
}

// ---- transcripts ----
const isBreak = w => /^\n+$/.test(w.text);
function plain(words) {
  let out = '';
  for (const w of words) out += isBreak(w) ? w.text : (out && !out.endsWith('\n') && !w.join ? ' ' : '') + w.text;
  return out.trim();
}
function captions(words) {
  const list = [];
  let cur = [];
  const flush = () => { if (cur.length) list.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: plain(cur) }); cur = []; };
  for (const w of words) {
    if (isBreak(w)) { flush(); continue; }
    if (cur.length) {
      const last = cur[cur.length - 1], t = plain(cur), wide = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(t);
      if (w.start - last.end > 1 || w.end - cur[0].start > 6 || t.length + w.text.length >= (wide ? 32 : 80)
        || (/[.?!۔؟。？！।]["'”»)]*$/.test(last.text) && t.length > (wide ? 8 : 20))) flush();
    }
    cur.push(w);
  }
  flush();
  list.forEach((c, i) => { // readable for at least a second, never on top of the next one
    c.end = Math.max(c.end, c.start + 1);
    if (list[i + 1]) c.end = Math.min(c.end, Math.max(list[i + 1].start, c.start + 0.1));
  });
  return list;
}
function clock(s, dot) {
  const ms = Math.max(0, Math.round(s * 1000)), two = n => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${dot}${String(ms % 1000).padStart(3, '0')}`;
}
const FORMATS = {
  txt: r => plain(r.words) + '\n',
  srt: r => captions(r.words).map((c, i) => `${i + 1}\n${clock(c.start, ',')} --> ${clock(c.end, ',')}\n${c.text}\n`).join('\n'),
  vtt: r => 'WEBVTT\n\n' + captions(r.words).map(c => `${clock(c.start, '.')} --> ${clock(c.end, '.')}\n${c.text}\n`).join('\n'),
  tsv: r => 'start\tend\ttext\n' + captions(r.words).map(c => `${c.start.toFixed(2)}\t${c.end.toFixed(2)}\t${c.text}\n`).join(''),
  json: r => JSON.stringify({ file: r.file, language: r.lang, language_confidence: r.sure, duration: r.duration, text: plain(r.words),
    captions: captions(r.words), words: r.words }, null, 1) + '\n',
};

function save(r, o, source) {
  const folder = o.out || path.dirname(source), base = path.join(folder, o.name || path.parse(source).name), made = [];
  if (o.formats.length) fs.mkdirSync(folder, { recursive: true });
  for (const f of o.formats) {
    let to = `${base}.${f}`;
    for (let n = 2; fs.existsSync(to); n++) to = `${base} (${n}).${f}`; // never replace an existing file
    fs.writeFileSync(to, FORMATS[f](r), { encoding: 'utf8', flag: 'wx' });
    made.push(to);
  }
  return made;
}

async function chooseLanguage(first, opt) {
  if (opt.lang) return { lang: opt.lang, sure: null };
  const d = await detect(first, opt.among);
  if (!d.lang) return { lang: null, sure: 0 };
  say(`Language: ${d.lang} (${Math.round(d.sure * 100)}% sure)`);
  if (['ur', 'hi'].includes(d.lang) && !opt.among) say('Urdu and Hindi sound alike. If this is wrong, run again with --lang ur or --lang hi.');
  else if (d.sure < 0.6) say('Not sure about the language. If the text looks wrong, run again with --lang CODE.');
  return d;
}

async function transcribe(file, opt) {
  if (!fs.existsSync(file)) throw new Problem(`File not found: ${file}`);
  if (!fs.statSync(file).isFile()) throw new Problem(`Not a file: ${file}`);
  const source = samples(fromFile(file), 5), first = [], words = [];
  let total = 0, skipped = 0, job = 0, picked;
  const drain = () => { for (let r; (r = x.tinyasr_file_next(job));) words.push(...JSON.parse(read(r))); };
  const push = a => { audio(a, (p, n) => x.tinyasr_file_push(job, p, n)); drain(); };
  const begin = async () => {
    picked = await chooseLanguage(join(first), opt);
    if (!picked.lang) return;
    const m = await model(picked.lang);
    job = text(picked.lang, l => failing((e, n) => x.tinyasr_file_new(m, l, opt.fast ? 1 : 0, e, n)));
    if (opt.words) text(opt.words, w => text('', z => x.tinyasr_file_set_context(job, w, z, z, 0)));
    first.forEach(push);
  };
  const t = performance.now();
  try {
    for await (const a of source) {
      total += a.length;
      if (job) push(a);
      else {
        first.push(a);
        if (first.length >= 12) {
          await begin();
          if (!job) skipped += first.splice(0).reduce((n, a) => n + a.length, 0); // a silent minute: look again in the next one
        }
      }
    }
    if (!job && first.length) await begin();
    if (job) { x.tinyasr_file_finish(job); drain(); }
  } finally {
    if (job) x.tinyasr_file_free(job);
  }
  for (const w of words) { w.start += skipped / RATE; w.end += skipped / RATE; }
  const duration = total / RATE;
  if (!words.length) say('No speech found.');
  else say(`${duration.toFixed(1)} s of audio in ${((performance.now() - t) / 1000).toFixed(1)} s`);
  return { file, lang: picked?.lang ?? null, sure: picked?.sure ?? null, duration, words };
}

// ---- microphone ----
function microphones() {
  if (process.platform === 'linux') return ['default'];
  const kind = process.platform === 'win32' ? 'dshow' : 'avfoundation';
  const r = spawnSync('ffmpeg', ['-hide_banner', '-list_devices', 'true', '-f', kind, '-i', kind === 'dshow' ? 'dummy' : ''], { encoding: 'utf8', windowsHide: true });
  if (r.error) throw new Problem(`FFmpeg is missing. Install it with: ${ffmpegHint()}`);
  if (kind === 'dshow') return [...r.stderr.matchAll(/"([^"]+)" \(audio\)/g)].map(m => m[1]);
  return [...(r.stderr.split('audio devices:')[1] || '').matchAll(/\[(\d+)\] (.+)/g)].map(m => m[2]);
}
function microphone(name) {
  const all = microphones();
  if (!all.length) throw new Problem('No microphone found.');
  const mic = name ? all.find(m => m.toLowerCase().includes(name.toLowerCase())) : all[0];
  if (!mic) throw new Problem(`No microphone called "${name}". Found: ${all.join(', ')}`);
  say(`Microphone: ${mic}`);
  if (process.platform === 'win32') return ['-f', 'dshow', '-audio_buffer_size', '100', '-i', `audio=${mic}`];
  return process.platform === 'darwin' ? ['-f', 'avfoundation', '-i', `:${all.indexOf(mic)}`] : ['-f', 'pulse', '-i', mic];
}
async function live(input, opt) {
  let session = 0, stopping = false, line = [];
  const early = [];
  const show = done => { if (line.length && (done || /[.?!۔؟。？！।]["'”»)]*$/.test(line[line.length - 1].text))) { console.log(plain(line)); line = []; } };
  const events = p => {
    for (const e of JSON.parse(read(p) || '[]')) {
      if (e.type === 'commit') for (const w of e.words) { if (!isBreak(w)) line.push(w); show(false); }
    }
  };
  const push = a => audio(a, (p, n) => events(x.tinyasr_session_push(session, p, n)));
  const begin = async lang => {
    const m = await model(lang);
    session = text(lang, l => failing((e, n) => x.tinyasr_session_new(m, l, x.tinyasr_clock(), 0, 0, e, n)));
    early.splice(0).forEach(push);
  };
  if (opt.lang) await begin(opt.lang);
  const source = samples(input, 0.2);
  process.once('SIGINT', () => { stopping = true; say('\nStopping...'); });
  say('Listening. Press Ctrl+C to stop.');
  for await (const a of source) {
    if (session) push(a);
    else {
      early.push(a);
      if (early.length % 20 === 0) {
        const d = await chooseLanguage(join(early.slice(-150)), opt);
        if (d.lang) await begin(d.lang);
      }
    }
    if (stopping) break;
  }
  if (!session && early.length) { const d = await chooseLanguage(join(early.slice(-150)), opt); if (d.lang) await begin(d.lang); }
  if (session) { events(x.tinyasr_session_finish(session)); show(true); x.tinyasr_session_free(session); }
}

async function doctor() {
  let ok = true;
  const line = (good, what) => { ok &&= good; console.log(`${good ? 'OK  ' : 'FAIL'} ${what}`); };
  line(+process.versions.node.split('.')[0] >= 18, `Node ${process.versions.node} (18 or newer is needed)`);
  const f = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', windowsHide: true });
  line(!f.error, f.error ? `FFmpeg is missing. Install it with: ${ffmpegHint()}` : f.stdout.split('\n')[0].split(' Copyright')[0]);
  try {
    await engine();
    line(true, `TinyASR engine, version ${x.tinyasr_version()}`);
    const d = await detect(new Float32Array(RATE * 2));
    line(d.lang === null, 'Language detector and voice detector');
  } catch (e) { line(false, e.message); }
  const dir = path.join(CACHE, COMMIT.slice(0, 8), 'models');
  const have = fs.existsSync(dir) ? Object.keys(PACKS).filter(k => fs.existsSync(path.join(dir, `${k}.tzf.gz`))) : [];
  console.log(`Cores used: ${helpers.length + 1}\nLanguages ready for offline use: ${have.map(k => PACKS[k]).join(' ') || 'none yet'}\nFolder: ${CACHE}`);
  return ok ? 0 : 1;
}

function options(argv) {
  const o = { files: [], format: null };
  const value = { '--lang': 'lang', '--among': 'among', '--format': 'format', '--out': 'out', '--words': 'words', '--mic': 'mic', '--setup': 'setup', '--convert': 'convert', '--name': 'name' };
  const flag = { '--detect': 'detect', '--live': 'live', '--mics': 'mics', '--languages': 'languages', '--doctor': 'doctor', '--fast': 'fast', '--help': 'help', '-h': 'help' };
  for (let i = 0; i < argv.length; i++) {
    const [key, inline] = argv[i].startsWith('--') ? argv[i].split(/=(.*)/s) : [argv[i]];
    if (value[key]) {
      const v = inline ?? argv[++i];
      if (v === undefined || (inline === undefined && v.startsWith('--'))) throw new Problem(`${key} needs a value.`);
      o[value[key]] = v;
    } else if (flag[key]) o[flag[key]] = true;
    else if (key.startsWith('--')) throw new Problem(`Unknown option ${key}. Use --help.`);
    else o.files.push(argv[i]);
  }
  if (o.lang === 'auto') delete o.lang;
  if (o.lang) o.lang = languageCode(o.lang);
  if (o.among) o.among = o.among.split(',').map(languageCode);
  const formats = (o.format || 'txt').toLowerCase().split(',').map(s => s.trim());
  for (const f of formats) if (!FORMATS[f]) throw new Problem(`Unknown format "${f}". Use: ${Object.keys(FORMATS).join(', ')}`);
  o.formats = formats;
  return o;
}

async function main() {
  const o = options(process.argv.slice(2));
  if (o.help) return console.log(HELP);
  if (o.languages) { for (const c of codes().sort()) console.log(c); return; }
  if (o.doctor) return doctor();
  if (o.mics) return console.log(microphones().join('\n') || 'No microphone found.');
  if (o.setup) {
    await engine();
    for (const f of ['silero_vad.onnx', 'tinypar.tpar', 'tinylid.bin']) await asset(`models/${f}.gz`);
    for (const l of o.setup.split(',').map(languageCode)) { await asset(`models/${packOf(l)}.tzf.gz`); console.log(`Ready: ${l}`); }
    return;
  }
  if (o.convert) {
    let r;
    try { r = JSON.parse(fs.readFileSync(o.convert, 'utf8')); } catch { throw new Problem(`Could not read the transcript ${o.convert}`); }
    if (!Array.isArray(r.words)) throw new Problem(`${o.convert} is not a transcript made by this tool.`);
    for (const p of save({ file: r.file, lang: r.language, sure: r.language_confidence, duration: r.duration, words: r.words }, o, o.convert)) console.log(p);
    return;
  }
  if (o.live) return live(o.files[0] ? ['-re', '-i', o.files[0]] : microphone(o.mic), o);
  if (!o.files.length) { console.log(HELP); return 1; }
  let failed = 0;
  for (const file of o.files) {
    try {
      if (o.files.length > 1) say(`\n${file}`);
      if (o.detect) {
        const part = [];
        if (!fs.existsSync(file)) throw new Problem(`File not found: ${file}`);
        for await (const a of samples(['-t', '60', ...fromFile(file)], 5)) part.push(a);
        const d = await detect(join(part), o.among);
        console.log(d.lang ? `${file}\t${d.lang}\t${Math.round(d.sure * 100)}%` : `${file}\tno speech found`);
        continue;
      }
      const r = await transcribe(file, o);
      if (o.formats.includes('txt') && !o.out) process.stdout.write(FORMATS.txt(r));
      const rest = o.out ? o.formats : o.formats.filter(f => f !== 'txt');
      for (const p of save(r, { ...o, formats: rest }, file)) say(`Saved ${p}`);
    } catch (e) {
      if (!(e instanceof Problem) && !['EACCES', 'EPERM', 'ENOSPC', 'EROFS', 'ENOTDIR', 'EEXIST'].includes(e.code)) throw e;
      failed++;
      say(`Error: ${e.message}`);
    }
  }
  return failed ? 1 : 0;
}

main().finally(stopHelpers).then(code => { process.exitCode = code || 0; }, e => {
  say(e instanceof Problem ? `Error: ${e.message}` : `Unexpected error: ${e.stack || e}`);
  process.exitCode = 1;
});
