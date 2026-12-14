# Sproto-Fighter audio overhaul — report

Branch `claude/audio-immersive-sound-29130c` (worktree `.claude/worktrees/audio-immersive-sound-29130c`), not pushed or merged.

## Added (counts)
- Manifest: 231 sounds (existing 51, new 172, synth 8); 223 playable ids in `src/soundCatalog.ts`, 108 still `planned` (no file yet; they fall back to today's sounds).
- Delivered files (all 48 kHz MP3, new folders only):
  - 12 ambience loops: 8 zone beds + 4 weather beds (rain, storm, snow wind, night insects).
  - 9 intensity layers (8 zones + boss), percussion only, bar-locked to the existing beds.
  - 7 stingers: victory, defeat, round win, versus, chapter clear, boss intro, boss defeated.
  - 1 recorded story-map loop (28 bars).
  - 17 announcer lines.
  - 21 combat/special SFX: light/medium/heavy impacts ×2, counter hit, chip, combo tick, KO slow-mo boom, KO impact, meter pip/full, relay ready, assist enter/exit, fire/electric activate+impact, water activate.
- Existing music in `public/audio/music/` untouched (files and JSON metadata).

## Architecture changes
- Engine (`src/audio.ts`): buses music / ambience / sfx / ui / voice with scene, voice and impact ducks and a low-pass; scoped clip catalog with decode limits and eviction; variants, pitch/gain jitter, instance and bus limits; bar-synced layers via `bedClock()`; zone ambience, crowd, weather; recorded story loop; tab-hidden suspend. Fallback chain: catalog clip → fallback id → synth-only voice → legacy name → silence.
- Pure music director (`src/musicDirector.ts`): menu, story map, versus, fight, final round (only 1–1 in best-of-3), low health, KO timeline, round end, victory/defeat/draw, carry, boss intro/phases/defeated; one stinger queue so stingers never overlap. Track/bed always equal `fightMusicCue` (tested over all 864 inputs).
- Combat events (`SoundTracker.collectEvents`, `collect()` byte-identical): swing/impact split, block-only on blocks, throw catch + slam, body fall, special and projectile families for all 255 fighters, rollback age guard.
- Announcer (`src/announcer.ts`), story boss sounds (`src/bossSounds.ts`), UI cues as DOM events (`src/uiSounds.ts`).
- Integration in `src/main.ts`: `updateAudio` builds an `AudioSnapshot` each frame and calls `audio.direct(director.update(...))`; `collectEvents` replaces `collect()`; `vo_fight` replaces the round-start chirp; announcer and boss trackers; confirmed-only online KO; UI cue listener; pause, match-found, connection-lost, result and reward cues; hidden-tab suspend; retain callout on the voice bus.

## Budget rules (old → new)
- `scripts/dist-content-check.mjs` `DIST_BUDGET_MB`: 700 → 710 (main measured 694.6 MB; new audio 7.4 MB of files so far; release dist measured 702.3 MB with `npm run build:release`, under the new 710 MB limit).
- New per-scene decoded-clip ceilings in audio-smoke: boot ≤ 8 MB, fight ≤ 52 MB, boss ≤ 64 MB, story map ≤ 34 MB.
- dist check now requires every non-planned catalog file.

## Tests
{TESTS}

## Credits
Ledger `sproto-fighter`: 3,185 of 11,285 spent.

## Left undone
- Generation paused at the ElevenLabs daily limit (account-wide 429). Waiting, uncharged: 71 SFX/UI/crowd nodes, 19 special nodes, 20 zone-pack nodes; 33 projectile/boss prompts have no nodes yet.
{UNDONE}

## story-music-carry
Main already has it: `f7343334` squash-merged as `4d4ac4bf` (#67); #74 (`0e9af196`) moved it to `fightSongs.sameArea()`. Evidence: `src/audio.ts` carryFight, `src/storyMode.ts`, `src/main.ts`, `tests/audio-events.test.ts`, `tests/fight-song.test.ts`. The branch was not touched.

## Hub copy
metaverse-hub `npm run fetch:sproto-fighter` (`scripts/fetch-game-web.mjs`) downloads the latest green `web-build` CI artifact (release `dist/`) into `apps/hub/public/play/sproto-fighter/`. The hub gets this work only after merge + CI build + re-fetch. The hub server bundle is unaffected (no sim changes).
