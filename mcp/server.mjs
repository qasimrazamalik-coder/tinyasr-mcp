#!/usr/bin/env node
// MCP server (stdio) for TinyASR speech to text. No dependencies: it speaks JSON-RPC itself and runs the
// command-line tool for each request, so a bad file can never take the server down.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(here, '..', 'skills', 'tinyasr-voice', 'scripts', 'tinyasr.mjs');
const VERSION = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const LIMIT = 60000; // characters of transcript sent back in one answer

const file = { type: 'string', description: 'Full path of an audio or video file on this computer' };
const language = { type: 'string', description: 'Language spoken in the file: a name or code such as "Urdu", "ur", "en", "ar-Gulf". Leave out to detect it. Always give it for Urdu or Hindi, which sound alike.' };
const TOOLS = [
  {
    name: 'transcribe_audio',
    title: 'Transcribe audio or video',
    description: 'Turn speech in a local audio or video file into text, offline, in 75 languages. Can also save subtitles. It writes the language that was spoken; to translate, transcribe first and then translate the returned text yourself.',
    inputSchema: {
      type: 'object',
      properties: {
        file, language,
        timestamps: { type: 'boolean', description: 'Return timed lines instead of plain paragraphs (default false)' },
        save_as: { type: 'array', items: { type: 'string', enum: ['txt', 'srt', 'vtt', 'json', 'tsv'] }, description: 'Also save these files. Existing files are never replaced.' },
        output_folder: { type: 'string', description: 'Folder for saved files (default: beside the recording)' },
        listen_for: { type: 'string', description: 'Names or special terms that are spoken, separated by commas' },
      },
      required: ['file'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'detect_language',
    title: 'Detect spoken language',
    description: 'Tell which language is spoken in the first minute of a local audio or video file.',
    inputSchema: {
      type: 'object',
      properties: { file, among: { type: 'array', items: { type: 'string' }, description: 'Choose only among these languages' } },
      required: ['file'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_languages',
    title: 'List languages',
    description: 'List every language code that can be transcribed.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'check_setup',
    title: 'Check setup',
    description: 'Check that Node, FFmpeg and the speech engine work, and which languages are ready for offline use. Use it when transcription fails.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];
const arg = (name, description, required = true) => ({ name, description, required });
const PROMPTS = [
  { name: 'translate_recording', title: 'Translate a recording', description: 'Transcribe a recording, then translate it',
    arguments: [arg('file', 'Path of the recording'), arg('to', 'Language to translate into'), arg('from', 'Language spoken', false)] },
  { name: 'translate_subtitles', title: 'Make translated subtitles', description: 'Make subtitles for a video in another language',
    arguments: [arg('file', 'Path of the video'), arg('to', 'Language of the subtitles'), arg('from', 'Language spoken', false)] },
];
function promptText(name, a) {
  const from = a.from ? ` with language "${a.from}"` : '';
  if (name === 'translate_recording') return `Use transcribe_audio on "${a.file}"${from}. Then translate the transcript into ${a.to}. Keep names and numbers exactly, translate meaning rather than word for word, and mark anything unclear as [unclear] instead of guessing. Show the translation first, then the original.`;
  return `Use transcribe_audio on "${a.file}"${from} with save_as ["srt"]. Read the saved .srt file and translate only the text lines into ${a.to}. Keep every number and time line exactly as it is, and the same number of captions. Save it beside the original with the language code added to the name.`;
}

const running = new Map(); // request id: child process
function run(args, id, onLine) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [CLI, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    running.set(id, p);
    const out = [], err = [];
    p.stdout.on('data', d => out.push(d));
    p.stderr.on('data', d => { err.push(d); for (const l of d.toString().split('\n')) if (l.trim()) onLine?.(l.trim()); });
    const done = code => { running.delete(id); resolve({ code, out: Buffer.concat(out).toString('utf8'), err: Buffer.concat(err).toString('utf8') }); };
    p.on('error', e => { err.push(Buffer.from(e.message)); done(1); });
    p.on('close', done);
  });
}
class Bad extends Error {}
function local(p, what = 'file') {
  if (typeof p !== 'string' || !p.trim()) throw new Bad(`"${what}" is required.`);
  let f = p.trim().replace(/^"(.*)"$/, '$1');
  if (/^file:\/\//i.test(f)) f = fileURLToPath(f);
  if (/^~(?=$|[\\/])/.test(f)) f = path.join(os.homedir(), f.slice(1));
  if (!path.isAbsolute(f)) throw new Bad(`Give the full path of the ${what}, not "${p}".`);
  return f;
}
// "--lang=value" keeps a value that starts with a dash from being read as an option
const option = (name, v) => (v === undefined || v === null || v === '' ? [] : [`--${name}=${v}`]);

async function call(name, a, id, progress) {
  if (name === 'list_languages') return run(['--languages'], id).then(r => ({ text: r.out.trim().split('\n').join(', '), failed: r.code }));
  if (name === 'check_setup') return run(['--doctor'], id).then(r => ({ text: (r.out + r.err).trim(), failed: r.code }));
  if (name === 'detect_language') {
    const r = await run([...option('among', a.among?.join(',')), '--detect', local(a.file)], id, progress);
    if (r.code) return { text: r.err.trim(), failed: true };
    const [, code, sure] = r.out.trim().split('\t');
    const data = sure ? { language: code, confidence: parseInt(sure, 10) / 100 } : { language: null, confidence: 0 };
    return { text: sure ? `${code} (${sure} sure)` : 'No speech found.', data };
  }
  const input = local(a.file), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tinyasr-'));
  try {
    const r = await run([...option('lang', a.language), ...option('words', a.listen_for), '--format=json', `--out=${tmp}`, input], id, progress);
    if (r.code) return { text: r.err.trim(), failed: true };
    const got = path.join(tmp, fs.readdirSync(tmp)[0]);
    const t = JSON.parse(fs.readFileSync(got, 'utf8'));
    const saved = [];
    if (a.save_as?.length) {
      const folder = a.output_folder ? local(a.output_folder, 'output_folder') : path.dirname(input);
      const s = await run([`--convert=${got}`, `--format=${[...new Set(a.save_as)].join(',')}`, `--out=${folder}`, `--name=${path.parse(input).name}`], id);
      if (s.code) return { text: s.err.trim(), failed: true };
      saved.push(...s.out.trim().split('\n').filter(Boolean));
    }
    if (!t.text) return { text: 'No speech found in this file.', data: { language: null, duration: t.duration, text: '', saved } };
    const stamp = s => new Date(s * 1000).toISOString().slice(11, 19);
    let text = a.timestamps ? t.captions.map(c => `[${stamp(c.start)}] ${c.text}`).join('\n') : t.text;
    if (text.length > LIMIT) {
      if (!saved.length) {
        const s = await run([`--convert=${got}`, '--format=txt', `--out=${path.dirname(input)}`, `--name=${path.parse(input).name}`], id);
        saved.push(...s.out.trim().split('\n').filter(Boolean));
      }
      text = text.slice(0, LIMIT) + `\n\n[Shortened here. The whole transcript is ${text.length} characters${saved.length ? ' and was saved' : ''}.]`;
    }
    const notes = [`Language: ${t.language}${t.language_confidence ? ` (${Math.round(t.language_confidence * 100)}% sure)` : ''}`, `Length: ${stamp(t.duration)}`, ...saved.map(s => `Saved: ${s}`)];
    if (t.language_confidence && ['ur', 'hi'].includes(t.language)) notes.push('Urdu and Hindi sound alike: if this is the wrong one, call again with language set.');
    return { text: `${notes.join('\n')}\n\n${text}`, data: { language: t.language, confidence: t.language_confidence, duration: t.duration, saved } };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
async function handle(m) {
  const { id, method, params = {} } = m;
  if (method === 'notifications/cancelled') { running.get(params.requestId)?.kill(); return; }
  if (id === undefined || id === null) return; // other notifications need no answer
  const ok = result => send({ id, result }), no = (code, message) => send({ id, error: { code, message } });
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0],
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: 'tinyasr-mcp', title: 'TinyASR speech to text', version: VERSION },
        instructions: 'Speech to text for local audio and video files, fully on this computer. Pass full file paths. For Urdu or Hindi always set the language. To translate or interpret, transcribe first, then translate the text yourself.',
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'prompts/list': return ok({ prompts: PROMPTS });
    case 'prompts/get': {
      const p = PROMPTS.find(q => q.name === params.name), a = params.arguments || {};
      if (!p) return no(-32602, `Unknown prompt: ${params.name}`);
      const missing = p.arguments.filter(q => q.required && !a[q.name]);
      if (missing.length) return no(-32602, `Missing: ${missing.map(q => q.name).join(', ')}`);
      return ok({ description: p.description, messages: [{ role: 'user', content: { type: 'text', text: promptText(p.name, a) } }] });
    }
    case 'tools/call': {
      if (!TOOLS.some(t => t.name === params.name)) return no(-32602, `Unknown tool: ${params.name}`);
      const token = params._meta?.progressToken;
      let n = 0;
      const progress = token === undefined ? undefined : message => send({ method: 'notifications/progress', params: { progressToken: token, progress: ++n, message } });
      const beat = progress && setInterval(() => progress('Working...'), 10000);
      let r;
      try { r = await call(params.name, params.arguments || {}, id, progress); } catch (e) {
        r = { text: e instanceof Bad ? e.message : `Unexpected error: ${e.message}`, failed: true };
      } finally { clearInterval(beat); }
      return ok({ content: [{ type: 'text', text: r.text || 'Failed without a message.' }], ...(r.data && { structuredContent: r.data }), isError: !!r.failed });
    }
    default: return no(-32601, `Unknown method: ${method}`);
  }
}
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
const busy = new Set();
lines.on('line', l => {
  if (!l.trim()) return;
  let m;
  try { m = JSON.parse(l); } catch { return send({ id: null, error: { code: -32700, message: 'Not valid JSON' } }); }
  for (const one of Array.isArray(m) ? m : [m]) {
    const job = Promise.resolve(handle(one)).catch(e => process.stderr.write(`${e.stack}\n`)).finally(() => busy.delete(job));
    busy.add(job);
  }
});
lines.on('close', async () => { await Promise.all(busy); process.exit(0); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { for (const p of running.values()) p.kill(); process.exit(0); });
