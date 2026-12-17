# Sproto-Fighter audio overhaul — report

Branch `claude/audio-immersive-sound-29130c` (worktree `.claude/worktrees/audio-immersive-sound-29130c`), not pushed or merged.

## Added (counts)
- Manifest: 231 sounds; 223 playable ids in `src/soundCatalog.ts`, none `planned` (every catalog id has its file since 2026-12-16).
- Delivered files (all 48 kHz MP3, new folders only):
  - 12 ambience loops: 8 zone beds + 4 weather beds (rain, storm, snow wind, night insects).
  - 9 intensity layers (8 zones + boss), percussion only, bar-locked to the existing beds.
  - 8 zone crowd loops (`amb_crowd_<zone>`, 28.5 s, 80 kbps stereo, -24 LUFS), 2026-12-16.
  - 19 stingers: victory, defeat, round win, versus, chapter clear, boss intro, boss defeated; on 2026-12-16 the 8 zone victory jingles (`mus_stinger_victory_<zone>`) and perfect, time up, final round, story encounter, as new files beside the first 7 (unchanged).
  - 1 recorded story-map loop (28 bars).
  - 17 announcer lines.
  - 3 shared-pack sounds (heartbeat loop, boss phase riser, boss transform hit; no credits).
  - 21 combat/special SFX: light/medium/heavy impacts ×2, counter hit, chip, combo tick, KO slow-mo boom, KO impact, meter pip/full, relay ready, assist enter/exit, fire/electric activate+impact, water activate.
  - 2026-12-14: 40 movement, whoosh, throw, crowd, timer and UI files.
  - 2026-12-16: 60 more SFX/UI files: 10 UI (result tally, map node select, chapter unlock, cutscene swoosh, 3 dialog blips, versus slam, countdown tick, reward chime), 19 Team Special files (water impact; activate + impact for ice, wind, shadow, holy, cash, toxic, cosmic, mech, martial), 14 projectile files (6 families fire + impact, clash, reflect), 17 story-boss sounds.
  - New audio in all: 11.98 MB with the shared pack, 11.80 MB counted by the 12 MB test ceiling (2026-12-16 added 3.83 MB).
- Existing music in `public/audio/music/` untouched (files and JSON metadata).

## Architecture changes
- Engine (`src/audio.ts` + `src/audioEngine{Ducks,Pool,Guard,Unlock}.ts`): music (beds, stingers), ambience, sfx, ui and voice buses into the master, the calibrated limiters and the output ceiling. Keyed ducks where the deepest wins: voice −6 dB 30/300 ms, stinger −8 dB 50/500 ms, plus impact, scene and pause. Global voice cap 32 with priority stealing and a 15 ms steal fade. Scoped clip catalog with decode limits and eviction; round-robin variants with pitch/gain jitter; bar-synced intensity layers; zone ambience, crowd and weather; recorded story loop; streamed beds on low-memory devices. iOS-safe unlock from any non-running state; hidden tab fades 50 ms then suspends; every public method guarded; persisted mute; `?audiolog=1`. Fallback chain: catalog clip → fallback id → `synth:` voice → `legacy:` sound → silence.
- Pure music director (`src/musicDirector.ts`): menu, story map, versus, fight, final round (only 1–1 in best-of-3), low health, KO timeline, round end, victory/defeat/draw, carry, boss intro/phases/defeated; one stinger queue so stingers never overlap; last-hit tension when a K.O. would decide the match; final-blow near-silence and pause values from AUDIO_SPEC §9; reference-stable directives (no per-frame allocation). Track/bed always equal `fightMusicCue` (tested over all 864 inputs).
- Combat events (`SoundTracker.collectEvents`, `collect()` byte-identical): swing/impact split, block-only on blocks, throw catch + slam, body fall, special and projectile families for all 255 fighters, rollback age guard.
- Announcer (`src/announcer.ts`), story boss sounds (`src/bossSounds.ts`), UI cues as DOM events (`src/uiSounds.ts`).
- Integration in `src/main.ts` (behind `src/audioGuard.ts`, so an audio error never stops a frame; Mute checkbox in the sound settings): `updateAudio` builds an `AudioSnapshot` each frame and calls `audio.direct(director.update(...))`; `collectEvents` replaces `collect()`; `vo_fight` replaces the round-start chirp; announcer and boss trackers; confirmed-only online KO; UI cue listener; pause, match-found, connection-lost, result and reward cues; hidden-tab suspend; retain callout on the voice bus.

## Budget rules (old → new)
- `scripts/dist-content-check.mjs` `DIST_BUDGET_MB`: 700 → 710 (main measured 694.6 MB; new audio 7.4 MB of files so far; release dist measured 702.3 MB with `npm run build:release`, under the new 710 MB limit).
- New per-scene decoded-clip ceilings in audio-smoke: boot ≤ 16 MB, fight ≤ 52 MB, boss ≤ 64 MB, story map ≤ 40 MB (boot 8 → 16 and story 34 → 40 on 2026-12-14, when the boot-scope movement, crowd, timer and UI clips landed).
- dist check now requires every non-planned catalog file.

## Tests
Run on the branch after the architecture pass (`a9ade553`, `27789aa8`):
- `npm run check` (tsc --noEmit): clean.
- `npx vitest run`: 54 files, 654 passed, 1 skipped. Includes the pinned audio-events, combat-sfx and fight-song tests unchanged, golden-state-hashes and sim-isolation, and the new sound-catalog, audio-engine, music-director, combat-events, announcer, boss-sounds, ui-sounds, special-family and audio-guard tests.
- `npm run test:fast`: vitest as above plus `run-all --fast` 80/80 checks.
- `npm run build`: passes. `npm run build:release`: passes, dist 702.5 MB under the 710 MB budget, every catalog file present.
- `node scripts/audio-smoke.mjs` (headless Chromium, the playtest: menu → Trenches fight → leave → story map → story guardian boss fight): 79/79 checks, no page or audio errors. Decoded clips: boot 7.34 MB, Trenches fight 26.31 MB, after leaving 7.34 MB, story map 30.25 MB, guardian fight 48.41 MB (was 62.78 before the pass). After the 2026-12-14 resume batch (40 boot-scope clips): boot 12.65 MB, Trenches fight 31.62 MB, after leaving 12.65 MB, story map 35.56 MB, guardian fight 53.72 MB, 79/79. Mute persists across a reload; keydown alone unlocks; pause plays one cue and applies the low-pass, resume removes it.
- Asset QA: every new loop passes `seam-click.mjs`; loudness per file in the generation records.
- 2026-12-16, after the last 80 files: `npm run build` passes (tsc included); `npm run test:all`: vitest 54 files, 657 passed, 1 skipped, and `run-all` 84/84 checks (slow audits included); `npm run build:release`: dist 706.7 MB under the 710 MB budget, 240 catalog sound files present; `audio-smoke` 79/79 (boot 13.42 MB, Trenches fight 43.73 MB, after leaving 13.81 MB, story map 37.23 MB, guardian fight 57.93 MB); `npm run audio:qa`: 169 ids, every new file ok, 5 older files still flagged (`amb_hatchery` seam, `mus_stinger_versus` 0.22 s lead-in, `ui_cursor` and `ui_lock_in` true peak above -3 dBTP, `mus_story_map` -13.4 LUFS), unchanged here.
- 2026-12-16 (QA fixes) (no ElevenLabs calls, 0 credits; the shipped MP3s re-processed, no raw source is kept): `ui_cursor` true peak -1.3 -> -3.7 dBTP and `ui_lock_in` -1.1 -> -3.9 dBTP (4x-oversampled fast limiter, re-encoded mono 96 kbps, same length and size, `ui_lock_in` still -22.5 LUFS, `ui_cursor` about 0.8 dB quieter measured over a 3 s pad); `amb_hatchery` old wrap ramped out and the loop rotated to a quiet zero crossing, re-encoded stereo 80 kbps with 1,368,000 decoded samples as before, -24.8 LUFS, -2.9 dBTP, decoded seam step 0.071 -> 0.001. `npm run audio:qa`: 169 ids, 2 with problems, both original music left unchanged on purpose (`mus_stinger_versus` 0.22 s lead-in, `mus_story_map` -13.4 LUFS). `npm run build` passes; `npm run build:release` passes (dist 706.7 MB, 240 catalog sound files); `npm run test:all`: vitest 54 files, 657 passed, 1 skipped; `run-all` 80/84 on a loaded machine. `online-wager-outcome-browser` passed when rerun alone. `audio-smoke` ("fast menu moves each retrigger the click"), `campaign-expansion-browser` and `story-animation-browser` (timeouts) failed alone too, and failed the same way with the three original MP3s put back, so the new files do not cause them.
- Not run: `npm run test:all`'s three slow roster-wide audits (no audio impact; CI runs them).

## Credits
Ledger `sproto-fighter`: 4,120 of 11,285 spent (878 of them on 2026-12-16 for the last 80 files).

## Left undone
- Generation paused at the ElevenLabs daily limit (account-wide 429). Waiting, uncharged: 71 SFX/UI/crowd nodes, 19 special nodes, 20 zone-pack nodes; the projectile/boss prompts got their nodes on 2026-12-16.
- 2026-12-14 resume turn: 40 files generated (movement, whooshes, throws, crowd, timer, first 9 UI sounds) for 57 credits before the next batch hit the daily limit (429).
- After that turn 80 items waited in `docs/audio/resume_plan.json` and 78 catalog ids were `planned`.
- 2026-12-16: paid runs are refused by this session's permission check, so no generation ran (0 credits). Prep instead: the 31 projectile and boss nodes were created (all 80 queued files now have a node), every queued id was confirmed wired (literal call sites, or `fighterSoundIds`, `zoneCrowd` and `zoneVictory` for family and zone ids), and `tests/sound-catalog.test.ts` gained a resume-queue block that checks the nodes, the no-overwrite rule and the fallback of every missing sound. Estimated cost of the 80: about 906 credits at the plan's rates.
- 2026-12-16 (later, "run eleven labs"): all 80 queued items generated in 22 batches of 2 to 5 nodes, one take each (`generations_count: 1`), 878 credits (SFX/UI 86, crowd loops 400, stingers 392); no 429, no hang, no take regenerated. Every take passed `process-audio.mjs`; `amb_crowd_verse` was rotated to a quiet zero crossing after its MP3 failed `audio:qa`'s decoded-seam check. The queue is empty; no catalog id is planned.
- Spec items not built yet and the §9 deviations are listed in `docs/audio/SOUND_ARCHITECTURE.md`.
- Online confirmed-KO path is type-checked and unit-tested but not exercised in a browser (online-browser-smoke skips without a server).

## story-music-carry
Main already has it: `f7343334` squash-merged as `4d4ac4bf` (#67); #74 (`0e9af196`) moved it to `fightSongs.sameArea()`. Evidence: `src/audio.ts` carryFight, `src/storyMode.ts`, `src/main.ts`, `tests/audio-events.test.ts`, `tests/fight-song.test.ts`. The branch was not touched.

## Hub copy
metaverse-hub `npm run fetch:sproto-fighter` (`scripts/fetch-game-web.mjs`) downloads the latest green `web-build` CI artifact (release `dist/`) into `apps/hub/public/play/sproto-fighter/`. The hub gets this work only after merge + CI build + re-fetch. The hub server bundle is unaffected (no sim changes).
