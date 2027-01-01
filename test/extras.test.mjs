// Real tests of the optional extras: they download about 4 GB. Run with: npm run test:extras
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'skills/tinyasr-voice/scripts/tinyasr.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tinyasr extras '));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const run = (args, input) => {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', input, maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, `${args.join(' ')}\n${r.stderr}`);
  return r.stdout.trim();
};
const SCRIPT = { en: /[a-z]/i, ur: /[\u0600-\u06ff]/, ps: /[\u0600-\u06ff]/, hi: /[\u0900-\u097f]/, pa: /[\u0a00-\u0a7f]/ };
const HELLO = { en: 'I am going to the market tomorrow morning with my brother.', ur: 'میں کل صبح اپنے بھائی کے ساتھ بازار جا رہا ہوں۔', hi: 'मैं कल सुबह अपने भाई के साथ बाज़ार जा रहा हूँ।',
  pa: 'ਮੈਂ ਕੱਲ੍ਹ ਸਵੇਰੇ ਆਪਣੇ ਭਰਾ ਨਾਲ ਬਾਜ਼ਾਰ ਜਾ ਰਿਹਾ ਹਾਂ।', ps: 'زه سبا سهار د خپل ورور سره بازار ته ځم.' };

test('extras install', () => { run(['--setup-extras', 'all']); assert.match(run(['--doctor']), /OK\s+Extras/); });
for (const l of ['ur', 'hi', 'pa', 'ps']) test(`${l} to English and back`, () => {
  const en = run(['--translate', '-', '--to', 'en'], HELLO[l]), back = run(['--translate', HELLO.en, '--to', l]);
  console.log(`${l} > en: ${en}\nen > ${l}: ${back}`);
  assert.match(en, /brother/i);
  assert.match(en, /market|bazaar|bazar|shop/i);
  assert.match(back, SCRIPT[l]);
});
test('translation adds nothing', () => {
  const out = run(['--translate', '-', '--to', 'en'], `${HELLO.hi}\nधन्यवाद।\n${HELLO.pa}`).split('\n');
  console.log(out.join('\n'));
  assert.equal(out.length, 3);
  assert.ok(out.every(l => l.split(' ').length < 16 && (l.match(/[.!?]/g) || []).length <= 1), out.join('\n'));
});
for (const l of ['en', 'ur', 'hi', 'pa', 'ps']) test(`${l} voice is understood when listened to again`, () => {
  const f = run(['--say', '-', '--from', l, '--out', tmp, '--name', l], HELLO[l]), heard = run([f, '--from', l]);
  console.log(`${l} said:  ${HELLO[l]}\n${l} heard: ${heard}`);
  assert.match(heard, SCRIPT[l]);
  assert.ok(heard.split(/\s+/).length >= 6);
});
test('translated, two-language subtitles and a spoken translation', () => {
  run([path.join(tmp, 'ur.wav'), '--from', 'ur', '--to', 'en', '--bilingual', '--format', 'srt,wav,json']);
  const srt = fs.readFileSync(path.join(tmp, 'ur.en.srt'), 'utf8');
  console.log(srt);
  assert.match(srt, /[\u0600-\u06ff].*\n.*[a-z]/i);
  assert.ok(fs.statSync(path.join(tmp, 'ur.en.wav')).size > 20000);
  assert.match(JSON.parse(fs.readFileSync(path.join(tmp, 'ur.en.json'), 'utf8')).translation, /brother/i);
});
const stitch = (name, ...parts) => {
  const f = path.join(tmp, name), n = parts.length;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...parts.flatMap(p => ['-i', path.join(tmp, `${p}.wav`)]), '-filter_complex',
    parts.map((_, i) => `[${i}:a]aresample=16000,aformat=channel_layouts=mono,apad=pad_dur=1.5[a${i}]`).join(';') + `;${parts.map((_, i) => `[a${i}]`).join('')}concat=n=${n}:v=0:a=1`, f], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return f;
};
test('labels two speakers', () => {
  run(['--say', 'Yes, I can come with you, but only after nine o clock.', '--from', 'en', '--out', tmp, '--name', 'other']);
  const low = path.join(tmp, 'low.wav'); // the same voice, much deeper, is a second person
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(tmp, 'other.wav'), '-af', 'asetrate=22050*0.72,aresample=22050,atempo=1.3', low]).status, 0);
  const out = run([stitch('two.wav', 'en', 'low', 'en'), '--from', 'en', '--speakers', '2', '--names', 'Sara,Ali']);
  console.log(out);
  assert.match(out, /^Sara: I('m| am) going[^]+\nAli: [^]+\nSara: I('m| am) going/);
});
for (const pair of ['ur,en', 'hi,en', 'pa,en', 'ps,en']) test(`conversation ${pair}`, () => {
  const [a] = pair.split(','), out = run(['--talk', pair, stitch(`talk-${a}.wav`, a, 'en')]);
  console.log(out);
  assert.match(out, new RegExp(`\\[${a}\\] ${HELLO[a].split(' ')[0]} .+\\n\\[en\\] .+`)); // the first word must not be cut off
  assert.match(out, new RegExp(`\\[en\\] .+\\n\\[${a}\\] .+`));
});
