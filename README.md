# tinyasr-mcp: offline speech to text and translation for Claude, Codex, Ollama and any AI agent

[![test](https://github.com/qasimrazamalik-coder/tinyasr-mcp/actions/workflows/test.yml/badge.svg)](https://github.com/qasimrazamalik-coder/tinyasr-mcp/actions/workflows/test.yml) [![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)

**tinyasr-mcp is a free MCP server and agent skill that lets an AI assistant transcribe, translate and speak on your own computer.** It runs [TinyASR](https://github.com/dkaraush/tinyasr), the small open-source speech model from Telegram, in 75 languages and script variants. Optional extras add offline translation, Pashto speech, computer voices and speaker names. No API key, and your audio is never uploaded.

It works in both directions between English and **Urdu, Hindi, Punjabi and Pashto**.

Ask your assistant things like:

- "Transcribe this voice note. It's in Urdu."
- "Make subtitles for `talk.mp4` in English and Urdu together."
- "Who said what in this meeting? There are three people."
- "Say this in Pashto and save it as a sound file."
- "What language is this recording in?"
- "Translate this Arabic voice message into English."

> This is an independent project. It is not made or endorsed by Telegram.

## What it does

| | |
|---|---|
| Transcribe | Audio, video and voice notes, in any format FFmpeg reads |
| Subtitles | SRT and VTT, in one language or two together, plus JSON with a time for every word |
| Languages | 75 languages and script variants, about 30 to 40 MB each, downloaded once and then offline |
| Detect | Finds the spoken language. Tell it your usual languages once and it chooses only among them |
| Your names | A saved list of names to listen for, and spellings to always correct |
| Scripts | Urdu, Hindi and Punjabi in Roman letters, and Punjabi in Shahmukhi |
| Live | Microphone to text, one sentence at a time (command line) |

With the optional extras:

| | |
|---|---|
| Translate | About 40 languages, offline, without any AI service |
| Pashto | Pashto speech to text, which TinyASR does not have |
| Voices | Speaks English, Urdu, Hindi, Punjabi and Pashto, and saves a WAV file |
| Speakers | Labels who is speaking, with names you give |
| Conversation | Two people, two languages: each sentence is translated for the other person (command line) |

## Install

You need [Node.js 18+](https://nodejs.org) and FFmpeg (`winget install Gyan.FFmpeg`, `brew install ffmpeg` or `sudo apt install ffmpeg`). `npx` also needs [Git](https://git-scm.com).

### Claude Code

As a plugin, with the skill and the MCP server together:

```
/plugin marketplace add qasimrazamalik-coder/tinyasr-mcp
/plugin install tinyasr-voice@tinyasr-mcp
```

### Claude Desktop, Cursor, Windsurf, LM Studio and other MCP apps

Add this to the app's MCP settings file:

```json
{
  "mcpServers": {
    "tinyasr": {
      "command": "npx",
      "args": ["-y", "github:qasimrazamalik-coder/tinyasr-mcp"]
    }
  }
}
```

If the app cannot start `npx` on Windows, use `"command": "cmd"` and `"args": ["/c", "npx", "-y", "github:qasimrazamalik-coder/tinyasr-mcp"]`.

### Codex (GPT)

Add this to `~/.codex/config.toml`:

```toml
[mcp_servers.tinyasr]
command = "npx"
args = ["-y", "github:qasimrazamalik-coder/tinyasr-mcp"]
startup_timeout_sec = 60
tool_timeout_sec = 1800
```

To use only the skill, copy `skills/tinyasr-voice` into `~/.agents/skills/`.

### Ollama

Ollama does not connect to MCP servers by itself. Either use an MCP app that runs Ollama models, or pipe the text in:

```bash
git clone https://github.com/qasimrazamalik-coder/tinyasr-mcp && cd tinyasr-mcp
node skills/tinyasr-voice/scripts/tinyasr.mjs voice.ogg --lang ur | ollama run qwen3:8b "Translate this into English:"
```

### Without any AI

```bash
node skills/tinyasr-voice/scripts/tinyasr.mjs talk.mp4 --from en --format txt,srt
node skills/tinyasr-voice/scripts/tinyasr.mjs --help
```

## The extras

They are optional. They need Python 3.10 to 3.13 and download once:

```bash
node skills/tinyasr-voice/scripts/tinyasr.mjs --setup-extras all
```

Or pick from `translate` (3 GB), `pashto` (670 MB), `voices` (420 MB) and `speakers` (35 MB). The Python packages are about 150 MB, or 1.3 GB on a computer with an NVIDIA card, which translation and Pashto then use by themselves. You can also ask your assistant to install them.

```bash
cd skills/tinyasr-voice/scripts
node tinyasr.mjs voice.ogg --from ur --to en                                translate a voice note
node tinyasr.mjs voice.ogg --from ps --to en                                the same from Pashto
node tinyasr.mjs talk.mp4 --from en --to ur --format srt --bilingual        subtitles in both languages
node tinyasr.mjs meeting.m4a --from ur --speakers --names "Ali,Sara"        who said what
node tinyasr.mjs --translate "Where is the station?" --to pa                translate text
node tinyasr.mjs --say "آپ کیسے ہیں؟" --from ur                             speak
node tinyasr.mjs --talk ur,en --voice                                       conversation, spoken aloud
```

And without the extras:

```bash
node tinyasr.mjs --usual ur,en                                              your usual languages, remembered
node tinyasr.mjs --add-words "Abbottabad,Mandrochh" --add-fix "primera=Primeura"
node tinyasr.mjs voice.ogg --from ur --script roman                         Roman Urdu
node tinyasr.mjs voice.ogg --from pa --script shahmukhi                     Punjabi as written in Pakistan
```

## MCP tools

| Tool | What it does |
|---|---|
| `transcribe_audio` | Text from a local file. Options: `language`, `translate_to`, `bilingual`, `speakers`, `speaker_names`, `script`, `timestamps`, `save_as` (txt, srt, vtt, json, tsv, wav), `output_folder`, `listen_for` |
| `translate_text` | Offline translation of text (extra) |
| `speak_text` | Saves spoken text as a WAV file (extra) |
| `detect_language` | The spoken language, and how sure it is |
| `preferences` | Your usual languages, names to listen for, spellings to correct |
| `install_extras` | Adds translation, Pashto, voices and speaker labels |
| `list_languages` | Every language code |
| `check_setup` | Finds out what is missing when something fails |

It also has two prompts, `translate_recording` and `translate_subtitles`.

## How accurate is it?

TinyASR publishes its own word error rates (lower is better) on Google's FLEURS test. A few of them, from the [TinyASR README](https://github.com/dkaraush/tinyasr#models), read on 1 January 2027:

| Language | Word error rate |
|---|---|
| Italian | 4.9% |
| Arabic | 5.0% |
| Persian | 5.5% |
| English | 7.8% |
| Hindi | 10.4% |
| Urdu | 13.1% |
| Bengali | 14.4% |
| Punjabi | 16.6% |

### Our own tests

Speech to text with this tool, on random clips of the same test set, with the language set:

| Spoken | Clips | Word error rate |
|---|---|---|
| English (test) | 200 | 8.2% |
| Urdu (test) | 200 | 13.2% |
| Hindi (test) | 200 | 13.3% |
| Punjabi (test) | 200 | 14.9% |
| Pashto (test, extra) | 100 | 34.0% |

Offline translation, 80 sentences each way. chrF runs from 0 to 100 and higher is better:

| Pair | Into English | From English |
|---|---|---|
| Hindi | 64 | 53 |
| Punjabi | 63 | 47 |
| Urdu | 59 | 46 |
| Pashto | 56 | 40 |

**Pashto is still rough:** about one word in three is wrong, so use it to get the meaning of a recording, not an exact record. So translation **into** English is better than translation from English, and Pashto is the weakest. Claude or GPT usually translate better. Use the offline one for privacy, or when there is no internet.

Automatic detection chose Urdu for 21 of 30 Urdu clips and Hindi for most of the others. Save your usual languages once (`--usual ur,en`) and this goes away, unless you use both.

Expect more mistakes with noise, names, and people talking over each other. Check anything important.

## Questions

### Can it translate Urdu, Hindi, Punjabi and Pashto to English and back?
Yes, in all eight directions. Your AI assistant can translate the transcript, or the optional extra does it offline on your computer. TinyASR itself only writes what was said.

### Is my audio sent anywhere?
No. This tool processes audio on your computer. It uses the internet only to download the engine, languages and extras. The **transcript** goes to whatever AI model you use, so choose a local model if the text must stay private too.

### Why did my Urdu come out in Hindi script?
Spoken Urdu and Hindi sound alike, so automatic detection can choose either. Set the language to `ur`, or save your usual languages once with `--usual ur,en`.

### Which languages are missing?
Sindhi, Hindko, Nepali and Swahili speech, among others. Pashto speech needs the optional extra, and is much less accurate than the others.

### Can it tell who is speaking?
Yes, with the speakers extra. It separates the voices, and you give the names. It can mix people up when they talk over each other or sound alike, and it is more reliable when you say how many people there are.

### Does conversation mode translate while I speak?
No. It waits until you finish a sentence, then shows or speaks the translation. Use headphones, or let one person speak at a time.

### How is it different from Whisper?
Whisper can translate speech into English by itself, and its large model is a download of around 3 GB. TinyASR is about 30 to 40 MB per language. See [TinyASR's benchmark](https://dkaraush.github.io/tinyasr/benchmark.html) for accuracy side by side.

### Is it free for commercial work?
Yes. This project and TinyASR are under Apache 2.0, and every extra was chosen because its licence allows commercial use (Apache 2.0, MIT or CC BY 4.0). The CC BY voices ask you to credit their makers, listed in the NOTICE file. One Python package, sherpa-onnx, also contains eSpeak NG (GPL 3.0), which matters if you ship it inside your own product.

## Safety

- The engine, each language and each extra model are downloaded from one fixed version and checked against a SHA-256 fingerprint before use.
- Only files on your computer are opened, never web addresses.
- Existing files are never replaced.
- There are no npm dependencies. The extras install Python packages from PyPI into their own folder.
- The Pashto voice is a blend of many speakers, so it copies no real person. There is no voice cloning.

## Settings

| Variable | Use |
|---|---|
| `TINYASR_HOME` | Folder for downloads (default `~/.cache/tinyasr`) |
| `TINYASR_GPU` | Set to `0` to keep the extras off the graphics card |
| `TINYASR_THREADS` | Processor cores to use (default: half of them, at most 4) |

## Development

`npm test` runs the main tests. `npm run test:extras` tests the extras for real and downloads about 4 GB. It is tested on Windows, macOS and Linux with Node 18, 22 and 24.

## Credits

[TinyASR](https://github.com/dkaraush/tinyasr) by Telegram (Apache 2.0), [Silero VAD](https://github.com/snakers4/silero-vad) (MIT), [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) training data (CC BY 3.0). Extras: [MADLAD-400](https://huggingface.co/google/madlad400-3b-mt) translation, [Pashto Ghag](https://huggingface.co/Nasimbahar) speech and voice, [Indic Tiny TTS](https://huggingface.co/sulabhkatiyar) Hindi and Punjabi voices, [Piper](https://github.com/OHF-Voice/piper1-gpl) Urdu and English voices, [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), [pyannote](https://github.com/pyannote/pyannote-audio) and [3D-Speaker](https://github.com/modelscope/3D-Speaker). Made by [Qasim Raza Malik](https://github.com/qasimrazamalik-coder). See [NOTICE](NOTICE).
