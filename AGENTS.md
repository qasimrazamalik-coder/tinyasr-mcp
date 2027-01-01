# For AI agents

This repo gives you offline speech to text, translation and voices. Read `skills/tinyasr-voice/SKILL.md` and follow it.

Quick use: `node skills/tinyasr-voice/scripts/tinyasr.mjs "FILE" --from CODE`

Working on the code: the base has no dependencies, and it should stay that way. Anything that needs Python belongs in `extras.py`, which is optional. Run `npm test` before you finish, and `npm run test:extras` after changing the extras (it downloads about 4 GB). Every download is pinned by SHA-256: the engine at the top of `tinyasr.mjs`, the extras in `models.json`.
