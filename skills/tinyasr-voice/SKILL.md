---
name: tinyasr-voice
description: Offline speech to text, translation and voices with Telegram's TinyASR. Use to transcribe audio, video, meetings or voice notes, make subtitles (SRT, VTT, two languages together), translate or interpret speech between English and Urdu, Hindi, Punjabi, Pashto and others, label speakers, speak text aloud, write Roman Urdu or Shahmukhi, or turn live microphone speech into text. 75 languages. Runs on the user's computer with no API key.
license: Apache-2.0
compatibility: Needs Node.js 18+, FFmpeg, and internet the first time each language is used. Optional extras need Python 3.10 to 3.13.
---

# TinyASR voice

`scripts/tinyasr.mjs` turns speech into text on this computer, and can translate it, label speakers and speak. Run it from this skill's folder, or give the script's full path. Put file paths in quotes.

```
node scripts/tinyasr.mjs "voice.ogg" --from ur                              text on screen
node scripts/tinyasr.mjs "talk.mp4" --from en --format srt                  subtitles beside the video
node scripts/tinyasr.mjs "call.m4a" --format json --out "folder"            text, timed lines and timed words
node scripts/tinyasr.mjs "voice.ogg" --from ur --to en                      offline translation (extra)
node scripts/tinyasr.mjs "talk.mp4" --from en --to ur --format srt --bilingual     both languages (extra)
node scripts/tinyasr.mjs "meeting.m4a" --from ur --speakers 3 --names "Ali,Sara,Omar"     who said what (extra)
node scripts/tinyasr.mjs --translate "text" --to pa                         translate text (extra)
node scripts/tinyasr.mjs --say "text" --from ur --out "folder"              save speech as WAV (extra)
node scripts/tinyasr.mjs --detect "voice.ogg"                               which language
node scripts/tinyasr.mjs --doctor                                           find out what is wrong
```

Any format FFmpeg can read works. Formats: `txt`, `srt`, `vtt`, `json`, `tsv`, `wav` (join with commas; `wav` speaks the result). Existing files are never replaced. `--help` shows everything.

If the `transcribe_audio` MCP tool and its companions are available, you can use them in place of the script.

## Language

- If the user said which language it is, pass `--from`. Names and codes both work. `--languages` lists the codes.
- **Urdu and Hindi sound alike**, so detection can mix them up. Pass `--from ur` or `--from hi`. If the user has usual languages, save them once: `--usual ur,en`.
- Other letters: `--script roman` (Urdu, Hindi, Punjabi) and `--script shahmukhi` (Punjabi as written in Pakistan). These are made by rules from the sounds, so check names.
- Names come out wrong? `--add-words "Abbottabad,Mandrochh"` listens for them from now on (write each name in the letters of the spoken language too). `--add-fix "primera=Primeura"` always corrects a spelling. `--settings` shows them, `--forget "word"` removes one. Only save what the user wants saved.
- Pashto (`ps`) needs the extra. Automatic detection does not know Pashto, so always pass `--from ps`. Expect about one wrong word in three: tell the user it gives the gist, not an exact record.
- One recording is read as one language. For a recording that switches language, cut it with FFmpeg and run each part with its own `--from`.
- Hindko, Sindhi, Nepali and Swahili speech are not supported. Say so. Do not use a similar language without telling the user.

## Translate or interpret

1. **By you, the better quality:** transcribe, then translate the text yourself. Translate meaning, keep names and numbers exact, and mark unclear parts `[unclear]`. Never fill gaps by guessing. For subtitles, translate only the text lines of the `.srt`, keep every number and time line, and save as `name.ur.srt` in UTF-8.
2. **Offline, private, no AI service:** `--to CODE`. It is better into English than from English, and weakest for Pashto. Tell the user it is a machine translation. It can pick a wrong word in short sentences, so never rely on it alone for medicine, legal or money matters. The model takes about 10 seconds to start, so give several files in one command.
3. **Conversation:** `--talk ur,en` listens on the microphone, and after each sentence shows it in the other language. Add `--voice` to speak it. It waits for the sentence to end, so do not call it simultaneous interpretation. Keep "I" as "I".

## The extras

`--setup-extras translate` (3 GB), `pashto`, `voices`, `speakers`, or `all`. Needs Python 3.10 to 3.13. Ask the user before a large download. Voices: English, Urdu, Hindi, Punjabi, Pashto. They are computer voices, so do not present them as a real person.

## Check the result

- The transcript can be wrong, mostly with names, numbers, noise and people talking over each other. Tell the user to check anything important, and always for medical, legal or money matters.
- Speaker labels are a guess from the sound of each voice. Give the number of people if you know it. Only use names the user gave you.
- "No speech found" means silence, music, or speech too unclear to use. Report that. Do not make up a transcript.
- Only transcribe recordings the user has a right to use. Do not start `--live` or `--talk` unless the user asked for the microphone.

## If it fails

Run `--doctor`. The message says what to do. FFmpeg: `winget install Gyan.FFmpeg` (Windows), `brew install ffmpeg` (macOS), `sudo apt install ffmpeg` (Linux). Everything downloads once, to `~/.cache/tinyasr`. Set `TINYASR_HOME` to use another folder.
