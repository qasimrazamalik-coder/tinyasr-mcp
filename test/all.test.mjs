import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'skills/tinyasr-voice/scripts/tinyasr.mjs');
const speech = path.join(root, 'test/jfk.flac');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tinyasr test '));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const run = (args, env) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
/** a separate settings folder that shares the downloaded models */
const home = path.join(tmp, 'home');
const store = process.env.TINYASR_HOME || path.join(os.homedir(), '.cache', 'tinyasr');
const own = () => {
  if (!fs.existsSync(home)) {
    fs.mkdirSync(home);
    for (const d of fs.existsSync(store) ? fs.readdirSync(store) : []) if (/^[0-9a-f]{8}$/.test(d)) fs.cpSync(path.join(store, d), path.join(home, d), { recursive: true });
  }
  return { TINYASR_HOME: home };
};
const sound = (name, ...args) => { const f = path.join(tmp, name); assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', ...args, f]).status, 0); return f; };

test('transcribes and detects English', () => {
  const r = run([speech]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ask not what your country can do for you/i);
  assert.match(r.stderr, /Language: en/);
});
test('one core and many cores give the same transcript', () => {
  const one = run([speech, '--lang', 'en'], { TINYASR_THREADS: '1' }), many = run([speech, '--lang', 'en'], { TINYASR_THREADS: '3' });
  assert.equal(one.status, 0, one.stderr);
  assert.equal(one.stdout, many.stdout);
});
test('writes subtitles, converts, and never replaces files', () => {
  const name = path.join(tmp, "ویڈیو & it's (1).flac");
  fs.copyFileSync(speech, name);
  fs.writeFileSync(name.replace('.flac', '.srt'), 'mine');
  const r = run([name, '--lang', 'english', '--format', 'srt,json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(name.replace('.flac', '.srt'), 'utf8'), 'mine');
  assert.match(fs.readFileSync(name.replace('.flac', ' (2).srt'), 'utf8'), /^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\n/);
  const c = run(['--convert', name.replace('.flac', '.json'), '--format', 'txt,vtt', '--name', 'again']);
  assert.equal(c.status, 0, c.stderr);
  assert.match(fs.readFileSync(path.join(tmp, 'again.vtt'), 'utf8'), /^WEBVTT/);
  assert.equal(fs.readFileSync(path.join(tmp, 'again.txt'), 'utf8'), run([speech, '--lang', 'en']).stdout);
});
test('finds speech after a silent minute, with the right time', () => {
  const f = sound('late.wav', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=70', '-i', speech, '-filter_complex', '[1:a]aresample=16000,aformat=channel_layouts=mono[b];[0:a][b]concat=n=2:v=0:a=1');
  assert.equal(run([f, '--format', 'json']).status, 0);
  const t = JSON.parse(fs.readFileSync(path.join(tmp, 'late.json'), 'utf8'));
  assert.ok(Math.abs(t.words[0].start - 70.5) < 0.5, `starts at ${t.words[0].start}`);
});
test('clear errors, no crashes', () => {
  const bad = path.join(tmp, 'bad.mp3'), silent = sound('silent.wav', '-f', 'lavfi', '-i', 'anullsrc=d=3');
  fs.writeFileSync(bad, 'not audio');
  const web = path.join(tmp, 'web.m3u8');
  fs.writeFileSync(web, '#EXTM3U\n#EXTINF:1,\nhttp://127.0.0.1:9/a.ts\n');
  const video = sound('mute.mp4', '-f', 'lavfi', '-i', 'testsrc=d=1', '-pix_fmt', 'yuv420p');
  for (const [args, message] of [[['nothing.mp3'], /File not found/], [[bad], /could not read/], [[web], /could not read/], [[video], /no sound/], [[tmp], /Not a file/],
    [[speech, '--lang', 'klingon'], /has no "klingon"/], [[speech, '--format', 'pdf'], /Unknown format/], [['--oops'], /Unknown option/], [['--lang'], /needs a value/]]) {
    const r = run(args);
    assert.equal(r.status, 1, args.join(' '));
    assert.match(r.stderr, message);
    assert.doesNotMatch(r.stderr, /Unexpected/);
  }
  const r = run([silent]);
  assert.equal(r.status, 0);
  assert.match(r.stderr, /No speech/);
});
test('remembers usual languages, words and fixes', () => {
  const e = own();
  assert.match(run(['--usual', 'Urdu,en', '--add-words', 'Abbottabad', '--add-fix', 'fellow Americans=dear friends'], e).stdout, /Usual languages: ur, en\nWords: Abbottabad\nFixes: fellow Americans = dear friends/);
  const r = run([speech], e);
  assert.match(r.stdout, /my dear friends/, r.stderr);
  assert.match(run([speech, '--format', 'json', '--out', path.join(tmp, 'j')], e).stdout, /jfk\.json|^$/);
  run(['--forget', 'fellow Americans'], e);
  assert.match(run([speech], e).stdout, /fellow Americans/);
  assert.match(run(['--forget', 'nothing'], e).stderr, /not in your list/);
  assert.match(run(['--usual', 'none'], e).stdout, /not set/);
});
test('options are checked', () => {
  for (const [args, m] of [[[speech, '--bilingual'], /needs --to/], [[speech, '--script', 'greek'], /Unknown script/], [[speech, '--from', 'en', '--script', 'roman'], /work for ur, hi, pa/],
    [[speech, '--script', 'roman', '--to', 'en'], /not both/], [['--say', 'hello'], /language of the text/], [['--translate', 'hello'], /translate into/], [['--add-fix', 'x'], /wrong=right/], [[speech, '--speakers', '99'], /1 to 20/],
    [['--setup-extras', 'magic'], /Unknown extra/], [[speech, '--from', 'en', '--to', 'ur'], /--setup-extras/], [[speech, '--from', 'ps'], /--setup-extras/], [['--say', 'x', '--from', 'en'], /--setup-extras/]]) {
    const r = run(args, own());
    assert.equal(r.status, 1, args.join(' '));
    assert.match(r.stderr, m);
  }
});
test('Roman and Shahmukhi letters', async () => {
  const { SCRIPTS, fixer } = await import('../skills/tinyasr-voice/scripts/text.mjs');
  assert.equal(SCRIPTS.roman.write('मैं आज सुबह दफ़्तर गया था।'), 'main aaj subah daftar gaya tha.');
  assert.match(SCRIPTS.shahmukhi.write('ਮੈਂ ਅੱਜ ਦਫ਼ਤਰ ਗਿਆ ਸੀ।'), /^میں اج دفتر گیا سی۔$/);
  assert.equal(fixer({ primera: 'Primeura' })('We work at primera.'), 'We work at Primeura.');
});
test('live mode prints sentences', () => assert.match(run(['--live', speech, '--lang', 'en']).stdout, /what you can do for your country/));

test('MCP server', async () => {
  const p = spawn(process.execPath, [path.join(root, 'mcp/server.mjs')], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, ...own() } });
  const waiting = new Map(), progress = [];
  let rest = '', n = 0;
  p.stdout.on('data', d => {
    rest += d;
    for (let i; (i = rest.indexOf('\n')) >= 0; rest = rest.slice(i + 1)) {
      const m = JSON.parse(rest.slice(0, i));
      if (m.method) progress.push(m); else waiting.get(m.id)?.(m);
    }
  });
  const ask = (method, params) => new Promise(r => { waiting.set(++n, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  const tool = (name, args, _meta) => ask('tools/call', { name, arguments: args, _meta }).then(m => m.result);
  const hello = (await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })).result;
  assert.equal(hello.protocolVersion, '2025-06-18');
  assert.equal(hello.serverInfo.version, JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version);
  p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  assert.deepEqual((await ask('tools/list')).result.tools.map(t => t.name), ['transcribe_audio', 'detect_language', 'translate_text', 'speak_text', 'preferences', 'install_extras', 'list_languages', 'check_setup']);
  const [a, b] = await Promise.all([ // two at once
    tool('transcribe_audio', { file: speech, language: 'English', timestamps: true, save_as: ['srt'], output_folder: path.join(tmp, 'new folder') }, { progressToken: 7 }),
    tool('detect_language', { file: speech })]);
  assert.equal(a.isError, false, a.content[0].text);
  assert.match(a.content[0].text, /\[00:00:0\d\] Ask/);
  assert.ok(fs.existsSync(a.structuredContent.saved[0]));
  assert.equal(progress[0]?.params.progressToken, 7);
  assert.equal(b.structuredContent.language, 'en');
  assert.match((await tool('list_languages', {})).content[0].text, /\bur\b/);
  assert.equal((await tool('check_setup', {})).isError, false);
  for (const args of [{}, { file: 'relative.mp3' }, { file: path.join(tmp, 'none.mp3') }, { file: speech, language: '--live' }, { file: speech, script: 'roman', translate_to: 'en' }]) assert.equal((await tool('transcribe_audio', args)).isError, true);
  assert.match((await tool('preferences', { usual_languages: ['ur', 'en'], add_words: ['Mandrochh'], add_fixes: { a1: 'b=2' } })).content[0].text, /ur, en\nWords: .*Mandrochh\nFixes: a1 = b=2/);
  assert.match((await tool('preferences', { usual_languages: [] })).content[0].text, /not set/);
  for (const [n, x] of [['translate_text', { text: 'hi', to: 'ur' }], ['speak_text', { text: 'hi', language: 'en', output_folder: tmp }]]) assert.match((await tool(n, x)).content[0].text, /--setup-extras/);
  assert.equal((await ask('nope')).error.code, -32601);
  assert.equal((await tool('nope', {}))?.isError, undefined);
  assert.match((await ask('prompts/get', { name: 'translate_recording', arguments: { file: 'a.mp3', to: 'Urdu' } })).result.messages[0].content.text, /Urdu/);
  p.stdin.end();
  assert.equal(await new Promise(r => p.on('close', r)), 0);
});
