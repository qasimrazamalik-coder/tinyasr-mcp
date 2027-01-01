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
import { fileURLToPath } from 'node:url';
import { SCRIPTS, fixer } from './text.mjs';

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
  uz: 'uz-Latn', ku: 'ku-Sorani', iw: 'he', sinhala: 'si', pashto: 'ps', pushto: 'ps', pashtu: 'ps', ps: 'ps',
};
const HELP = `Speech to text, translation and voices on this computer

  node tinyasr.mjs FILE [FILE...] --from ur                write down what is said
  node tinyasr.mjs FILE --from ur --to en                  and translate it
  node tinyasr.mjs FILE --from ur --to en --format srt --bilingual    subtitles in both languages
  node tinyasr.mjs FILE --from en --to ur --format txt,wav            and speak the translation
  node tinyasr.mjs FILE --speakers --names "Ali,Sara"      who said what
  node tinyasr.mjs --talk ur,en [--voice]                  conversation: each sentence is translated for the other person
  node tinyasr.mjs --live [--from ur]                      microphone to text (Ctrl+C stops)
  node tinyasr.mjs --translate "text" --to ur              translate text
  node tinyasr.mjs --say "text" --from ur [--out FOLDER]   speak text, or save it as a WAV file
  node tinyasr.mjs --detect FILE                           which language is spoken

Recording
  --from CODE     language spoken, name or code (same as --lang). Left out: detected from the first minute
  --among a,b     detect only among these languages
  --script NAME   other letters: roman (Urdu, Hindi, Punjabi) or shahmukhi (Punjabi)
  --speakers [N]  label the speakers; give the number of people if you know it
  --names "A,B"   names for the speakers, in the order they first speak
  --words "A,B"   names or terms to listen for, this time only
  --fast          a little quicker, a little less accurate
Result
  --to CODE       translate into this language, offline
  --bilingual     show the original and the translation together
  --format LIST   txt, srt, vtt, json, tsv, wav (default: txt)
  --out FOLDER    save files there (default: txt is printed; other formats are saved beside the recording)
  --convert FILE  make other formats from a .json transcript, without listening again
Remembered settings
  --usual ur,en           the languages you normally use, so detection chooses among them ("none" clears)
  --add-words "A,B"       names and terms to always listen for
  --add-fix "wrong=right" always correct this spelling in the text
  --forget "A"            remove a word or a fix
  --settings              show them
Setup
  --setup ur,en           download languages now, for offline use later
  --setup-extras LIST     add: translate, pashto, voices, speakers, or all (needs Python 3.10 to 3.13)
  --languages  --mics  --mic NAME  --doctor
`;

class Problem extends Error {}
let fix = x => x;
const say = text => process.stderr.write(text + '\n');
const codes = () => Object.values(PACKS).flatMap(s => s.split(' '));
const packOf = lang => Object.keys(PACKS).find(k => PACKS[k].split(' ').includes(lang));

function languageCode(text) {
  const t = String(text).trim().normalize('NFC');
  const exact = codes().find(c => c.toLowerCase() === t.toLowerCase());
  if (exact) return exact;
  const key = t.toLowerCase();
  if (NAMES[key]) return NAMES[key];
  const base = codes().find(c => c.toLowerCase() === key.split(/[-_]/)[0]);
  if (base && /[-_]/.test(key)) return base;
  throw new Problem(`TinyASR has no "${text}" language. Run with --languages to see the list.`);
}

// ---- remembered settings ----
const SETTINGS = path.join(CACHE, 'settings.json');
function settings() {
  let t;
  try { t = fs.readFileSync(SETTINGS, 'utf8'); } catch { return { usual: [], words: [], fixes: {} }; }
  try { return { usual: [], words: [], fixes: {}, ...JSON.parse(t) }; } catch { throw new Problem(`The settings file is damaged. Fix or delete it: ${SETTINGS}`); }
}
function remember(o) {
  const s = settings(), list = t => t.split(',').map(x => x.trim()).filter(Boolean);
  if (o.usual) s.usual = o.usual.trim().toLowerCase() === 'none' ? [] : [...new Set(list(o.usual).map(languageCode))];
  if (o.addWords) s.words = [...new Set([...s.words, ...list(o.addWords)])];
  for (const f of o.addFix || []) {
    const i = f.indexOf('=');
    if (i < 1 || !f.slice(0, i).trim() || !f.slice(i + 1).trim()) throw new Problem('Write a fix as "wrong=right".');
    s.fixes[f.slice(0, i).trim()] = f.slice(i + 1).trim();
  }
  if (o.forget) {
    const x = o.forget.trim();
    if (!s.words.includes(x) && !(x in s.fixes)) throw new Problem(`"${x}" is not in your list.`);
    s.words = s.words.filter(w => w !== x);
    delete s.fixes[x];
  }
  if (o.usual || o.addWords || o.addFix || o.forget) {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(`${SETTINGS}.${process.pid}`, JSON.stringify(s, null, 1) + '\n');
    fs.renameSync(`${SETTINGS}.${process.pid}`, SETTINGS);
  }
  console.log(`Usual languages: ${s.usual.join(', ') || 'not set'}\nWords: ${s.words.join(', ') || 'none'}\nFixes: ${Object.entries(s.fixes).map(([a, b]) => `${a} = ${b}`).join(', ') || 'none'}`);
}

// ---- optional extras: a Python helper for translation, Pashto, voices and speakers ----
const EXTRAS = path.join(CACHE, 'extras'), VENV = path.join(EXTRAS, 'python');
const PYTHON = path.join(VENV, ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
const PACKAGES = ['ctranslate2==4.9.5', 'faster-whisper==1.2.1', 'sentencepiece==0.2.1', 'sherpa-onnx==1.13.8', 'onnxruntime', 'numpy'];
const PARTS = { translate: ['translate'], pashto: ['pashto-speech'], voices: ['voice-en', 'voice-ur', 'voice-hi', 'voice-pa', 'voice-ps'], speakers: ['speakers'] };
const pyEnv = { ...process.env, TINYASR_HOME: CACHE, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1', HF_HUB_OFFLINE: '1' };
let extrasProcess;
function extras(message) {
  if (!extrasProcess) {
    if (!fs.existsSync(path.join(EXTRAS, '.installed'))) throw new Problem('This needs the extras. Install them once with: --setup-extras all (or only: translate, pashto, voices, speakers)');
    const p = spawn(PYTHON, ['-u', path.join(path.dirname(fileURLToPath(import.meta.url)), 'extras.py')], { windowsHide: true, env: pyEnv, stdio: ['pipe', 'pipe', 'pipe'] });
    const waiting = [];
    let rest = '', err = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', d => {
      rest += d;
      for (let i; (i = rest.indexOf('\n')) >= 0; rest = rest.slice(i + 1)) {
        const m = JSON.parse(rest.slice(0, i));
        if (m.note) { say(m.note); continue; }
        const w = waiting.shift();
        if ('error' in m) w.no(new Problem(m.error)); else w.ok(m.ok);
      }
    });
    p.stderr.on('data', d => { err = (err + d).slice(-3000); if (process.env.TINYASR_DEBUG) process.stderr.write(d); });
    const dead = e => { extrasProcess = null; for (const w of waiting.splice(0)) w.no(new Problem(`The extras helper stopped: ${e || err.trim().split('\n').pop() || 'no message'}`)); };
    p.on('error', e => dead(e.message));
    p.on('close', () => dead());
    p.stdin.on('error', () => {});
    extrasProcess = { p, waiting };
  }
  const { p, waiting } = extrasProcess;
  return new Promise((ok, no) => { waiting.push({ ok, no }); p.stdin.write(JSON.stringify(message) + '\n'); });
}
function stopExtras() { extrasProcess?.p.stdin.end(); extrasProcess?.p.kill(); }
function command(cmd, args, what) {
  const r = spawnSync(cmd, args, { stdio: ['ignore', 2, 2], windowsHide: true, env: pyEnv });
  if (r.error || r.status) throw new Problem(`${what} did not work${r.error ? `: ${r.error.message}` : ''}.`);
}
function findPython() {
  for (const [cmd, ...a] of [['python3'], ['python'], ['py', '-3.13'], ['py', '-3.12'], ['py', '-3.11'], ['py', '-3.10'], ...[13, 12, 11, 10].map(n => [`python3.${n}`])]) {
    const r = spawnSync(cmd, [...a, '-c', 'import sys, venv, ensurepip; print(sys.version_info[0] * 100 + sys.version_info[1])'], { encoding: 'utf8', windowsHide: true });
    if (!r.status && r.stdout >= 310 && r.stdout <= 313) return [cmd, ...a];
  }
  return null;
}
async function setupExtras(list) {
  const want = list.split(',').map(s => s.trim().toLowerCase()).filter(Boolean), parts = want.includes('all') ? Object.keys(PARTS) : want;
  for (const p of parts) if (!PARTS[p]) throw new Problem(`Unknown extra "${p}". Use: ${Object.keys(PARTS).join(', ')}, all`);
  const mark = path.join(EXTRAS, '.installed'), id = PACKAGES.join(' ');
  if (!fs.existsSync(mark) || fs.readFileSync(mark, 'utf8') !== id) {
    fs.rmSync(mark, { force: true });
    fs.mkdirSync(EXTRAS, { recursive: true });
    say('Installing the Python helper (a few minutes)...');
    const nvidia = process.platform !== 'darwin' && spawnSync('nvidia-smi', ['-L'], { windowsHide: true }).status === 0 ? ['nvidia-cublas-cu12', 'nvidia-cudnn-cu12>=9,<10'] : [];
    const py = findPython();
    if (py) {
      command(py[0], [...py.slice(1), '-m', 'venv', '--clear', VENV], 'Making the Python folder');
      command(PYTHON, ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '--only-binary', ':all:', ...PACKAGES, ...nvidia], 'Installing the Python packages');
    } else if (!spawnSync('uv', ['--version'], { windowsHide: true }).error) {
      command('uv', ['venv', '-q', '--clear', '--python', '3.12', VENV], 'Making the Python folder');
      command('uv', ['pip', 'install', '-q', '--python', PYTHON, '--only-binary', ':all:', ...PACKAGES, ...nvidia], 'Installing the Python packages');
    } else throw new Problem('The extras need Python 3.10 to 3.13. Get it from https://www.python.org/downloads/');
    fs.writeFileSync(mark, id);
  }
  for (const p of parts) { await extras({ op: 'get', models: PARTS[p] }); console.log(`Ready: ${p}`); }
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
const temporary = [];
function tempFolder() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tinyasr-'));
  temporary.push(d);
  return d;
}
const cleanUp = () => { for (const d of temporary.splice(0)) fs.rmSync(d, { recursive: true, force: true }); };
/** the sound as a 16 kHz WAV file, for the Python helper */
function wavFile(input) {
  const to = path.join(tempFolder(), 'sound.wav');
  const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', ...input, '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-c:a', 'pcm_s16le', to], { encoding: 'utf8', windowsHide: true });
  if (r.error) throw new Problem(`FFmpeg is missing. Install it with: ${ffmpegHint()}`);
  if (r.status && !fs.existsSync(to)) throw new Problem(/matches no streams/.test(r.stderr) ? 'This file has no sound in it.' : `FFmpeg could not read the audio: ${r.stderr.trim().split('\n').pop()}`);
  return to;
}
function wavBytes(a) {
  const b = Buffer.alloc(44 + a.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
  for (let i = 0; i < a.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))), 44 + i * 2);
  return b;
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
const ENDS = /[.?!۔؟。？！।]["'”»)]*$/;
function bare(words) {
  let out = '';
  for (const w of words) out += isBreak(w) ? w.text : (out && !out.endsWith('\n') && !w.join ? ' ' : '') + w.text;
  return fix(out.trim());
}
/** pieces of speech that belong together: about a sentence, by one speaker */
function units(words) {
  const list = [];
  let cur = [], para = 0;
  const flush = () => { if (cur.length) list.push({ words: cur, para, speaker: cur[0].speaker }); cur = []; };
  for (const w of words) {
    if (isBreak(w)) { flush(); para++; continue; }
    if (cur.length) {
      const last = cur[cur.length - 1];
      if (w.speaker !== last.speaker) { flush(); para++; } else if (ENDS.test(last.text) || w.start - last.end > 1.5 || w.end - cur[0].start > 20) flush();
    }
    cur.push(w);
  }
  flush();
  return list;
}
const label = (r, u) => (u.speaker === undefined ? '' : `${r.names?.[u.speaker] || `Speaker ${u.speaker + 1}`}: `);
function plain(r) {
  if (!r.to && !r.turns) return bare(r.words);
  const paras = [];
  for (const u of units(r.words)) {
    let p = paras[paras.length - 1];
    if (!p || p.para !== u.para) paras.push(p = { para: u.para, name: label(r, u), from: [], to: [] });
    p.from.push(bare(u.words));
    p.to.push(r.translated?.get(u.words[0]) || '');
  }
  const text = (p, k) => p.name + p[k].join(' ').trim();
  return paras.map(p => (!r.to ? text(p, 'from') : r.bilingual ? `${text(p, 'from')}\n${text(p, 'to')}` : text(p, 'to'))).join('\n\n').trim();
}
function cut(words) {
  const list = [];
  let cur = [];
  const flush = () => { if (cur.length) list.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: bare(cur), speaker: cur[0].speaker }); cur = []; };
  for (const w of words) {
    if (isBreak(w)) { flush(); continue; }
    if (cur.length) {
      const last = cur[cur.length - 1], t = bare(cur), wide = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(t);
      if (w.start - last.end > 1 || w.end - cur[0].start > 6 || w.speaker !== last.speaker || t.length + w.text.length >= (wide ? 32 : 80)
        || (ENDS.test(last.text) && t.length > (wide ? 8 : 20))) flush();
    }
    cur.push(w);
  }
  flush();
  return list;
}
/** split a translation over captions in proportion to how long each one is, between words */
function share(text, sizes) {
  const words = text.split(/\s+/).filter(Boolean), total = sizes.reduce((a, b) => a + b, 0), out = sizes.map(() => []);
  const whole = words.join(' ').length;
  let at = 0, k = 0, limit = sizes[0] / total * whole;
  for (const w of words) {
    while (k < sizes.length - 1 && at + w.length / 2 > limit) limit += sizes[++k] / total * whole;
    out[k].push(w);
    at += w.length + 1;
  }
  return out.map(x => x.join(' '));
}
function captions(r) {
  let list;
  if (r.to) {
    list = units(r.words).flatMap(u => {
      const parts = cut(u.words), to = share(r.translated?.get(u.words[0]) || '', parts.map(p => p.text.length || 1));
      return parts.map((p, i) => ({ ...p, translation: to[i] }));
    });
    // a caption left without words joins the one before it
    for (let i = list.length - 1; i > 0; i--) if (!list[i].translation && list[i].speaker === list[i - 1].speaker && list[i].end - list[i - 1].start < 10) { list[i - 1].end = list[i].end; list[i - 1].text += ` ${list[i].text}`; list.splice(i, 1); }
  } else list = cut(r.words);
  list.forEach((c, i) => { // readable for at least a second, never on top of the next one
    c.end = Math.max(c.end, c.start + 1);
    if (list[i + 1]) c.end = Math.min(c.end, Math.max(list[i + 1].start, c.start + 0.1));
    const name = c.speaker === undefined || list[i - 1]?.speaker === c.speaker ? '' : label(r, c);
    c.shown = !r.to ? name + c.text : r.bilingual ? `${name}${c.text}\n${c.translation}`.trim() : name + (c.translation || c.text);
  });
  return list;
}
function clock(s, dot) {
  const ms = Math.max(0, Math.round(s * 1000)), two = n => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${dot}${String(ms % 1000).padStart(3, '0')}`;
}
const FORMATS = {
  txt: r => plain(r) + '\n',
  srt: r => captions(r).map((c, i) => `${i + 1}\n${clock(c.start, ',')} --> ${clock(c.end, ',')}\n${c.shown}\n`).join('\n'),
  vtt: r => 'WEBVTT\n\n' + captions(r).map(c => `${clock(c.start, '.')} --> ${clock(c.end, '.')}\n${c.shown}\n`).join('\n'),
  tsv: r => `start\tend\ttext${r.to ? '\ttranslation' : ''}\n` + captions(r).map(c => `${c.start.toFixed(2)}\t${c.end.toFixed(2)}\t${label(r, c)}${c.text}${r.to ? `\t${c.translation}` : ''}\n`).join(''),
  json: r => JSON.stringify({ file: r.file, language: r.lang, language_confidence: r.sure, duration: r.duration, text: plain({ ...r, to: null }), ...(r.to && { translated_to: r.to, translation: plain({ ...r, bilingual: false }) }),
    ...(r.turns && { speakers: r.names }), captions: captions(r).map(({ shown, speaker, ...c }) => ({ ...c, ...(speaker !== undefined && { speaker: label(r, { speaker }).slice(0, -2) }) })), words: r.words }, null, 1) + '\n',
};

async function save(r, o, source) {
  const folder = o.out || path.dirname(source), base = path.join(folder, (o.name || path.parse(source).name) + (r.to && !o.name ? `.${r.to}` : '')), made = [];
  if (o.formats.length) fs.mkdirSync(folder, { recursive: true });
  for (const f of o.formats) {
    let to = `${base}.${f}`;
    for (let n = 2; fs.existsSync(to); n++) to = `${base} (${n}).${f}`; // never replace an existing file
    if (f === 'wav') {
      const text = units(r.words).map(u => (r.to ? r.translated.get(u.words[0]) : bare(u.words))).join(' ');
      await extras({ op: 'speak', text, lang: r.to || r.lang, out: path.resolve(to) });
    } else fs.writeFileSync(to, FORMATS[f](r), { encoding: 'utf8', flag: 'wx' });
    made.push(to);
  }
  return made;
}

/** everything that happens to a transcript after listening */
async function finish(r, o) {
  if (o.script) r.words = r.words.map(w => (isBreak(w) ? w : { ...w, text: SCRIPTS[o.script].write(w.text) }));
  if (o.names) r.names = o.names;
  if (o.to && r.words.length) {
    const list = units(r.words), from = (r.lang || '').split('-')[0];
    r.to = o.to;
    r.bilingual = o.bilingual;
    r.translated = new Map();
    const got = from === o.to.split('-')[0] ? list.map(u => bare(u.words)) : await extras({ op: 'translate', lines: list.map(u => bare(u.words)), to: o.to });
    list.forEach((u, i) => r.translated.set(u.words[0], fix(got[i])));
  }
  return r;
}
function nameSpeakers(words, turns) {
  const order = [], real = words.filter(w => !isBreak(w));
  for (const w of real) {
    let best = null, most = -Infinity;
    for (const t of turns) { const over = Math.min(w.end, t.end) - Math.max(w.start, t.start); if (over > most) { most = over; best = t.speaker; } }
    w.speaker = best;
  }
  for (let i = 1; i < real.length - 1; i++) if (real[i].speaker !== real[i - 1].speaker && real[i - 1].speaker === real[i + 1].speaker) real[i].speaker = real[i - 1].speaker; // one stray word
  for (const w of real) { if (!order.includes(w.speaker)) order.push(w.speaker); w.speaker = order.indexOf(w.speaker); }
}

async function chooseLanguage(first, opt) {
  if (opt.lang) return { lang: opt.lang, sure: null };
  const usual = opt.among || (opt.usual?.length ? opt.usual : null);
  const d = await pick(first, usual);
  if (!d.lang) return { lang: null, sure: 0 };
  say(`Language: ${d.lang}${d.sure ? ` (${Math.round(d.sure * 100)}% sure)` : ''}`);
  if (['ur', 'hi'].includes(d.lang) && !usual) say('Urdu and Hindi sound alike. If this is wrong, run again with --from ur or --from hi. To settle it for good: --usual ur,en');
  else if (d.sure && d.sure < 0.6) say('Not sure about the language. If the text looks wrong, run again with --from CODE.');
  return d;
}
/** the detector does not know Pashto: when Pashto is one of the choices, speech that fits none of the others is Pashto */
async function pick(pcm, among) {
  if (!among) return detect(pcm);
  const others = among.filter(c => c !== 'ps');
  if (others.length === among.length) return detect(pcm, among);
  const d = await detect(pcm);
  if (!d.lang && !(await detect(pcm, ['en', 'fa'])).lang) return d;
  return d.lang && others.some(c => c.split('-')[0] === d.lang.split('-')[0]) ? { lang: others.find(c => c.split('-')[0] === d.lang.split('-')[0]), sure: d.sure } : { lang: 'ps', sure: null };
}
/** which language model listens, for the letters that were asked for */
function listener(lang, o) {
  if (!o.script) return lang;
  const l = SCRIPTS[o.script].listen[lang.split('-')[0]];
  if (!l) throw new Problem(`"${o.script}" letters work for ${Object.keys(SCRIPTS[o.script].listen).join(', ')}, not for ${lang}.`);
  return l;
}

async function transcribe(file, opt) {
  if (!fs.existsSync(file)) throw new Problem(`File not found: ${file}`);
  if (!fs.statSync(file).isFile()) throw new Problem(`Not a file: ${file}`);
  const source = samples(fromFile(file), 5), first = [], words = [];
  let total = 0, skipped = 0, job = 0, pashto = false, picked;
  const drain = () => { for (let r; (r = x.tinyasr_file_next(job));) words.push(...JSON.parse(read(r))); };
  const push = a => { audio(a, (p, n) => x.tinyasr_file_push(job, p, n)); drain(); };
  const begin = async () => {
    picked = await chooseLanguage(join(first), opt);
    if (!picked.lang) return;
    const ear = listener(picked.lang, opt);
    if (ear === 'ps') { pashto = true; return; }
    const m = await model(ear);
    job = text(ear, l => failing((e, n) => x.tinyasr_file_new(m, l, opt.fast ? 1 : 0, e, n)));
    if (opt.words) text(opt.words, w => text('', z => x.tinyasr_file_set_context(job, w, z, z, 0)));
    first.forEach(push);
  };
  const t = performance.now();
  try {
    if (opt.lang === 'ps') await begin();
    for await (const a of source) {
      total += a.length;
      if (pashto) continue; // only the length is needed here
      if (job) push(a);
      else {
        first.push(a);
        if (first.length >= 12) {
          await begin();
          if (!job && !pashto) skipped += first.splice(0).reduce((n, a) => n + a.length, 0); // a silent minute: look again in the next one
        }
      }
    }
    if (!job && !pashto && first.length) await begin();
    if (job) { x.tinyasr_file_finish(job); drain(); }
  } finally {
    if (job) x.tinyasr_file_free(job);
  }
  for (const w of words) { w.start += skipped / RATE; w.end += skipped / RATE; }
  let wav;
  if (pashto) words.push(...await extras({ op: 'pashto', file: wav = wavFile(fromFile(file)), words: opt.words }));
  const duration = total / RATE;
  if (!words.length) say('No speech found.');
  else say(`${duration.toFixed(1)} s of audio in ${((performance.now() - t) / 1000).toFixed(1)} s`);
  const r = { file, lang: picked?.lang ?? null, sure: picked?.sure ?? null, duration, words };
  if (opt.speakers && words.length) {
    r.turns = await extras({ op: 'speakers', file: wav || wavFile(fromFile(file)), count: opt.speakers === true ? opt.names?.length || 0 : opt.speakers });
    if (r.turns.length) nameSpeakers(words, r.turns); else delete r.turns;
  }
  return finish(r, opt);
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
  if (process.platform === 'win32') return ['-f', 'dshow', '-rtbufsize', '64M', '-audio_buffer_size', '100', '-i', `audio=${mic}`];
  return process.platform === 'darwin' ? ['-f', 'avfoundation', '-i', `:${all.indexOf(mic)}`] : ['-f', 'pulse', '-i', mic];
}
async function live(input, opt) {
  let session = 0, stopping = false, line = [];
  const early = [];
  const show = done => { if (line.length && (done || /[.?!۔؟。？！।]["'”»)]*$/.test(line[line.length - 1].text))) { console.log(bare(opt.script ? line.map(w => ({ ...w, text: SCRIPTS[opt.script].write(w.text) })) : line)); line = []; } };
  const events = p => {
    for (const e of JSON.parse(read(p) || '[]')) {
      if (e.type === 'commit') for (const w of e.words) { if (!isBreak(w)) line.push(w); show(false); }
    }
  };
  const push = a => audio(a, (p, n) => events(x.tinyasr_session_push(session, p, n)));
  const begin = async spoken => {
    const lang = listener(spoken, opt);
    if (lang === 'ps') throw new Problem('Live text does not work for Pashto. Use --talk ps,en instead.');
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

// ---- conversation: two languages, each sentence translated for the other person ----
const play = file => new Promise(ok => {
  const p = spawn('ffplay', ['-v', 'error', '-nodisp', '-autoexit', file], { windowsHide: true, stdio: 'ignore' });
  p.on('error', () => { say('FFplay is missing, so the translation cannot be played.'); ok(); });
  p.on('close', ok);
});
async function shortText(pcm, lang, o) {
  if (lang === 'ps') {
    const f = path.join(tempFolder(), 'part.wav');
    fs.writeFileSync(f, wavBytes(pcm));
    return bare(await extras({ op: 'pashto', file: f, words: o.words }));
  }
  const m = await model(lang), words = [];
  const job = text(lang, l => failing((e, n) => x.tinyasr_file_new(m, l, o.fast ? 1 : 0, e, n)));
  try {
    if (o.words) text(o.words, w => text('', z => x.tinyasr_file_set_context(job, w, z, z, 0)));
    audio(new Float32Array(RATE / 4), (p, n) => x.tinyasr_file_push(job, p, n));
    audio(pcm, (p, n) => x.tinyasr_file_push(job, p, n));
    audio(new Float32Array(RATE / 2), (p, n) => x.tinyasr_file_push(job, p, n));
    x.tinyasr_file_finish(job);
    for (let r; (r = x.tinyasr_file_next(job));) words.push(...JSON.parse(read(r)));
  } finally { x.tinyasr_file_free(job); }
  return bare(words.filter(w => !isBreak(w)));
}
async function talk(input, o, recorded) {
  const pair = o.talk.split(',').map(languageCode);
  if (pair.length !== 2 || pair[0] === pair[1]) throw new Problem('Give two different languages, for example --talk ur,en');
  await engine();
  const vad = path.join(EXTRAS, 'vad.onnx');
  if (!fs.existsSync(EXTRAS)) throw new Problem('Conversation mode needs the extras. Install them once with: --setup-extras all');
  fs.writeFileSync(vad, await unpacked('models/silero_vad.onnx.gz'));
  for (const l of pair) if (l !== 'ps') await model(l);
  await extras({ op: 'listen', vad });
  await extras({ op: 'translate', lines: ['Hello.'], to: pair[0] }); // load it before anyone speaks
  if (pair.includes('ps')) await shortText(new Float32Array(RATE), 'ps', o);
  let stopping = false, last = pair[0];
  process.once('SIGINT', () => { stopping = true; say('\nStopping...'); });
  say(`Speak ${pair[0]} or ${pair[1]}, one person at a time. Press Ctrl+C to stop.`);
  const answer = async parts => {
    for (const b of parts) {
      const pcm = floats(Buffer.from(b, 'base64')), d = await pick(pcm, pair);
      const from = d.lang || last, to = pair.find(l => l !== from), heard = await shortText(pcm, from, o);
      if (!heard) continue;
      last = from;
      const [said] = (await extras({ op: 'translate', lines: [heard], to })).map(fix);
      console.log(`[${from}] ${heard}\n[${to}] ${said}\n`);
      if (o.voice && said) {
        const f = path.join(tempFolder(), 'said.wav');
        try { await extras({ op: 'speak', text: said, lang: to, out: f }); await play(f); } catch (e) { say(e.message); }
      }
    }
  };
  let deaf = 0;
  for await (const a of samples(input, 0.2)) {
    if (stopping) break;
    if (!recorded && Date.now() < deaf) continue; // do not listen to our own voice
    const t = Date.now(), parts = await extras({ op: 'listen', sound: Buffer.from(a.buffer).toString('base64') });
    if (parts.length) {
      await answer(parts);
      if (!recorded && o.voice) { await extras({ op: 'listen', reset: true }); deaf = Date.now() + Math.min(1500, 300 + (Date.now() - t) / 10); }
    }
  }
  await answer(await extras({ op: 'listen', end: true }));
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
  if (fs.existsSync(path.join(EXTRAS, '.installed'))) {
    try {
      const e = await extras({ op: 'check' });
      line(true, `Extras, using the ${e.device === 'cuda' ? 'graphics card' : 'processor'}. Downloaded: ${e.ready.join(', ') || 'none yet'}`);
    } catch (e) { line(false, e.message); }
  } else console.log('--   Extras are not installed (translation, Pashto, voices, speakers). To add them: --setup-extras all');
  const dir = path.join(CACHE, COMMIT.slice(0, 8), 'models');
  const have = fs.existsSync(dir) ? Object.keys(PACKS).filter(k => fs.existsSync(path.join(dir, `${k}.tzf.gz`))) : [];
  console.log(`Cores used: ${helpers.length + 1}\nLanguages ready for offline use: ${have.map(k => PACKS[k]).join(' ') || 'none yet'}\nFolder: ${CACHE}`);
  return ok ? 0 : 1;
}

function options(argv) {
  const o = { files: [], format: null };
  const value = { '--lang': 'lang', '--from': 'lang', '--to': 'to', '--among': 'among', '--format': 'format', '--out': 'out', '--words': 'words', '--mic': 'mic', '--setup': 'setup', '--convert': 'convert', '--name': 'name',
    '--script': 'script', '--names': 'names', '--talk': 'talk', '--translate': 'translate', '--say': 'sayText', '--usual': 'usual', '--add-words': 'addWords', '--add-fix': 'addFix', '--forget': 'forget', '--setup-extras': 'setupExtras' };
  const flag = { '--detect': 'detect', '--live': 'live', '--mics': 'mics', '--languages': 'languages', '--doctor': 'doctor', '--fast': 'fast', '--help': 'help', '-h': 'help', '--bilingual': 'bilingual', '--voice': 'voice', '--settings': 'settings' };
  for (let i = 0; i < argv.length; i++) {
    const [key, inline] = argv[i].startsWith('--') ? argv[i].split(/=(.*)/s) : [argv[i]];
    if (key === '--speakers') {
      const v = inline ?? (/^\d+$/.test(argv[i + 1] || '') && !fs.existsSync(argv[i + 1]) ? argv[++i] : null);
      if (v !== null && !(+v >= 1 && +v <= 20)) throw new Problem('--speakers takes a number from 1 to 20.');
      o.speakers = v === null ? true : +v;
    } else if (value[key]) {
      const v = inline ?? argv[++i];
      if (v === undefined || (inline === undefined && v.startsWith('--'))) throw new Problem(`${key} needs a value.`);
      if (key === '--add-fix') (o.addFix ||= []).push(v); else o[value[key]] = v;
    } else if (flag[key]) o[flag[key]] = true;
    else if (key.startsWith('--')) throw new Problem(`Unknown option ${key}. Use --help.`);
    else o.files.push(argv[i]);
  }
  if (o.lang === 'auto') delete o.lang;
  if (o.lang) o.lang = languageCode(o.lang);
  if (o.to) o.to = languageCode(o.to);
  if (o.among) o.among = o.among.split(',').map(languageCode);
  if (o.script) {
    o.script = o.script.trim().toLowerCase();
    if (!SCRIPTS[o.script]) throw new Problem(`Unknown script "${o.script}". Use: roman, shahmukhi`);
    if (o.to) throw new Problem('Use --script or --to, not both.');
  }
  if (o.names) { o.names = o.names.split(',').map(s => s.trim()); o.speakers ||= true; }
  if (o.bilingual && !o.to) throw new Problem('--bilingual needs --to.');
  const formats = (o.format || 'txt').toLowerCase().split(',').map(s => s.trim());
  for (const f of formats) if (!FORMATS[f] && f !== 'wav') throw new Problem(`Unknown format "${f}". Use: ${Object.keys(FORMATS).join(', ')}, wav`);
  o.formats = formats;
  return o;
}

async function main() {
  const o = options(process.argv.slice(2));
  if (o.help) return console.log(HELP);
  if (o.languages) { for (const c of [...codes(), 'ps'].sort()) console.log(c); return; }
  if (o.settings || o.usual || o.addWords || o.addFix || o.forget) return remember(o);
  const mine = settings();
  fix = fixer(mine.fixes);
  o.usual = mine.usual;
  o.words = [...mine.words, ...(o.words ? [o.words] : [])].join(', ');
  if (o.setupExtras) return setupExtras(o.setupExtras);
  if (o.doctor) return doctor();
  if (o.mics) return console.log(microphones().join('\n') || 'No microphone found.');
  if (o.setup) {
    await engine();
    for (const f of ['silero_vad.onnx', 'tinypar.tpar', 'tinylid.bin']) await asset(`models/${f}.gz`);
    for (const l of o.setup.split(',').map(languageCode)) { if (l === 'ps') { await extras({ op: 'get', models: PARTS.pashto }); console.log('Ready: ps'); continue; } await asset(`models/${packOf(l)}.tzf.gz`); console.log(`Ready: ${l}`); }
    return;
  }
  if (o.convert) {
    let r;
    try { r = JSON.parse(fs.readFileSync(o.convert, 'utf8')); } catch { throw new Problem(`Could not read the transcript ${o.convert}`); }
    if (!Array.isArray(r.words)) throw new Problem(`${o.convert} is not a transcript made by this tool.`);
    const t = { file: r.file, lang: r.language, sure: r.language_confidence, duration: r.duration, words: r.words };
    if (r.words.some(w => w.speaker !== undefined)) { t.turns = true; t.names = r.speakers; }
    for (const p of await save(await finish(t, o), o, o.convert)) console.log(p);
    return;
  }
  if (o.translate !== undefined) {
    if (!o.to) throw new Problem('Add the language to translate into, for example --to ur');
    const t = o.translate === '-' ? fs.readFileSync(0, 'utf8') : o.translate;
    return console.log((await extras({ op: 'translate', lines: t.split(/\r?\n/), to: o.to })).map(fix).join('\n').trim());
  }
  if (o.sayText !== undefined) {
    if (!o.lang) throw new Problem('Add the language of the text, for example --from ur');
    let f = path.join(o.out || tempFolder(), `${o.name || 'speech'}.wav`);
    for (let n = 2; fs.existsSync(f); n++) f = path.join(o.out || path.dirname(f), `${o.name || 'speech'} (${n}).wav`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    await extras({ op: 'speak', text: o.sayText === '-' ? fs.readFileSync(0, 'utf8') : o.sayText, lang: o.lang, out: path.resolve(f) });
    return o.out ? console.log(f) : play(f);
  }
  if (o.talk) return talk(o.files[0] ? fromFile(o.files[0]) : microphone(o.mic), o, !!o.files[0]);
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
        const d = await pick(join(part), o.among || (o.usual.length ? o.usual : null));
        console.log(d.lang ? `${file}\t${d.lang}\t${d.sure ? `${Math.round(d.sure * 100)}%` : 'likely'}` : `${file}\tno speech found`);
        continue;
      }
      const r = await transcribe(file, o);
      if (o.formats.includes('txt') && !o.out) process.stdout.write(FORMATS.txt(r));
      const rest = o.out ? o.formats : o.formats.filter(f => f !== 'txt');
      for (const p of await save(r, { ...o, formats: rest }, file)) say(`Saved ${p}`);
    } catch (e) {
      if (!(e instanceof Problem) && !['EACCES', 'EPERM', 'ENOSPC', 'EROFS', 'ENOTDIR', 'EEXIST'].includes(e.code)) throw e;
      failed++;
      say(`Error: ${e.message}`);
    }
  }
  return failed ? 1 : 0;
}

main().finally(() => { stopHelpers(); stopExtras(); cleanUp(); }).then(code => { process.exitCode = code || 0; }, e => {
  say(e instanceof Problem ? `Error: ${e.message}` : `Unexpected error: ${e.stack || e}`);
  process.exitCode = 1;
});
