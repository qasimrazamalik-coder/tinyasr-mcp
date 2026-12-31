# tinyasr-mcp: offline speech to text for Claude, Codex, Ollama and any AI agent

[![test](https://github.com/qasimrazamalik-coder/tinyasr-mcp/actions/workflows/test.yml/badge.svg)](https://github.com/qasimrazamalik-coder/tinyasr-mcp/actions/workflows/test.yml) [![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)

**tinyasr-mcp is a free MCP server and agent skill that lets an AI assistant transcribe audio and video on your own computer.** It runs [TinyASR](https://github.com/dkaraush/tinyasr), the small open-source speech model from Telegram. It covers 75 languages and script variants, including Urdu, Hindi, Punjabi, Arabic and English, with no API key and no upload of your audio.

Ask your assistant things like:

- "Transcribe this voice note. It's in Urdu."
- "Make English subtitles for `talk.mp4`."
- "What language is this recording in?"
- "Translate this Arabic voice message into English."

> This is an independent project. It is not made or endorsed by Telegram.

## What it does

| | |
|---|---|
| Transcribe | Audio, video and voice notes, in any format FFmpeg reads |
| Subtitles | SRT and VTT, plus JSON with a time for every word |
| Languages | 75 languages and script variants, about 30 to 40 MB each, downloaded once and then offline |
| Detect | Finds the spoken language from the first minute |
| Live | Microphone to text, one sentence at a time (command line) |
| Translate | Your AI assistant translates the transcript. TinyASR itself only writes what was said |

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
node skills/tinyasr-voice/scripts/tinyasr.mjs talk.mp4 --lang en --format txt,srt
node skills/tinyasr-voice/scripts/tinyasr.mjs --help
```

## MCP tools

| Tool | What it does |
|---|---|
| `transcribe_audio` | Text from a local file. Options: `language`, `timestamps`, `save_as` (txt, srt, vtt, json, tsv), `output_folder`, `listen_for` |
| `detect_language` | The spoken language, and how sure it is |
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

**Our own check:** with this tool, the first 30 Urdu clips of the FLEURS test set (875 words) came out at a 14.2% word error rate with the language set to Urdu. Automatic detection chose Urdu for 21 of those 30 clips and Hindi for most of the others, so always say when a recording is in Urdu.

Expect more mistakes with noise, names, and people talking over each other. Check anything important.

## Questions

### Does TinyASR translate?
No. It turns speech into text in the same language. With this project, your AI assistant then translates that text.

### Is my audio sent anywhere?
No. This tool processes audio on your computer. It uses the internet only to download the engine and languages, from GitHub. The **transcript** goes to whatever AI model you use, so choose a local model if the text must stay private too.

### Why did my Urdu come out in Hindi script?
Spoken Urdu and Hindi sound alike, so automatic detection can choose either. Set the language to `ur`.

### Which languages are missing?
Pashto, Sindhi, Hindko, Nepali and Swahili, among others. Punjabi is written in Gurmukhi script only.

### Can it tell who is speaking?
No. It has no speaker labels.

### How is it different from Whisper?
Whisper can translate speech into English by itself, and its large model is a download of around 3 GB. TinyASR is about 30 to 40 MB per language and does not translate. See [TinyASR's benchmark](https://dkaraush.github.io/tinyasr/benchmark.html) for accuracy side by side.

### Is it free for commercial work?
Yes. This project and TinyASR, with its models, are under Apache 2.0.

## Safety

- The engine and each language are downloaded from one fixed version and checked against a SHA-256 fingerprint before use.
- Only files on your computer are opened, never web addresses.
- Existing files are never replaced.
- There are no npm dependencies.

## Settings

| Variable | Use |
|---|---|
| `TINYASR_HOME` | Folder for downloads (default `~/.cache/tinyasr`) |
| `TINYASR_THREADS` | Processor cores to use (default: half of them, at most 4) |

## Development

`npm test` runs everything. It is tested on Windows, macOS and Linux with Node 18, 22 and 24.

## Credits

[TinyASR](https://github.com/dkaraush/tinyasr) by Telegram (Apache 2.0), [Silero VAD](https://github.com/snakers4/silero-vad) (MIT), [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) training data (CC BY 3.0). Made by [Qasim Raza Malik](https://github.com/qasimrazamalik-coder). See [NOTICE](NOTICE).
