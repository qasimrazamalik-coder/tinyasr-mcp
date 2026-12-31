---
name: tinyasr-voice
description: Offline speech to text with Telegram's TinyASR. Use to transcribe audio, video, meetings or voice notes, make subtitles for a video (SRT, VTT), detect the spoken language, turn live microphone speech into text, or do translation and interpretation of speech, in 75 languages including Urdu, Hindi, Punjabi, Arabic and English. Runs on the user's computer with no API key.
license: Apache-2.0
compatibility: Needs Node.js 18+, FFmpeg, and internet the first time each language is used.
---

# TinyASR voice

`scripts/tinyasr.mjs` turns speech into text on this computer. TinyASR writes the language that was **spoken**. It does not translate: you do that, from the transcript.

Run it from this skill's folder, or give the script's full path. Put file paths in quotes.

```
node scripts/tinyasr.mjs "voice.ogg" --lang ur                     text on screen
node scripts/tinyasr.mjs "talk.mp4" --lang en --format srt         subtitles beside the video
node scripts/tinyasr.mjs "call.m4a" --format json --out "folder"   text, timed lines and timed words
node scripts/tinyasr.mjs --detect "voice.ogg"                      which language
node scripts/tinyasr.mjs --live --lang ur                          microphone, one sentence per line
node scripts/tinyasr.mjs --doctor                                  find out what is wrong
```

Any format FFmpeg can read works. Formats: `txt`, `srt`, `vtt`, `json`, `tsv` (join with commas). `--words "Abbottabad, Qasim"` helps with names. Existing files are never replaced.

If the `transcribe_audio` MCP tool is available, you can use it in place of the script.

## Language

- If the user said which language it is, pass `--lang`. Names and codes both work. `--languages` lists the codes.
- **Urdu and Hindi sound alike**, so detection can mix them up. Pass `--lang ur` for Urdu script or `--lang hi` for Hindi script. If you do not know which the user wants, use their own language as the clue.
- Punjabi is written in Gurmukhi script. For Shahmukhi, convert the text yourself and say so.
- One recording is read as one language. English words inside other languages are usually kept. For a recording that switches language, cut it with FFmpeg and run each part with its own `--lang`.
- Pashto, Hindko, Sindhi, Nepali and Swahili are not supported. Say so. Do not use a similar language without telling the user.

## Translate or interpret

1. **Translate a recording:** transcribe it, then translate the text. Translate meaning, keep names and numbers exact, and mark unclear parts `[unclear]`. Never fill gaps by guessing.
2. **Translated subtitles:** make the `.srt`, then translate only the text lines. Keep every number and time line, and the same number of captions. Save as `name.ur.srt`, in UTF-8.
3. **Interpret a conversation:** for each voice note, transcribe with that speaker's language and give the translation for the other person. Keep "I" as "I". `--live` prints sentences as people speak, but the translation still waits for you, so do not call it simultaneous interpretation.

## Check the result

- The transcript can be wrong, mostly with names, numbers, noise and people talking over each other. Tell the user to check anything important, and always for medical, legal or money matters.
- It does not say who is speaking. Do not invent speaker names.
- "No speech found" means silence, music, or speech too unclear to use. Report that. Do not make up a transcript.
- Only transcribe recordings the user has a right to use. Do not start `--live` unless the user asked for the microphone.

## If it fails

Run `--doctor`. The message says what to do. FFmpeg: `winget install Gyan.FFmpeg` (Windows), `brew install ffmpeg` (macOS), `sudo apt install ffmpeg` (Linux). Languages are about 30 to 40 MB each and download once, to `~/.cache/tinyasr`. Set `TINYASR_HOME` to use another folder.
