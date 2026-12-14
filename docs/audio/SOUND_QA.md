# Sound QA audit (2026-12-14)

Step A of the audio overhaul (`~/games/audio-overhaul/SESSION_BRIEF.md`). Three read-only audits of
`main` at `3ec67bce`, merged here. This document feeds [SOUND_ARCHITECTURE.md](SOUND_ARCHITECTURE.md)
and [SOUND_MAP.md](SOUND_MAP.md).

## Summary

**What exists**
- `src/audio.ts` (`createAudio`): one 48 kHz AudioContext, unlocked on the first key/click/pad press.
  Effects go `sfx gain → effects compressor (-10 dB, 8:1) → master → output limiter (-1 dB, 20:1)`.
  The recorded menu and fight loops connect straight to `master` with their own gain nodes; there is
  no single music bus to duck, and no ui, voice or ambience bus.
- 23 sound names (`src/audioEvents.ts`), each with a synth voice (`SOUND_VOICES`) and, for 20 of them,
  a recorded clip (`src/combatSfx.ts`, 41 MP3 files in `public/audio/sfx/combat`, 44.1 kHz stereo 128 kbps,
  all generated earlier with ElevenLabs: see `manifest.csv`). 12 shared clips load at boot; 27 per-fighter
  special clips load when that fighter is picked.
- Music: 8 recorded zone loops (125 BPM, Trenches 128 BPM, 160–192 bars, −11.9 to −12.6 LUFS) and the
  menu theme. Every one of the 121 arenas maps to one of the 8 zones. **Kept unchanged.**
- Synthesised sounds players hear: round start, win, lose, and the whole story-map music loop.
- `SoundTracker.collect` (render side, once per drawn frame) diffs sim state and effects into sounds.
  The sim emits no events, so this diff is the only hook. Rollback guard: effect birth-frame keys, a
  3-frame age limit and a 30 ms per-sound dedupe.

**What is missing or broken** (details below)
- Whiffs sound like hits: every attack clip contains its own impact, so swings, blocks and hits share one clip.
- A throw plays four clips; every knockdown body-fall plays the medium-punch clip.
- Round start plays ~2.1 s before FIGHT!, the 3-2-1-FIGHT countdown is silent, time-up with even health is silent.
- No announcer, no K.O./Perfect/Time call, no versus, lock-in, random, pause, match-found or result sounds.
- 228 of 255 fighters share one special clip (`atk_special_01`).
- No ambience, no footsteps, jump or landing sounds, no low-health or low-timer cues, no final-round or boss music dynamics.
- Story boss fights (Mega Artchick, Nick & Dragon, Juicy Mecha, Giant Morelight, Morelight Mecha, VMU) are silent apart from K.O. and win.
- No instance limits or priorities, no pitch/gain variation, no tab-hidden handling. Michael's `retain.wav`
  plays through an `HTMLAudioElement` and ignores the volume sliders.
- Asset QA: `special_yoyo_round_trip` peaks at +0.4 dBTP, `special_halloween_2008_harvest_moon` at 0.0 dBTP;
  9 files start with >20 ms of silence (worst 218 ms); specials spread over ~15 dB of loudness.

**Budgets**
- Release `dist/` budget: **700 MB** (`scripts/dist-content-check.mjs:122`, `DIST_BUDGET_MB`); main measures
  **694.6 MB** (CI run 48146629806), so 5.4 MB are free. Everything in `dist/` counts. No other budget covers audio.
- `tests/combat-sfx.test.ts` pins the combat SFX folder contents and `ui_select.mp3` < 20 KB;
  `scripts/audio-smoke.mjs` limits decoded fight music to 2 beds during a fight.

**Story music carry.** `main` already keeps the zone's fight song playing between story fights in the same
zone. `f7343334` ("Keep the zone's fight song playing between story fights") was squash-merged as `4d4ac4bf`
(#67): `carryFight` in `fightMusicCue` (`src/audio.ts`), `story.musicCarry` in `src/storyMode.ts`, tests in
`tests/audio-events.test.ts` and `tests/fight-song.test.ts`. PR #74 later switched the check to `fightSongs.sameArea()`.

**Hub copy.** metaverse-hub's `npm run fetch:sproto-fighter` downloads the latest green `web-build` CI artifact
(the release `dist/`) into `apps/hub/public/play/sproto-fighter/`. The sim bundle refresh in AGENTS.md is
separate and not needed for audio-only changes.

**Arcade mini-games** (`public/arcade/`): standalone plain-JS builds with one oscillator `sound()` helper each,
not linked from the game. Out of scope for this pass.

---

## Part 1 — Existing audio code, files and budgets

Worktree: `/Users/kenhiraoka/games/Sproto-Fighter/.claude/worktrees/audio-immersive-sound-29130c` (branch `claude/audio-immersive-sound-29130c`, base `3ec67bce`).
Read-only audit. The only file written is this report (plus raw measurements in `sfx-measure.jsonl` and `ci.log` beside it).

Audio code is spread over four modules:

| File | Lines | Role |
|---|---|---|
| `src/audio.ts` | 774 | Engine: context, buses, volume, synth voices, recorded music player, clip player |
| `src/audioEvents.ts` | 149 | `SOUND_NAMES` (the 23 sound ids), `SoundTracker` (combat state to sound cues), `panFor` |
| `src/combatSfx.ts` | 105 | Maps sound ids and fighter ids to MP3 files in `public/audio/sfx/combat/` |
| `src/characterVoice.ts` | 16 | One `HTMLAudioElement` voice callout (`retain.wav`), outside Web Audio |
| `src/fightSong.ts` | 69 | Pause-menu fight-song pick (which bed plays on a stage) |

The simulation never imports any of them. `audio.ts` says so in its header (`src/audio.ts:1-8`), and the fact matters for the hub (see section 6).

---

### 1. `src/audio.ts` in detail

#### 1.1 Public API (exports)

Types:
- `MusicTrack = 'menu' | 'fight' | 'story'` (`:12`)
- `FightBed = 'synth' | 'trenches' | 'yacht' | 'city' | 'castle' | 'verse' | 'bar' | 'ranch' | 'hatchery'` (`:14`). `RecordedBed = Exclude<FightBed,'synth'>` (`:15`)
- `Volume { master; sfx; music }` (`:16`)
- `PlayOptions { volume?; pan?; delay?; fighterId? }` (`:17`)
- `FightBedSpec { path; loopSeconds; encoderDelaySamples; sampleRate; gain }` (`:145`)
- `MusicCueInput { feedbackHold; selectionOpen; storyOpen; fightOver; bed; carryFight? }` (`:217`)
- `GameAudio = ReturnType<typeof createAudio>` (`:774`)

Constants:
- Loop lengths: `TRENCHES_LOOP_SECONDS = 360` (`:20`); `CITY_LOOP_SECONDS = 368.64` (`:26`); `YACHT_/RANCH_/CASTLE_/VERSE_/HATCHERY_LOOP_SECONDS = CITY_LOOP_SECONDS` (`:28-36`); `BAR_LOOP_SECONDS = 307.2` (`:38`); `GROOVE_LOOP_SECONDS = 61.44` (unused, `:40`); `MENU_LOOP_SECONDS = 57.6` (`:88`)
- Encoder delay and rate: `TRENCHES_ENCODER_DELAY_SAMPLES = 1105`, `TRENCHES_MUSIC_RATE = 48000` (`:22-23`); `GROOVE_ENCODER_DELAY_SAMPLES = 1105`, `GROOVE_MUSIC_RATE = 48000` (`:42-43`); `MENU_ENCODER_DELAY_SAMPLES = 1105`, `MENU_MUSIC_RATE = 48000` (`:90-91`)
- Paths: `TRENCHES_MUSIC_PATH` (`:24`), `MENU_MUSIC_PATH = 'audio/music/menu_theme_loop.mp3'` (`:92`), `UI_SELECT_PATH = 'audio/sfx/ui_select.mp3'` (`:93`)
- Trims: `YACHT_TRIM_DB = 0.4` / `YACHT_TRIM_GAIN` (`:45-46`), `HATCHERY_TRIM_DB = -0.5` / `HATCHERY_TRIM_GAIN` (`:48-49`)
- `SEAM_CROSSFADE_SECONDS = 0.008` (`:53`)
- Mix: `PREVIOUS_DEFAULT_VOLUME = {master:.8, sfx:.9, music:.45}` (`:56`), `DEFAULT_VOLUME = {master:.8, sfx:.7, music:.8}` (`:62`), `AUDIO_MIX_VERSION = 2` (`:64`), `AUDIO_SETTINGS_KEY = 'sproto-arena-audio'` (`:65`)
- Dynamics: `SFX_LIMIT = {threshold:-10, knee:30, ratio:8, attack:.003, release:.15}` (`:70`), `OUTPUT_LIMIT = {threshold:-1, knee:2, ratio:20, attack:.002, release:.05}` (`:75`)
- `FIGHT_BED_SPECS: Record<RecordedBed, FightBedSpec>` (`:153-162`)
- `SOUND_VOICES: Record<SoundName, Voice>` (synth voice per sound id, `:287-311`)
- `SONGS: Record<MusicTrack, Song>` (step-sequenced synth songs, `:316-329`)

Functions:
- `limitDb(inputDb, limit = SFX_LIMIT): number` (`:77`): static compressor curve, used by tests
- `readVolume(raw: string|null|undefined): Volume` (`:107`): parses the saved JSON with defaults and migrates the old mix
- `sampleLoopRegion(bufferLength, sampleRate, loopSeconds, encoderDelaySamples, nominalRate): {loopStart, loopEnd}` (`:129`)
- `menuLoopRegion(bufferLength, sampleRate)` (`:140`), `trenchesLoopRegion(bufferLength, sampleRate)` (`:142`)
- `fightBedForZone(zone: string): FightBed` (`:167`), `isRecordedBed(bed): bed is RecordedBed` (`:170`), `fightBedLoopRegion(bed, bufferLength, sampleRate)` (`:173`)
- `seamIsClick(jump, p95): boolean` (`:182`), `crossfadeChannel(channel, start, end, fade)` (`:189`), `softenLoopSeam(buffer, region): boolean` (`:196`)
- `fightMusicCue(input: MusicCueInput): { track: MusicTrack|null; bed: FightBed }` (`:231`)
- `createAudio(storage: Pick<Storage,'getItem'|'setItem'> | null = null)` (`:333`), which returns:
  - `unlock(): boolean` (`:520`)
  - `play(name: SoundName, options?: PlayOptions): void` (`:565`)
  - `music(next: MusicTrack | null): void` (`:704`)
  - `setVolume(next: Partial<Volume>): void` (`:750`)
  - `prepareFighters(fighterIds: readonly string[]): void` (`:747`)
  - `prepareBed(bed: FightBed | null): void` (`:738`)
  - `fightBed(next: FightBed): void` (that is `fightBedSet`, `:725`)
  - `volume(): Volume` (`:759`)
  - `status()` (`:761-771`): read-only QA state `{context, unlocked, track, played, lastSound, menuStarts, menuLoop, combatReady, combatClips, combatShared, combatSharedClips, fightBedLoaded, bedsHeld, fightBed, fightStarts, fightMusic, fightLoop}`. It is exposed as `window.neonRelay.audioStatus` (`src/main.ts:1519`) and is used by `scripts/audio-smoke.mjs`.

#### 1.2 AudioContext creation and resume

- `unlock()` (`:520-548`) creates the context lazily. It uses `window.AudioContext ?? window.webkitAudioContext` with `{ sampleRate: 48000 }` (`GROOVE_MUSIC_RATE`) so the 48 kHz loops are not resampled at the wrap. If that throws it falls back to the default rate (`:526-527`).
- If `ctx.state === 'suspended'` it calls `ctx.resume()`, then `decodeReady()` (`:542-543`), then restarts the current track (`:544-546`). It returns `ctx.state === 'running'`.
- The callers are `main.ts:150` (capture-phase `keydown` and `pointerdown` on window, every event) and `main.ts:943` (any gamepad button or direction, every poll). A gamepad press cannot unlock the context in browsers, so `hintControllerAudio()` (`main.ts:252-255`) shows a "Sound is off" toast once.
- There is one context per page. It is never closed or suspended.
- `play()` returns early unless `ctx.state === 'running'` (`:566`), so sounds asked for before the unlock are dropped.

#### 1.3 Bus and gain graph

Built in `unlock()` (`:528-540`):

```
sfx (GainNode = volume.sfx) ──> sfxLimiter (DynamicsCompressor SFX_LIMIT: -10 dB, knee 30, 8:1, 3 ms / 150 ms) ──┐
musicBus (GainNode = volume.music * 0.5)  [synth music only] ────────────────────────────────────────────────────┤
menu loop: source ─> menuGain (= volume.music) ──────────────────────────────────────────────────────────────────┤
fight loop: source ─> fightFade (0→1 over 0.6 s) ─> fightLevel (= volume.music * bed trim) ──────────────────────┤
                                                                                                                  v
                                                     master (GainNode = volume.master) ─> ceiling (DynamicsCompressor OUTPUT_LIMIT: -1 dB, knee 2, 20:1, 2 ms / 50 ms) ─> destination
```

- There are three gain buses: `master`, `sfx` and `musicBus`. There is no `ui`, `ambience` or `voice` bus.
- The recorded music does not go through `musicBus`. The menu loop connects straight to `master` (`:685`), and so does the fight loop (`:636`). Each has its own gain node at `volume.music`, and `applyVolume()` (`:359-370`) updates them one by one. `musicBus` (gain `volume.music * .5`) carries only the synthesised songs. **No single node carries all music, so music cannot be ducked or filtered in one place.**
- UI clicks go into `sfx` (`playUi`, `:550-564`), through the effects limiter.
- Compression: an effects-only compressor (`SFX_LIMIT`, the old output limiter moved onto effects) plus an output "ceiling" compressor (`OUTPUT_LIMIT`). The spec's master limiter (-6 dB, 8:1) does not exist. The ceiling sits at -1 dB with 20:1.
- Volume changes use `setTargetAtTime` with time constants of 20 ms (master, sfx) and 50 ms (music) (`:361-369`).

#### 1.4 Volume settings and persistence

- localStorage key `'sproto-arena-audio'` (`AUDIO_SETTINGS_KEY`, `:65`). The value is JSON `{master, sfx, music, mix: 2}`, written by `setVolume()` (`:752`) and read once by `createAudio()` via `readVolume` (`:335`).
- Migration in `readVolume` (`:107-120`): a save without `mix >= 2` whose sfx and music still equal the previous defaults (.9 and .45) takes the new defaults (.7 and .8).
- UI: three range inputs `#volume-master`, `#volume-sfx` and `#volume-music` (`main.ts:201-213`). There is no mute toggle: a slider at 0 mutes, and `play()` skips when `master*sfx <= 0` (`:566`).
- The default mix makes music +5 dB louder than the old mix and effects -2.2 dB quieter (comment at `:57-61`, test at `tests/audio-events.test.ts:133`).

#### 1.5 Music selection per stage or zone, looping, crossfades

- Zone to bed: `ZONE_BEDS` (`:166`) maps `trenches→trenches, yacht→yacht, circuit→city, throne→castle, verse→verse, bar→bar, ranch→ranch, hatchery→hatchery`, and anything else to `'synth'`. All 8 zones in `STAGE_ZONES` (`src/stageGroups.ts:5-10`) have a recorded bed. Every stage resolves to a zone through `stageZone()` (`stageGroups.ts:12-19`). The synth fight loop therefore plays only when a file fails to load or decode.
- Pause-menu override: `createFightSongChoice()` (`src/fightSong.ts:36`). `bedFor(stage)` returns the pick while the stage and zone stay the same, otherwise the zone bed.
- Track choice each frame: `fightMusicCue()` (`:231-239`). Priority order: `feedbackHold` gives null, `selectionOpen` gives menu, `carryFight` gives fight, `storyOpen` gives story, `fightOver` gives null, and otherwise fight. `main.ts:180-200` (`updateAudio`, called every frame from `frameTick` at `main.ts:1429`) calls `audio.fightBed(cue.bed)` and then `audio.music(cue.track)`.
- Music files and their specs (`FIGHT_BED_SPECS`, `:153-162`) are listed in this table.

  | Bed | File | Loop (s) | BPM / bars | Trim gain | Size | Meta LUFS / TP (from JSON) |
  |---|---|---|---|---|---|---|
  | menu | menu_theme_loop.mp3 | 57.6 | 125 / 30 | 1 | 1.38 MB | not in JSON |
  | trenches | trenches_fight_loop_6min.mp3 | 360 | 128 / 192 | 1 | 8.64 MB | -12.3 / -1.2 |
  | city (circuit) | city_house_loop_6min.mp3 | 368.64 | 125 / 192 | 1 | 8.85 MB | -12.3 / -1.4 |
  | yacht | yacht_groove_loop_6min.mp3 | 368.64 | 125 / 192 | +0.4 dB (1.047) | 8.85 MB | -12.6 / -0.9 |
  | castle (throne) | castle_vampire_loop_6min.mp3 | 368.64 | 125 / 192 | 1 | 8.85 MB | -12.4 / -1.3 |
  | verse | verse_alien_loop_6min.mp3 | 368.64 | 125 / 192 | 1 | 8.85 MB | -12.4 / -1.2 |
  | bar | bar_rock_loop_5min.mp3 | 307.2 | 125 / 160 | 1 | 7.37 MB | -12.3 / -1.3 |
  | ranch | ranch_country_loop_6min.mp3 | 368.64 | 125 / 192 | 1 | 8.85 MB | -12.4 / -1.4 |
  | hatchery | hatchery_alien_loop_6min.mp3 | 368.64 | 125 / 192 | -0.5 dB (0.944) | 8.85 MB | -11.9 / -1.0 |

  All are 48 kHz stereo MP3 at 192 kbps. Each long file decodes to 118 to 142 MB of float PCM (`decoded_pcm_bytes` in the JSON). `music_manifest.json` describes only `menu_theme_loop` (57.6 s, 30 bars, 1105-sample delay) and `ui_select` (0.267 s, "soft bassy UI click").
- Looping: each track decodes to an `AudioBufferSourceNode` with `loop = true`, `loopStart` and `loopEnd` (`startMenuSample` `:674-688`, `startFightSample` `:619-639`). `sampleLoopRegion` (`:129-138`) handles the encoder delay. If the decoded buffer is at least `delay` samples longer than the loop, the head (1105 samples at 48 kHz) is skipped. Otherwise the loop starts at 0 and the tail is cut. Chrome drops the priming, so in practice `loopStart = 0`.
- Seam repair: on the first play of each bed, `softenLoopSeam` (`:196-215`) checks the wrap jump against the p95 of the last 2000 sample-to-sample deltas (`seamIsClick`: jump > 0.02 and > 2.5×p95). If the wrap clicks, it ramps the last 8 ms to meet the first sample. The JSONs say no shipped bed needs it.
- Fades and crossfades: the fight bed fades in linearly over 0.6 s (`FIGHT_FADE`, `:51`, applied at `:633-634`) and fades out over 0.6 s (`stopFightSample`, `:606-617`). The menu has no fade-in, only a 0.45 s fade-out (`MENU_FADE_OUT`, `:97`, `stopMenuSample` `:661-672`). A track or bed change runs the outgoing fade-out and the incoming fade-in at the same moment (`music()` `:704-723`, `fightBedSet` `:725-736`), which gives a de-facto 0.6 s crossfade. Nothing is quantised to the beat or bar, although every JSON has bpm, beats per bar and bars.
- Loading:
  - `requestSamples()` (`:371-391`) runs at `createAudio()` in a browser (`:755`). It fetches the menu theme and the click, and all shared combat clips (`sharedClipPaths()`).
  - The filter for "short beds" (`:374`) excludes every bed in `LONG_FIGHT_BEDS`, which holds all 8 (`:164`). That code path is dead, and no fight bed downloads at boot. `audio-smoke` asserts `bedsHeld === 0`.
  - `prepareBed(bed)` (`:738-745`) downloads the selected match's bed alongside its art. A bed that failed earlier gets a retry.
  - Only the selected bed's PCM is kept. `releaseIdleLongBeds()` (`:437-446`) drops the bytes and PCM of the other long beds.
  - The decode order is in `decodeReady()` (`:447-503`): menu, click, urgent beds, combat clips, then the selected long bed.
- Synth fallback music: `startMusic()` (`:646-660`) is a `setInterval(60 ms)` look-ahead scheduler (250 ms horizon) that plays `SONGS[track]` through `musicBus`. It is the fallback for menu (only if `menuFailed`), for fight (if the bed is `'synth'` or failed), and it is **always** what plays for `story` (the story map has no recorded bed).
- Asset base: `assetUrl()` (`:241-244`) prefixes the content of `<meta name="sproto-asset-base">` (`index.html:4` sets `%BASE_URL%`, and the Vite `base` is `'./'`), so paths work under `/play/sproto-fighter/`.

#### 1.6 Synthesised sounds (everything generated in code)

The building blocks are `tone()` (oscillator with an exponential pitch slide and a percussive envelope, `:249-259`), `noise()` (a seeded 1 s noise buffer through a swept biquad, `:262-280`) and `notes()` (an arpeggio, `:281-282`).

`SOUND_VOICES` (`:287-311`) has one synth voice for each of the 23 `SoundName`s:

| Sound | Synth recipe | Recorded clip exists? |
|---|---|---|
| hitLight / hitMedium / hitHeavy / hitSpecial | bandpass/lowpass noise + sine/triangle/square/saw thump | yes (atk_light/medium/heavy/special) |
| block | square 940→700 Hz + highpass noise tick | yes |
| justDefend | two sine chimes, 1320 and 1980 Hz | yes |
| throw | bandpass noise sweep + sine 130→55 thump | yes (atk_grab) |
| tech | two square chirps, 620→1240 Hz | yes |
| whooshLight / whooshMedium / whooshHeavy | bandpass noise sweeps | yes (share the atk_* hit files) |
| shot / shotImpact | saw 760→190 + noise / noise + sine | yes (atk_ranged) |
| ko | sine 120→28 + lowpass noise + saw | yes (ko_01) |
| dash | bandpass noise 500→3000 | yes |
| charge | sine arpeggio 880/1109/1319 | yes |
| teamSpecial | saw riser 200→1200 + noise | yes (atk_special + 27 per-fighter files) |
| **roundStart** | square two-note 440 to 660 | **no: synth only** |
| **win** | triangle arpeggio C5 E5 G5 C6 | **no: synth only** |
| **lose** | triangle descending G4 E4 C4 A3 | **no: synth only** |
| menuMove / menuConfirm / menuBack | square blips | recorded `ui_select.mp3` (one click for all three); synth only if the click fails |

Synth music, `SONGS` (`:316-329`): `menu` (92 BPM), `fight` (138 BPM, fallback only) and `story` (104 BPM, **always synth**). Each is a 32-step (2-bar) loop of bass, lead and hat.

Synth placeholders that a player hears today: **roundStart, win, lose, and the story-map music**. Everything else is recorded, with synth only as a load-failure fallback.

#### 1.7 Combat SFX loading and playback

- The mapping lives in `src/combatSfx.ts`, not in `manifest.csv`. The CSV is documentation and test input (it is excluded from dist). `SHARED` (`combatSfx.ts:19-37`) maps 17 sound names to 12 files. `FIGHTER_SPECIAL_FILES` (`:40-68`) maps 27 fighter ids to their own specials. `combatClip(name, fighterId)` (`:75-81`) returns `{path, gain}`, and `VAMP_SPECIAL_GAIN = +10 dB` (`:13`) is the only per-clip gain.
- Eager loading: `sharedClipPaths()` (12 files) are fetched at page load together with the menu theme (`audio.ts:390`) and decoded on unlock.
- Lazy loading: per-fighter specials are fetched by `prepareFighters()` (`audio.ts:747-749`), 300 ms after a pick settles (`main.ts:234`), at launch (`main.ts:425`) and online (`main.ts:1179`). A `teamSpecial` that is still loading plays the shared `atk_special_01` instead and starts the fetch (`audio.ts:575-580`).
- `play()` (`:565-597`):
  - UI names always retrigger (`playUi`).
  - A combat name with no `delay` that repeats within 30 ms is dropped (`:572`). This is per name, for example two fighters trading the same hit.
  - Clip level is `clamp(options.volume ?? 1, 0, 1.5) * clip.gain`.
  - A clip that has not decoded falls back to its synth voice (`:588-596`).
- Voice limits: none. There is no max-instances setting, per-bus cap, priority or steal. The 30 ms dedupe is the only guard.
- Pitch and gain variation: none. Every play has the same rate and gain. There is no round-robin, and every file is `_01` except `ko_02`, which is shipped in the repo but never played and is excluded from dist.
- Panning: `StereoPannerNode` with `pan = panFor(x)` = arena x mapped to ±0.8 (`audioEvents.ts:23`) for hits, whooshes and shots. Throw uses the attacker's x. `tech`, `ko`, `win` and `lose` use pan 0. The spec asks for ±0.6.

#### 1.8 Tab hidden (`visibilitychange`)

`audio.ts` does nothing on a hidden tab. `main.ts:917-921` pauses a local match and starts or stops the online "hidden clock" worker, but it never suspends the AudioContext or ducks master. Pausing does not stop music either: `fightMusicCue` has no pause input. **In a hidden tab the menu or fight loop keeps playing.** The `blur` handler at `main.ts:910` also only pauses.

#### 1.9 Director-like state

No director exists. The behaviour that comes closest:
- `fightMusicCue` (menu / fight / story / null). The track is null on the result screen (`fightOver`) and during the feedback hold, unless `carryFight` (a story fight in the same area) keeps the loop going through the result and the load.
- Round start: `audio.play('roundStart')` when `presentation.phase` moves to `'fight'` from intro, outro or result (`main.ts:195`). The phases are `'intro'|'fight'|'outro'|'result'` (`src/animationEvents.ts:11`).
- K.O.: `SoundTracker` emits `ko` when any fighter's hp first reaches 0, then `win` or `lose` 0.45 s after `winner` is set (`audioEvents.ts:142-147`). Music does not react to the K.O. The fight bed keeps playing until `phase === 'result'`, then fades over 0.6 s.
- There is no time-up sound, low-health state, boss music, ducking, stinger or intensity layer. Story bosses (`storyBoss.ts`) have no audio of their own.

---

### 2. `src/characterVoice.ts` and fighter voices

- `public/fighters/voices/` holds **one file**, `retain.wav` (29 KB, PCM s16le, **24 kHz mono**, 0.61 s, max -1.4 dBFS, mean -16.1 dB).
- `playRetainCallout()` (`src/characterVoice.ts:12-16`) lazily creates one `new Audio('<base>/fighters/voices/retain.wav')`, sets `volume = .9` and `currentTime = 0`, and calls `play()`, swallowing errors. The comment says it is a move callout only and that story lines are captions.
- Callers: fighter `michael` when a new `bolt` or `special` move starts. Locally that is checked after each sim step (`main.ts:1354`). Online it comes from the hub's `onEvent` move event (`main.ts:1133`).
- **It bypasses Web Audio entirely.** It ignores the master and effects sliders, any mute, the limiter and the unlock state. It is the only voice line in the game: there is no announcer ("Round 1", "Fight", "K.O.") and no other fighter barks. `scripts/michael-smoke.mjs:62` asserts that the WAV exists (RIFF, > 10 KB).

---

### 3. Call sites outside `audio.ts`

Imports: `main.ts:26` (`playRetainCallout`), `main.ts:45` (`createAudio, fightBedForZone, fightMusicCue`), `main.ts:47` (`SoundTracker`), `fightSong.ts:11` (`fightBedForZone, isRecordedBed, types`). No other `src/` file imports `audio.ts`, `audioEvents.ts` or `combatSfx.ts`.

| Site | Call | Game event |
|---|---|---|
| `main.ts:146` | `createAudio(storage)`, `new SoundTracker()` | boot (starts the menu, click and shared-clip downloads) |
| `main.ts:150` | `audio.unlock()` | every keydown and pointerdown (capture) |
| `main.ts:155` (`menuSound`) | `audio.play(name, {volume:.8})` | all menu UI below |
| `main.ts:159-163` | `menuSound('menuMove')` | `focusin` on button, select or input (keyboard or pad focus move) |
| `main.ts:164-170` | `menuSound('menuConfirm')` | `click` on a button (not when the same pointer press already focused it) |
| `main.ts:171-177` | `menuSound('menuMove')` | `change` on a select, checkbox or radio |
| `main.ts:178` | `menuSound('menuBack')` | custom `sproto-menu-ui` event, sent by `selectionMenu.ts:105` (`noteUi`: back or cancel in selection) and `storyMode.ts:369` (story modal cancel) |
| `main.ts:186-193` (`updateAudio`) | `fightBedForZone` / `fightSongs.bedFor`, `fightMusicCue`, `audio.fightBed`, `audio.music` | every frame (`frameTick`, `main.ts:1429`) |
| `main.ts:194` | `sounds.reset()` | not started or selection open |
| `main.ts:195` | `audio.play('roundStart')` | presentation phase moves into `fight` (each round) |
| `main.ts:199` | `audio.play(cue.name, cue)` for `sounds.collect(state, listener)` | combat events from the sim state (whoosh/attack, hit, block, just-defend, shot, throw, tech, dash, charge, team special, K.O., win/lose) |
| `main.ts:201-213` | `audio.volume()`, `audio.setVolume()`, plus `menuSound('menuMove')` throttled to 120 ms (not for the music slider) | settings sliders |
| `main.ts:234` | `audio.prepareFighters(ids)` | 300 ms after a roster pick settles |
| `main.ts:252-255` | `audio.status().context` | controller-only "Sound is off" hint |
| `main.ts:425` | `audio.prepareFighters(required)`, `audio.prepareBed(fightSongs.bedFor(stage))` | fight launch (art loading) |
| `main.ts:442, 447, 451, 453` | `audio.prepareBed(null)` | launch cancelled or art load failed |
| `main.ts:726` | `fightSongs.choose(...)`, then `updateAudio()` | pause-menu song pick |
| `main.ts:732` | `fightBedForZone(stageZone(...))` | highlights the current song in the pause menu |
| `main.ts:943` | `audio.unlock()` | gamepad input (cannot really unlock, see 1.2) |
| `main.ts:1133` | `playRetainCallout()` | online: michael starts bolt or special |
| `main.ts:1179` | `audio.prepareFighters(fighters)`, `audio.prepareBed(...)` | online match START |
| `main.ts:1354` | `playRetainCallout()` | local: michael starts bolt or special |
| `main.ts:1487` | `audio.play('charge')` | tutorial lesson cleared |
| `main.ts:1491` | `audio.play('win')` | tutorial complete |
| `main.ts:1519` | `audioStatus: audio.status` on `window.neonRelay` | QA hook |
| `fightSong.ts:23, 44` | `fightBedForZone`, `isRecordedBed` | song list and the bed for a stage |

How `SoundTracker.collect` (`audioEvents.ts:91-149`) turns state into sound:
- A fresh move start plays `whooshSound(move.id)`: light, low and airLight give whooshLight; medium, airMedium and launcher give whooshMedium; heavy, sweep and airHeavy give whooshHeavy; special gives teamSpecial (with fighterId). The clip contains the impact, so a later hit on the same move is skipped (`attackCovered`).
- grab without a throw gives `whooshLight`. bolt gives `shot` at the end of startup (`shotCovered` then skips its `shotImpact`).
- New effects map through `effectSound`:
  - `hit` gives a sound by hit stop (4, 6, 9 or 12 frames map to light, medium, heavy, special), or `shotImpact` for a ranged hit with freeze < 6.
  - `special` gives hitSpecial. `block` gives block, or justDefend when the colour is `#fff3ad`. `charge` gives charge, `dash` gives dash, `pumpkin` gives shotImpact. `catScratch` is silent.
  - A body hitting the floor gives `hitMedium`.
- `throwState` starting gives `throw`. The notice `THROW BREAK` gives `tech`. The first fighter at hp 0 gives `ko`. `winner` set gives `win` or `lose` with a 0.45 s delay (no sound for a draw, `winner === 2`).

---

### 4. `tests/audio-events.test.ts` (35 tests, the coverage test)

There is no explicit ignore list. Coverage is enforced by type and test equality:
- `EFFECT_KINDS = ['hit','block','charge','dash','special','pumpkin']` (`:9`). `catScratch` is the deliberate `null` in `effectSound` and is left out of this list on purpose.
- `SOUND_VOICES` keys must equal `SOUND_NAMES` exactly (`:20-22`).

**describe 'sound mapping'**
1. Every effect kind × freeze {0, 4, 6, 9, 12} maps to a non-null name in `SOUND_NAMES` with a synth voice (`:12`).
2. `SOUND_VOICES` has exactly the `SOUND_NAMES` keys (`:20`).
3. hitSound 4/6/9/12 maps to light/medium/heavy/special. A block colour gives block or justDefend. A projectile hit with freeze 4 gives shotImpact, with freeze 9 gives hitHeavy (`:23`).
4. whooshSound: light gives whooshLight, medium gives whooshMedium, sweep gives whooshHeavy, special gives teamSpecial, bolt and grab give null (`:30`).
5. panFor: 640 gives 0, 0 gives -0.8, 1280 gives 0.8, 320 gives about -0.5 (`:38`).

**describe 'sound tracker'** (runs the real sim)
6. A whiffed light gives exactly `['whooshLight']`. A landed heavy gives one whooshHeavy and no hitHeavy. A blocked heavy gives whooshHeavy and block, no hitHeavy (`:56`).
7. A bolt gives exactly one `shot` and no shotImpact. A grab gives `throw`. A lethal heavy gives one `ko` and ends with `win` (`:71`).
8. The tracker never mutates state. The same frame read twice gives `[]`, and time stepping back gives `[]` (300 CPU frames, `:82`).
9. A team special plays once with `fighterId 'rivet'`, and there is no hitSpecial (`:93`).
10. A body landing still gives `hitMedium` (`:109`).

**describe 'audio settings and songs'**
11. readVolume handles null, bad JSON and out-of-range values (`:128`).
12. DEFAULT_VOLUME is `{.8,.7,.8}`. Music is +4 to +6 dB over the old mix and sfx -2 to -3 dB. `music*yachtTrim` and sfx are ≤ 1 (`:133`).
13. Old-mix migration cases (`:144`).
14. SFX_LIMIT is pinned. A full-scale loop with yacht trim stays under the output knee. Two in-phase full-scale hits plus the loop stay under 0 dB. `limitDb(6, OUTPUT_LIMIT) < 0` (`:151`).
15. `setVolume` persists under `AUDIO_SETTINGS_KEY` with `mix: 2`. Without a browser, `unlock()` returns false, `play` is inert and status is `{context:'none', played:0, track:'fight'}` (`:166`).
16. SONGS has exactly menu, fight and story, each a whole number of 16-step bars (`:178`).
17-25. Loop-region math per bed: Trenches 360 s / 192 bars at 128, the City, Marina, Ranch, Castle, Verse and Hatchery at 368.64, the Bar at 307.2. Each covers no priming, a priming head and a 44.1 kHz decode, plus spec gain and path (`:184`, `:228-343`).
18. `fightMusicCue` truth table, including `carryFight`, and the Trenches stage list (`:205`).
26. Zone-to-bed mapping for yacht, city, castle, verse, bar, ranch and hatchery across their stage lists. More `fightMusicCue` cases (`:344`).
27. `seamIsClick`, `softenLoopSeam` and `crossfadeChannel` behaviour, and 8 ms = 384 samples (`:373`).
28-33. Each bed's MP3 exists with an `ID3` header, its size equals the JSON `file_size_bytes`, and its JSON fields match the constants. Superseded files must not exist (`:393-497`).
34. Menu loop region: 57.6 s, 30 bars (`:498`).
35. The menu MP3 is > 1 MB, `ui_select.mp3` is between 1 KB and 20 KB, and both are ID3 (`:512`).

Related constraints in `tests/combat-sfx.test.ts`:
- `SYNTH = ['roundStart','win','lose','menuMove','menuConfirm','menuBack']` must have no clip. **Every other `SoundName` must map to an `.mp3` clip.**
- `GENERIC` file-to-names table: atk_light → whooshLight and hitLight; atk_medium → whooshMedium and hitMedium; atk_heavy → whooshHeavy and hitHeavy; atk_grab → throw; atk_ranged → shot and shotImpact; atk_block → block; atk_justdefend → justDefend; atk_tech → tech; atk_dash → dash; atk_charge → charge; atk_special → teamSpecial and hitSpecial; ko_01 → ko.
- The 27 CSV specials match `ROSTER` names one-to-one.
- The VAMP special gets +10 dB.
- **The `.mp3` files on disk in `public/audio/sfx/combat/` must equal exactly the mapped clips + `ko_02.mp3`, and `manifest.csv` must list exactly the on-disk files.** A new file in that folder breaks the test unless it is mapped and listed.

Browser check `scripts/audio-smoke.mjs` (run by `run-all.mjs`, about 37 s in CI) asserts:
- no context before the first input, and that input unlocks it
- `combatSharedClips >= 10` decoded before a fight, and `bedsHeld === 0` at boot
- menu clicks retrigger, and the menu loop is 57.6 s and does not restart in options or partner select
- sliders persist (`localStorage['sproto-arena-audio']`), and sfx 0 plays nothing
- the fight bed starts on fight, `bedsHeld <= 2`, specials decode, the loop spans the right length, and the seam is clean
- the music slider mutes the bed, and leaving stops it
- each of the 7 other beds loops at its length and follows slider × trim

---

### 5. Measurements of every SFX file

Tool: `node ~/games/audio-overhaul/scripts/process-audio.mjs --check <f> --kind sfx` (`--kind ui` for ui_select). Its sfx target is peak -1 dBFS, a problem is reported when TP > -0.4, and leading silence over 20 ms is flagged (silencedetect -50 dB). Raw JSON lines are in `sfx-measure.jsonl` beside this report.

ffprobe: **all 40 combat MP3s and ui_select.mp3 are 44.1 kHz, 2 channels, 128 kbps CBR MP3**, which is the ElevenLabs default `mp3_44100_128`. The stereo is real: the side (L-R) signal peaks between -6.5 and -13.5 dB on the files sampled. The context runs at 48 kHz, so every clip is resampled. `retain.wav` is 24 kHz mono PCM. The music is 48 kHz stereo 192 kbps.

| File | Dur (s) | Sample peak (dBFS) | True peak (dBTP) | LUFS-I | Lead silence (s) | Problems |
|---|---|---|---|---|---|---|
| ui_select.mp3 (ui) | 0.267 | -14.8 | -14.8 | (-70: too short to gate) | 0 | none. Played at ×3.2 (+10.1 dB), so effectively about -4.7 dBFS peak |
| atk_block_01 | 0.480 | -1.6 | -1.5 | -15.1 | 0 | - |
| atk_charge_01 | 0.680 | -1.9 | -1.7 | -18.6 | 0 | - |
| atk_dash_01 | 0.480 | -6.9 | -6.8 | -21.1 | 0.008 | - (quiet peak) |
| atk_grab_01 | 1.000 | -1.6 | -1.6 | -18.2 | **0.062** | leading silence |
| atk_heavy_01 | 1.000 | -1.2 | -1.1 | -16.6 | 0 | - |
| atk_justdefend_01 | 0.600 | -3.5 | -3.5 | -19.9 | 0 | - |
| atk_light_01 | 0.480 | -0.5 | -0.5 | -19.0 | 0 | - |
| atk_medium_01 | 0.680 | -2.3 | -2.3 | -17.9 | 0 | - |
| atk_ranged_01 | 0.880 | -1.2 | -1.1 | -18.4 | 0 | - |
| atk_special_01 | 1.200 | -0.5 | -0.5 | -15.8 | 0 | - |
| atk_tech_01 | 0.600 | -1.4 | -1.4 | -20.4 | 0 | - |
| ko_01 | 2.000 | -0.8 | -0.7 | -13.6 | 0 | - (loudest) |
| ko_02 (unused, excluded from dist) | 2.200 | -3.3 | -3.3 | -18.3 | 0 | - |
| special_alpha_777_lucky_sevens_01 | 1.600 | -1.5 | -1.4 | -18.6 | 0 | - |
| special_big_swole_atlas_crash_01 | 1.760 | -1.0 | -1.0 | -14.0 | 0 | - |
| special_bitcoin_mandela_freedom_chain_01 | 1.600 | -4.4 | -4.3 | -18.5 | 0 | - |
| special_bitcoin_obama_coin_address_01 | 1.480 | -2.3 | -2.3 | -22.8 | 0 | - |
| special_bitcoinium_leviosa_leviosa_lift_01 | 1.480 | -4.7 | -4.7 | -15.7 | **0.033** | leading silence |
| special_bongraker_night_burst_01 | 1.600 | -4.3 | -4.3 | -21.5 | 0.007 | - |
| special_candles_double_take_01 | 1.480 | -6.6 | -6.6 | -22.1 | 0 | - |
| special_chode_adoration_heartbreak_01 | 1.480 | -1.5 | -1.5 | -17.9 | **0.044** | leading silence |
| special_crapto_acid_test_01 | 1.480 | -0.9 | -0.8 | -14.7 | 0 | - |
| special_dumpstar_cleanup_crew_01 | 1.480 | -2.4 | -2.3 | -15.9 | **0.069** | leading silence |
| special_fat_head_dave_fault_line_01 | 1.480 | -1.4 | -1.4 | -16.1 | 0 | - |
| special_golden_sproto_crosscurrent_01 | 1.480 | -1.2 | -1.2 | -17.6 | 0 | - |
| special_halloween_2008_harvest_moon_01 | 1.600 | -0.3 | **0.0** | -19.4 | **0.131** | true peak 0 dBTP; leading silence |
| special_high_sproto_smoke_signal_01 | 1.480 | -1.4 | -1.4 | -20.7 | **0.202** | leading silence |
| special_jahon_serpent_coil_01 | 1.480 | -6.7 | -6.5 | -21.5 | 0.006 | - |
| special_juicy_citrus_rush_01 | 1.360 | -4.2 | -4.2 | -23.5 | 0 | - |
| special_little_foot_nate_small_steps_01 | 1.280 | -7.2 | -7.2 | -26.2 | **0.218** | leading silence |
| special_morelight_prism_break_01 | 1.600 | -4.6 | -4.3 | -16.9 | 0 | - |
| special_nick_bare_knuckle_rush_01 | 1.360 | -3.2 | -3.1 | -22.2 | 0.015 | - |
| special_red_kev_redline_01 | 1.360 | -1.7 | -1.6 | **-11.6** | **0.023** | leading silence (and loudest special) |
| special_sprotel_bitcoin_gift_storm_01 | 1.480 | -0.8 | -0.7 | -18.8 | 0 | - |
| special_theo_twin_flash_01 | 1.480 | -1.1 | -1.1 | -13.8 | 0 | - |
| special_vamp_black_parade_01 | 1.600 | **-15.1** | -15.1 | **-29.7** | 0.016 | - (played at +10 dB, so effectively about -5.1 pk / -19.7 LUFS) |
| special_virtuagram_phase_shift_01 | 1.360 | -1.6 | -1.6 | -16.1 | 0 | - |
| special_yannix_echo_drive_01 | 1.600 | -0.9 | -0.9 | -18.1 | **0.046** | leading silence |
| special_yelnacio_globulous_solar_salvo_01 | 1.480 | -1.4 | -1.2 | -14.2 | 0 | - |
| special_yoyo_round_trip_01 | 1.480 | -0.8 | **+0.4** | -21.4 | 0 | **true peak +0.4 dBTP (inter-sample over)** |

Size: 40 combat MP3s total 972 KB on disk, and 0.86 MB of SFX ships in dist (without ko_02).

#### `manifest.csv` (`public/audio/sfx/combat/manifest.csv`)

Columns: `file,category,character,move,prompt,duration,credits`. There are 41 rows: 11 `atk_*`, 2 `ko_*` and 27 `special_*`, for **597 credits in total**.
- `category` is one of light, medium, heavy, grab, ranged, block, justDefend, tech, dash, charge, special, ko.
- `character` is the roster display name (empty for generic rows). The test matches it to `ROSTER[id].name`.
- `move` is the move name, for example `light / low / airLight` or `CROSSCURRENT`.
- `duration` is the requested length (0.522 to 2.247 s). The shipped files are about 0.04 s shorter: frame-trimmed MP3s.
- `credits` runs from 6 to 24.

Each prompt has an event-specific sentence plus **one shared style suffix, word for word on every row**:

> "Punchy colorful 2D arcade fighting-game sound effect, short and tight, clean transients, satisfying low-end weight, no vocals, no music, no long reverb tail, no noise wash."

Event sentences follow a pattern: "A [weight] [action] for a 2D arcade fighting game: a [whoosh/wind-up] into a [impact type] with [bass descriptor] and a short [decay]". Examples: "quick airy whoosh into a tight fist impact… soft bass tick"; "hard blocked clack… metallic-woody click with a muted bass bump"; "bright clean spark chime layered with a tight bass tick". Specials describe a 3-part gesture (wind-up or charge, a multi-hit rhythm, a heavier last hit with deep bass), themed to the character, with explicit negatives (no scream, no laughter, no jingle song, no speech, no choir, no long drone).

#### The family sound, for new SFX to match

- Style: colourful, punchy 2D arcade (Street Fighter / Skullgirls feel, not gritty-realistic). Clean transients, a bass "tick/bump/bloom" under every hit, short dry decays, no reverb tails, no voices.
- Length: generic hits 0.48 to 1.2 s, specials 1.3 to 1.8 s, K.O. 2.0 s.
- Loudness, as measured (raw files, no runtime gain):
  - generic `atk_*`: -15.1 to -21.1 LUFS-I, median about -18.4, mostly peak-normalised near -0.5 to -2.3 dBFS (dash -6.9 and justDefend -3.5 are the outliers).
  - specials: median about -18 LUFS, range -11.6 to -26.2 (without VAMP), peaks -0.3 to -7.2 dBFS.
  - K.O.: -13.6 LUFS, -0.7 dBTP, the loudest single event.
  - A practical target for new combat SFX that sit in this family: **about -18 LUFS-I (±2), sample peak about -1 dBFS**, leading silence under 5 ms. A big event (K.O.-class) goes to about -14.
- Format to match the existing files: 44.1 kHz stereo MP3 128 kbps (the ElevenLabs default), with a `_01` suffix. The spec prefers mono Opus/AAC, but the repo ships MP3 only, and its path regex and tests assume `.mp3` in `combat/`.
- Runtime chain: clip × cue volume (1, or 0.8 for UI) × clip.gain → panner (±0.8) → sfx gain 0.7 → SFX compressor (-10 dB threshold, 30 dB knee: it starts acting around -25 dBFS, so every hit is gently compressed) → master 0.8 → ceiling.

---

### 6. Size and transfer budgets, build and hub copy

#### Budget checks found

| Check | Number | Where | What counts |
|---|---|---|---|
| **dist size (release)** | **700 MB** (`MB = 1e6 bytes`), override `DIST_BUDGET_MB` | `scripts/dist-content-check.mjs:122` (default), `:134` (check, only with `--release`); run in CI at `.github/workflows/web-build.yml:64` (`node scripts/dist-content-check.mjs dist --release`), after `build-sheets.py dist --strip-frames` (`:63`) and before the `web-build` artifact upload (`:65-69`) | **Every file in `dist/`, including `dist/audio/**`** (it walks the whole dist dir, `:131-133`) |
| Latest measured dist | **694.6 MB in 2461 files**, which leaves **5.4 MB of headroom** | CI run 48146629806 (main `3ec67bce`, 2026-12-08), log line "dist-content-check: 255 playable fighters … dist 694.6 MB in 2461 files" | |
| Per-fighter art | `MAX_FRAMES = 176` unique frames, `MAX_TRIMMED_MB = 16` decoded, portrait KB limits | `scripts/fighter-budget-qa.mjs:22` | fighter art only, not audio |
| Sprite sheet | 20 MB decoded per sheet (`MAX_DECODED_MB`) | `scripts/build-sheets.py:134` | art only |
| Boot payload | none: it measures only (ready, idle and fight transfer by top-level folder) | `scripts/boot-payload.mjs` (listed in `NOT_CHECKS`, `scripts/run-all.mjs:25`) | would show `audio/` downloads, but nothing gates on it |
| audio-smoke | `bedsHeld === 0` at boot, `bedsHeld <= 2` in a fight, `combatSharedClips >= 10` | `scripts/audio-smoke.mjs` | runtime memory and lazy loading, not bytes |
| Tests | `ui_select.mp3` size between 1 KB and 20 KB, menu > 1 MB; music file size == JSON `file_size_bytes` | `tests/audio-events.test.ts:512-520`, `:393+` | |

Audio in dist today is about **71.4 MB**: music 70.49 MB, SFX 0.86 MB (combat without ko_02, plus ui_select), and `retain.wav` 0.03 MB. That is about 10% of the 700 MB budget. **The 5.4 MB of headroom is the binding constraint for new audio.** For example, ambience beds at 80 kbps cost about 0.6 MB per minute per file, and adding Opus and M4A copies of the music would double the music share. Per spec §2.3 the budget may be raised (for example with `DIST_BUDGET_MB` or a new default), with old and new numbers written up.

Files kept out of dist: `vite.config.ts:58-90` `DIST_EXCLUDE`, removed after the Vite public copy by the `distExclude` plugin (`closeBundle`). The audio entries are `audio/sfx/combat/ko_02.mp3`, `audio/sfx/combat/manifest.csv` and `audio/music/*.json` (`:64-67`). A new `sound_manifest.json`, or prompt and generation records under `public/`, would ship unless it is added here or kept outside `public/`.

#### How the production build copies `public/`

- `npm run build` runs `tsc --noEmit && vite build`. Vite 7 copies `public/` wholesale into `dist/`, and then `distExclude` deletes the excluded patterns. `base: './'` gives relative URLs.
- `poseAtlasSplit` emits the fighter atlas files.
- `npm run build:release` adds `build-sheets.py dist --verify --strip-frames` and `dist-content-check --release`.
- `dist-content-check` also scans the built JS, CSS and HTML for literal paths matching `/(fighters|stages|audio|story|story-animations|menu|fonts|portraits)/…\.(png|webp|jpg|jpeg|json|mp3|ogg|wav|woff2?|ttf)` and fails if any is missing from dist (`:105-116`). `.m4a` and `.opus` are not in that regex, so they would not be checked. It also requires every `FIGHTER_SPECIAL_FILES` and `combatClipPaths()` file to exist in dist (`:90-91`).

#### How metaverse-hub gets a copy

- The CI workflow "Web build" (`.github/workflows/web-build.yml`) uploads `dist/` as artifact **`web-build`** after the release budget check passes. If the dist goes over budget, no artifact is uploaded.
- metaverse-hub `npm run fetch:sproto-fighter` runs `node scripts/fetch-game-web.mjs sproto-fighter` (`~/games/metaverse-hub/package.json:27`). It downloads the latest successful `web-build` artifact of `crrreatorrr/Sproto-Fighter` (`fetch-game-web.mjs:49`, `artifact: 'web-build', entry: 'cabinet'`) into `apps/hub/public/play/sproto-fighter/`. That folder is gitignored, dev only. "Production serves games from play.<domain>" (header comment `:1-27`).
- The relative base and the `sproto-asset-base` meta make `/play/sproto-fighter/` work (README:439).
- The "refresh the hub's bundle" step in AGENTS.md is a different thing: `node scripts/build-sim-bundle.mjs --out <hub>/server/modules/vendor/sproto-sim.js` (README:402-406). It is the **simulation only** (server-side `sproto_duel`). Audio code is not in the sim, so audio work needs no hub sim refresh. It only needs a green CI `web-build` artifact.

---

### 7. Problems found

1. **Dist budget nearly full.** 694.6 / 700 MB, with 5.4 MB free. Any meaningful new audio needs a budget raise, or savings elsewhere, or new SFX kept small. Music alone is 70.5 MB.
2. **No ducking point for music.** The recorded menu and fight loops connect straight to `master` with their own gains (`audio.ts:636`, `:685`). `musicBus` carries only synth music. Ducking, low-pass and the director need a real music bus inserted, and `applyVolume`/`status().fightMusic` (tested in audio-smoke) depend on the current `fightLevel` node.
3. **No ui, voice or ambience buses.** UI clicks share the sfx bus and its compressor. The only voice line (`retain.wav`) is an `HTMLAudioElement` that ignores every slider and mute (`characterVoice.ts:13-15`).
4. **Synth placeholders players hear:** `roundStart`, `win` and `lose` are square and triangle blips. The story-map music (`SONGS.story`) is always a 2-bar synth loop. There is no announcer, no time-up sound and no low-health cue.
5. **No variation:** a single variant per event (`_01`). `ko_02` is shipped but unused and excluded from dist. There is no pitch or gain jitter and no round-robin. Light hits and whooshes share one file, as do medium, heavy, special, and shot plus shotImpact. A rapid combo plays the identical sample every time.
6. **No voice management:** no max instances, priority or steal. There is only a per-name 30 ms dedupe (`audio.ts:572`), which delayed cues bypass. A long special (up to 1.8 s) can stack.
7. **Loudness inconsistency:** generic hits span 6 dB (-15.1 to -21.1 LUFS). Specials span 14.6 dB (-11.6 Red Kev to -26.2 Little Foot Nate), and VAMP is at -29.7 raw, patched with +10 dB in code. Peak normalisation is inconsistent: dash -6.9, candles -6.6, jahon -6.7 and nate -7.2 dBFS sit next to files near -0.5.
8. **Clipping risk:** `special_yoyo_round_trip_01` has a true peak of **+0.4 dBTP**, and `special_halloween_2008_harvest_moon_01` 0.0 dBTP. Inter-sample overs in the files themselves are caught at runtime only by the sfx compressor and the output ceiling.
9. **Late attacks (leading silence):** 9 files have more than 20 ms of silence up front. The worst are little_foot_nate (218 ms), high_sproto (202 ms), halloween_2008 (131 ms), dumpstar (69 ms) and atk_grab (62 ms, which is the shared throw sound). The spec wants < 5 ms.
10. **Format and spec mismatch:** the SFX are 44.1 kHz stereo 128 kbps MP3, resampled to the 48 kHz context. The spec says mono Opus/AAC. The music integrated loudness is -11.9 to -12.6 LUFS, against the spec's -16, but the spec says to keep the existing music. At the default slider (music .8 × master .8 = -3.9 dB) the output is about -16 LUFS. The menu theme loudness is not recorded in any JSON.
11. **Hidden tab:** no AudioContext suspend or master duck on `visibilitychange` (`main.ts:917` pauses the game only). Music also keeps playing while the game is paused.
12. **Pan width ±0.8** (`audioEvents.ts:23`). The spec says ±0.6.
13. **Dead code:** the short-bed branch in `requestSamples` (`audio.ts:374`) is empty because every bed is in `LONG_FIGHT_BEDS`. `GROOVE_LOOP_SECONDS` (`:40`) is unused.
14. **No quantised transitions:** bed changes and fight start fade over 0.6 s at an arbitrary point, although every JSON carries bpm and bars.
15. **Memory:** a decoded long bed is 118 to 142 MB of PCM, and up to 2 can be held (prepared plus playing). Any new long music should reuse the one-decoded-bed policy, or stream through a media element (gapless loss noted in the trenches JSON).
16. **Test traps for new work:**
    - Adding a `SoundName` requires a synth voice in `SOUND_VOICES`, and either a clip mapping in `combatSfx.ts` or addition to the `SYNTH` list in `tests/combat-sfx.test.ts`.
    - Any new `.mp3` in `public/audio/sfx/combat/` must be mapped and listed in `manifest.csv`. The test requires on-disk = mapped + ko_02 exactly.
    - Any new file under `public/` ships to dist unless it is added to `DIST_EXCLUDE`.
    - `ui_select.mp3` must stay under 20 KB.

---

## Part 2 — Gameplay, animation and UI events

Repo: `Sproto-Fighter` worktree `audio-immersive-sound-29130c` (HEAD 3ec67bce). Read only. Line numbers are as of this HEAD.
I checked the throw, hit, whiff, KO and time-up claims by running the real `SoundTracker` against the real sim. I bundled `src/core.ts` and `src/audioEvents.ts` with esbuild into the scratchpad, then ran scripted inputs. The results are quoted in section 1.4.

Roster size: `PLAYABLE_FIGHTERS` has **255** entries (`src/sim/roster.ts:12`), not 254. `ROSTER` and `COMBAT_STYLES` each have 255 entries.

---

### 1. The simulation's event model

#### 1.1 The sim has no event queue

No event union or enum exists anywhere in `src/sim/`. The sim is a fixed 60 Hz state machine (`step()` in `src/sim/step.ts:65`). The only things in it that work like events are:

**A. `CombatState.effects: Effect[]`** (`src/sim/types.ts:59-70`). These are short-lived visual sparks with `life` and `max`, pushed by `effect()` (`src/sim/combat.ts:16`) and decremented in `step.ts:72`.

| Effect kind | Where it is emitted | Meaning |
|---|---|---|
| `hit` | `combat.ts:216` (inside `damage()`) | A strike or projectile did damage. Colour `#ff8844` means a **counter-hit** (`combat.ts:161`). |
| `hit` (at `y = FLOOR-8`) | `step.ts:213` | A **knockdown body landing on the floor**, reusing the `hit` kind. |
| `special` | `combat.ts:216` | A Team Special contact. |
| `block` | `combat.ts:153` | Guard. Colour `#fff3ad` means **just-defend**; `#85c8ff` means a normal guard. |
| `block` | `combat.ts:103` | **Throw catch**, on the 4th hold frame. |
| `block` | `combat.ts:63` | **Throw break**, which also sets notice `THROW BREAK`. |
| `charge` | `combat.ts:23` | A clean finish earned a relay pip, in `finishCombo()`. |
| `dash` | `combat.ts:329` | Dash start. |
| `catScratch` | `step.ts:365` | Alabama Cat projectile scratch overlay (`catToss` shape). |
| `pumpkin` | declared in `types.ts:68` | **Never emitted** by the sim. It is mapped in `audioEvents.ts:37`. |

**B. `CombatState.notice` and `noticeLife`.** These are banner strings, not typed:
- `'LIGHT → MEDIUM → FINISHER'`: initial coaching text (`combat.ts:13`).
- `'[P1 ]RELAY READY — TEAM SPECIAL'` or `'CLEAN FINISH / +1 RELAY CHARGE'` (`combat.ts:27`).
- `'THROW BREAK'` (`combat.ts:64`).
- `'<SPECIAL NAME> / TEAM RELAY'` when a Team Special starts (`combat.ts:302`).
- `'TIME'` when the clock runs out (`matchRules.ts:44`).
- `'ROUND n'` at the next round (`matchRules.ts:65`).
- The story boss form title (`src/storyBoss.ts:146`). This is outside the sim proper.

**C. State transitions that can be detected by diffing frame N-1 against frame N.** This is how `SoundTracker` works today.

| Event | Sim location | How to detect it | Sound today? |
|---|---|---|---|
| Move start: light, medium, heavy, low, sweep, airLight, airMedium, airHeavy, launcher, bolt, grab, special | `combat.ts:308` (`f.move = {id, t:0…}`) | `f.move` changes id, or `t` resets | Yes: whoosh clip by strength (see 1.3) |
| Team Special start | `combat.ts:298-304` (pips→0, notice) | `move.id==='special'` is fresh | Yes: `teamSpecial` |
| Projectile spawn | `step.ts:286-307` (`attack.t === m.startup`) | `move.id==='bolt'` crosses startup | Yes: `shot` |
| Projectile hit | `step.ts:357-371` → `damage(...,true)` | `hit` effect with no melee striker | Suppressed: the `shot` clip contains the impact |
| Projectile clash, both cancel | `geometry.ts:58-66` | Projectile count drops with no hit | **No** |
| Projectile bounce | `step.ts:349` | `bounces` decrements | **No** |
| Projectile reflected (modifier) | `step.ts:360-361` | Owner flips | **No** |
| Hit / damage | `combat.ts:160-219` | `hit` effect | Mostly suppressed: the attack clip contains the impact |
| Counter-hit (match-depth only) | `combat.ts:161`, colour `#ff8844` at `:216`, +6 stun | Effect colour | **No distinct sound** |
| Block / guard | `combat.ts:143-158` | `block` effect | Yes: `block` |
| Chip damage | `combat.ts:149-151` | HP drop while in blockstun | **No** (block sound only) |
| Just-defend (match-depth only) | `combat.ts:145,153` | `block` effect with colour `#fff3ad` | Yes: `justDefend` |
| Throw catch | `combat.ts:88-90` (`beginThrow`), spark at `:103` | `throwState` goes null → set | Yes: `throw` |
| Throw release / slam | `combat.ts:104-117` | `throwState.phase` goes `hold`→`release` | Accidental: plays `hitLight` (the light-punch clip) |
| Throw break / tech | `combat.ts:50-66` | Notice `THROW BREAK` | Yes: `tech` |
| Simultaneous grab clash | `step.ts:323-326` | Both grabs break | **No** |
| Dash | `combat.ts:323-330` | `dash` effect | Yes: `dash` |
| Dash cancel | `combat.ts:322` | `move` goes null with `dashCanceled` | Covered by `dash` |
| Run (held dash) | `step.ts:177-178` (`runDirection`) | `runDirection != 0` | **No** |
| Jump takeoff | `combat.ts:238-251` (`vy = -jump`) | Grounded → airborne with `vy < 0` | **No** |
| Landing | `step.ts:202-206` (`y >= FLOOR`) | Airborne → grounded | **No** |
| Knockdown body fall | `step.ts:208-214` | `reaction.phase` goes `flight`→`down` (plus `hit` effect at floor) | Yes, but uses the **medium-punch clip** (`hitMedium`) |
| Quick rise / delayed rise | `step.ts:209` (Down → 6f, Up → 24f) | `riseDelay` value | **No** |
| Wake-up (get-up) | `step.ts:139-140` | `reaction.phase` goes `down`→`rise`, then `rise`→null | **No** |
| Hit reaction: recoil, launch, knockdown | `combat.ts:201` | `reaction.kind` | Covered by the hit |
| Launch | `combat.ts:178-181` | `vy` set negative on hit | **No** |
| Juggle cap reached (8) | `combat.ts:197-198` | `matchDepth.juggles` | **No** |
| Wall / corner stop | `step.ts:184-185` (`nextX !== f.x`) | Clamped at `fighterWall` | **No**. There is no wall-bounce mechanic. |
| Combo count increments | `combat.ts:203` (`a.combo++`) | `f.combo` rises | **No** |
| Combo ends / finish | `combat.ts:17-37` (`finishCombo`) | `combo` goes to 0 | Only via `charge` on a clean finish |
| Meter pip gained | `matchRules.ts:28-35` (`grantMeter`); `combat.ts:22` | `f.pips` rises | Only the clean-finish path (`charge` effect). Pips from damage or guard with match depth are silent. |
| Meter full (3 pips) | Same | `f.pips` reaches 3 | Silent unless it came from a clean finish |
| Hitstop | `combat.ts:154,217-218`; `step.ts:111-116` | `s.freeze > 0` | Not separately (hit tier is derived from freeze) |
| Slow effect (frost, vamp) | `combat.ts:188-191` | `f.slow > 0` | **No** |
| Life drain (power `drain`) | `combat.ts:191` | Attacker HP rises | **No** |
| KO | `step.ts:378-388` (`s.winner` set) | `hp <= 0` | Yes: `ko` |
| Double KO | Same (`winner === 2`) | | `ko` only. Win/lose is silent on a draw. |
| Time up | `matchRules.ts:40-45` | Notice `TIME`, `winner` set | **No time sound.** Win/lose plays if HP differs; a draw is silent. |
| Round start | `matchRules.ts:56-74` (`nextMatchRound`) | Notice `ROUND n` | `roundStart` synth (wrong moment, see section 3) |
| Round / match recorded | `matchRules.ts:46-53` | `matchDepth.wins` | `win`/`lose` synth on every round |
| Practice dummy refill | `step.ts:394-396` | HP goes back to 1000 | No (fine) |

There is no **taunt**, **guard break**, **parry** (other than just-defend), **Perfect**, **super** (other than the Team Special) or **air jump** in the sim. `airJumps` is only ever reset (`step.ts:204`) and never incremented.

#### 1.2 Where presentation consumes the state and calls audio

- Only `src/main.ts` imports `./audio` (`main.ts:45`). `src/fightSong.ts:11` imports only types and helpers. Nothing else in `src/` touches Web Audio. One exception: `src/characterVoice.ts:12-16` plays Michael's `retain.wav` through a bare `HTMLAudioElement`. **That path ignores the master and effects volume sliders and the unlock logic.**
- `main.ts:146`: `const audio = createAudio(storage), sounds = new SoundTracker();`
- **Hook point: `updateAudio()` at `main.ts:180-200`.** It is called once per rendered frame from `frameTick()` (`main.ts:1427-1429`), after `stepTo()` has run zero or more fixed steps. It:
  1. picks music (`fightMusicCue`, `audio.ts:231-239`);
  2. calls `sounds.reset()` when not started or when selection is open;
  3. plays `roundStart` when `presentation.phase` becomes `'fight'` (`main.ts:195`);
  4. `for (const cue of sounds.collect(state, listener)) audio.play(cue.name, cue);` at `main.ts:199`.
- `SoundTracker` (`src/audioEvents.ts:56-148`) is pure. It reads `CombatState` and diffs it against its own memory: moves per fighter, an effect key set, `throwing`, `notice`, `winner`, `down`, `frame`.
- Other `audio.play` calls:
  - `main.ts:155` `menuSound` (menu clicks);
  - `main.ts:1487` tutorial lesson cleared → `charge`;
  - `main.ts:1491` tutorial complete → `win`.
- `playRetainCallout()` is called at `main.ts:1354` (local, on `f.move` identity change) and at `main.ts:1133` (online, from **confirmed** rollback events).
- Presentation clocks that are not sim state, and so are also good audio hooks:
  - `RoundPresentation` `intro/fight/outro/result` (`src/animationEvents.ts:10-27`; `INTRO_FRAMES=52`, `OUTRO_FRAMES=96`);
  - `createFightCountdown` (`src/fightCountdown.ts`; 3/2/1 at 60f each, `FIGHT!` at 180f, hidden at 216f);
  - `koSlow` (`main.ts:106-107, 1389, 1410-1413`);
  - `versus` screen (`src/versusScreen.ts:32-40`);
  - `storyAnimation`.

#### 1.3 Which SoundName each event maps to today

`SOUND_NAMES` (`audioEvents.ts:8-15`) has 23 names: `hitLight, hitMedium, hitHeavy, hitSpecial, block, justDefend, throw, tech, whooshLight, whooshMedium, whooshHeavy, shot, shotImpact, ko, roundStart, win, lose, menuMove, menuConfirm, menuBack, dash, charge, teamSpecial`.

Recorded files (`src/combatSfx.ts:19-37`) are a **whole-attack clip** per strength. A swing and its impact share one file:
- `whooshLight` = `hitLight` = `atk_light_01.mp3`
- `whooshMedium` = `hitMedium` = `atk_medium_01.mp3`
- `whooshHeavy` = `hitHeavy` = `atk_heavy_01.mp3`
- `shot` = `shotImpact` = `atk_ranged_01.mp3`
- `teamSpecial` = `hitSpecial` = `atk_special_01.mp3`, or the fighter's own `special_*.mp3`
- `throw` = `atk_grab_01.mp3`
- `block`, `justDefend`, `tech`, `dash`, `charge`
- `ko` = `ko_01.mp3`. `ko_02.mp3` ships but is never played (`combatSfx.ts:11`).

These stay synthesised (`audio.ts:287-312`): `roundStart` (two square blips), `win`, `lose` (arpeggios), and the menu sounds. The menu sounds actually play the recorded `ui_select.mp3` once it has loaded (`audio.ts:549-559`).

Move → cue (`audioEvents.ts:44-53`):
- light, low, airLight → `whooshLight`
- medium, airMedium, launcher → `whooshMedium`
- heavy, sweep, airHeavy → `whooshHeavy`
- special → `teamSpecial`
- bolt → `shot` at startup
- grab → `whooshLight` (if not caught yet), then `throw` on catch

#### 1.4 Verified behaviour (scripted runs through the real sim and tracker)

```
throw        6:whooshLight 11:throw 26:hitLight 49:hitMedium
heavy hit    6:whooshHeavy 43:hitMedium            (43 = victim's body landing)
heavy whiff  6:whooshHeavy                         (identical to a hit)
jump         (nothing)
KO (bo3)     6:whooshHeavy 16:ko 43:hitMedium 43:win
time up, equal HP  (nothing)
```

Consequences:
- **A whiff sounds exactly like a hit.** The light, medium and heavy files are swing plus impact, and they fire at move start (`audioEvents.ts:79-89`). The hit itself is then suppressed by `attackCovered` (`audioEvents.ts:124`).
- **A blocked attack plays the full hit clip plus `block`.**
- **A throw plays four clips: light punch, grab, light punch, medium punch.**
  - The grab start pushes `whooshLight` (`audioEvents.ts:91`) but never sets `attackCovered`.
  - So the release damage's `hit` effect (freeze 4) maps to `hitLight`.
  - The landing maps to `hitMedium`. Every knockdown body-fall plays `atk_medium_01.mp3`, a punch clip (`audioEvents.ts:117-118`).
- The Team Special plays one clip for its whole 2 to 6 contacts. `hitSpecial` is suppressed (tested in `tests/audio-events.test.ts:93-108`).

#### 1.5 Rollback and double triggers

- Online, `RollbackSession` (`src/net/rollback.ts`) owns `state`. `advance()` (`rollback.ts:205-212`) calls `applyRollback()` (`:215-230`). That restores a snapshot with `loadState` and re-simulates `from…frame-1` in place, then simulates the new frame. The render loop only sees the **final** state after each render frame, through `main.ts:1236-1239` → `updateAudio()`. **Re-simulated frames are never shown to `SoundTracker` one by one**, so rollback re-simulation cannot directly replay a cue.
- Guards inside `SoundTracker`:
  1. `s.frame < this.frame` → silent resync; `s.frame === this.frame` → no-op (`audioEvents.ts:72-74`). A rollback re-simulates up to the same `frame`, so the frame number never goes backwards online.
  2. Effects are keyed by `kind|x|y|birthFrame`, not by object identity (`audioEvents.ts:58-59, 148`), so a rebuilt identical spark is not voiced again.
  3. An effect first seen more than 3 frames after its birth is treated as created by a rollback and stays silent (`audioEvents.ts:103-104`).
  4. Booleans are edge-detected: `throwing`, `notice`, `down`, `winner`.
  5. `audio.play` drops the same SoundName repeated within 30 ms (`audio.ts:571-573`).
- **Gaps that remain:**
  - Move cues have **no age guard**. `fresh = !before || before.id !== move.id || move.t < before.t` (`audioEvents.ts:80`).
    - A remote attack discovered by rollback plays its whoosh late; it can be several frames into the move.
    - A mispredicted attack that is rolled away has already played.
    - A correction that shifts the start later (`move.t < before.t`) **replays** the whoosh and the Team Special clip.
  - If a correction moves the x position, the effect key (which includes x and y) changes. A rebuilt effect within 3 frames of birth can then sound twice.
  - `ko` and `win`/`lose` fire on **predicted** state. A predicted KO that is corrected away would sound, and could then sound again. The outro waits for `online.confirmedKo` (`main.ts:1238`), but the audio does not.
- **Rollback-safe channel that already exists:** `RollbackSession` takes an `observer {before, after}` and fires `onConfirmed(frame, events)` only for **confirmed** frames, once each (`rollback.ts:235-260`). `onlineMatch.ts:105-121` uses it for `{kind:'ko'}` and `{kind:'move', slot, move}`, and these reach `hooks.onEvent` (`main.ts:1130-1134`). Today that only drives Michael's voice and the KO check.
  - Its latency is the remote input delay, so it suits announcer and UI-type cues (KO, round, time, meter full), not hit feel.
  - For hit feel, give `SoundTracker` an age guard instead: voice a move only if `move.t <= 3` when first seen. Optionally key moves by `(slot, id, frame - t)` the way effects are keyed.
- Local play steps the sim directly (`main.ts:1353`). Several steps can run per render frame. Effects are still caught through the ≤3-frame birth window. KO slow-mo (`KO_SLOW_RATE .4`, local only) slows the stepping but does not slow or pitch audio.
- Hidden-tab online play steps through a Worker clock (`main.ts:1257-1263`) without `frameTick`, so no sound is played while hidden. That is fine.

---

### 2. Attack and move taxonomy

- **MoveId** (`roster.ts:20`) has 12 values: `light, medium, heavy, low, sweep, airLight, airMedium, airHeavy, launcher, bolt (projectile), grab, special`. Base frame data is `MOVES` (`roster.ts:39-52`). Finishers are heavy, sweep, airHeavy and grab. Launcher has `launch:16`.
- **Aim variants** (`combat.ts:270-276, 307-308`) are not separate moves:
  - `upForward` and `up` turn a normal into a launcher-like hit (`combat.ts:270-276`);
  - `down` is a low;
  - bolt gets `shotX`/`shotY` directions;
  - grab gets `throwDirection` forward, back, up or down (`combat.ts:123-128`).
- Other actions: dash (`combat.ts:323`), run (held dash), jump (`combat.ts:238`), block (hold back or the Block button), crouch. **No charge moves, no taunt, and only one super: the Team Special.**
- **Team Special** (`move.id === 'special'`, costs 3 pips, `combat.ts:298-304`):
  - 2 to 6 timed contacts from `COMBAT_STYLES[id].specialFrames`. 236 fighters have 4 contacts, 14 have 3, 3 have 2, 1 has 5 and 1 has 6.
  - A partner assist is drawn in `src/teamSpecial.ts`.
  - The name banner shows during `t < 55` (`teamSpecial.ts:146`).
  - The final contact hitstop is 12 (`combat.ts:217`).
  - Optional `power` effect on 13 fighters: pull 4, slam 3, launch 3, drain 2, slow 1 (`roster.ts:435`; `combat.ts:187-195`).
- **Partner attacks** (`PARTNER_ATTACKS`, `roster.ts:395-409`):
  - 13 authored kinds: prism, geyser, comet, vortex, blitz, dive, halberd, eights, storm, frost, crossfire, quakeDive, boomerang.
  - Each has a `motion` (hover, rise, orbit, rush, dive, sweep, throw, pulse or paired).
  - Only 13 fighters use them through their default partner. The player can choose another partner in `partnerPicker`.
- **Special names.** `ROSTER[id].special` and `COMBAT_STYLES[id].specialName` are unique per fighter (255 names). By pattern:
  - **157 individually named** (CROSSCURRENT, ACID TEST, SMOKE SIGNAL…), of which about 60 are `"<NAME> SURGE"`;
  - 42 `SPROTO BURST nnn`;
  - 38 `<NAME> RELAY`;
  - 15 `TWIN FUSION nnn`;
  - 3 `STAFF TEMPEST nnn`.
- **Special SFX coverage:** `FIGHTER_SPECIAL_FILES` (`combatSfx.ts:40-68`) has **27** fighters, each with their own `special_*.mp3`. The other **228** fall back to the shared `atk_special_01.mp3` for both `teamSpecial` and `hitSpecial` (`combatSfx.ts:75-81`).
- **There is no element or theme field.** `CombatStyle` (`roster.ts:431-436`) has `role`, `specialName`, `signature` (prose), `projectile.shape`, `power`. `ROSTER` has `color`. A keyword pass over the special names finds only about 122 of 255 with any element word. Of those, about 61 match the vague "SURGE / SHIFT / FLASH" group. **133 have no keyword.** So element families need either a hand-authored table (`id → family`) or a derived fallback. Usable inputs, in order of reliability:
  1. **Projectile shape** (`COMBAT_STYLES[id].projectile.shape`), 40 distinct values:
     - signature:N: 74 (each maps to an object in `SIGNATURE_OBJECTS`, `powerArt.ts:215`, for example "bong smoke flask", "vampire bat", "sun-hair flare", "mint snow-eye crystal", "robot bolt gear");
     - ring 32, spark 31, prism 30, orb 21, drop 8, coin 8, pixel 6, arrow 6, needle 6, twin 3, eyeLaser 2;
     - one each: egg, boulder, pumpkin, mindBeam, gift, heart, serpent, scrap, acid, brokenHeart, seven, chain, rock, paw, joint, chadCoin, painting, yellowEight, miniSproto, sun, referenceB, pelvicStream, ethereum, retain, skullBones, darkRing, lowerTorsoBolt, catToss.
  2. The `SIGNATURE_OBJECTS[n].name` noun, for the 74 signature shapes.
  3. Keywords in the special name, for example SUN, SOLAR, FLARE (fire); SMOKE, ACID (smoke or toxic); COIN, GOLD, BITCOIN, SEVENS, MARKET (cash); NIGHT, SHADOW, GHOST, LUNAR (dark); REEF, RAIN, STREAM (water); FAULT, ATLAS, CRASH, SLAB (earth or impact); LASER, FLASH, SHOCK, SIGNAL (electric).
  4. `ROSTER[id].color` hue.
  5. `power` (slow → ice, drain → dark, slam → earth, pull → vortex).
- **Visual families that already exist.** `team-special-effects.webp` has 4 palettes × 4 frames, for both travel and impact:
  - 0 cyan (energy or ice);
  - 1 orange (fire);
  - 2 purple (arcane or electric zig-zag);
  - 3 green (toxic or nature).

  The palette is `hashText('team-special:'+partner) % 4` (`teamSpecial.ts:115-116`), so it follows the **partner**, not the fighter. With default partners the spread is 203 / 3 / 33 / 16, so it is not a useful classifier on its own.

  Suggested SFX family set, about 8 to 10 generic `special_family_*` clips, each with a start and an impact:
  - fire / solar;
  - electric / laser / tech;
  - water / ice;
  - dark / shadow;
  - light / holy / gold;
  - cash / coins / crypto;
  - smoke / toxic;
  - earth / impact;
  - plus a physical or martial default (fist, knuckle).
- **Projectiles** (`roster.ts:433`). All fighters have one projectile style:
  - 103 are horizontal spit;
  - 7 have gravity (arc), 4 bounce, 3 return (boomerang), 3 wave, 2 ground-crawl, 2 have twin emitters;
  - 1 is a beam: Yannix `mindBeam` (`beamLength`). Theo also has a laser label.
  - These behaviours can choose spawn and travel sounds; for example a beam hum or a boomerang whirr. Today every projectile uses `atk_ranged_01.mp3`.
- **Story boss forms** (`storyBoss.ts:14`: giant, mecha, dragon, juicy, art, vmu) have their own weapons: auto-fire every 12f, a beam, a bouncing ball, boss telegraph warnings, hazards and blasts (`storyBoss.ts:289-330`). **None of it makes a sound.** They push no `effects`, and the player has no `move`, so `SoundTracker` hears only KO and win.

---

### 3. Match flow and UI screens

**There is no separate title screen.** The page opens on `#selection-view`, which holds character select, stage select and mode select together (`index.html:7`; `src/selectionMenu.ts`). All UI sound comes from **generic DOM listeners** in `main.ts:153-178`:
- `focusin` on button, select or input → `menuMove`;
- `click` → `menuConfirm`;
- `change` → `menuMove`;
- the custom `sproto-menu-ui` event → `menuBack`.

All three names play the **same** `ui_select.mp3` (`audio.ts:549-559`). Slider drags click at most every 120 ms (`main.ts:201-216`).

| Screen or event | Where | Sound today |
|---|---|---|
| Main menu / selection open | `selectionMenu.ts`; music `menu` (`audio.ts:234`) | Menu loop |
| Character cursor move | `selectionMenu.ts:110-125` (`navigate` → focus) | Generic click (focusin) |
| Pick fighter / rival (lock-in) | `selectionMenu.ts:96` (`choose`) | Generic click. No lock-in sting and no character name call. |
| P1/P2 side switch | `selectionMenu.ts:97,102` | Click; `menuBack` via `noteUi` |
| Random fighter | `selectionMenu.ts:36` | Click only. No roll or shuffle sound. |
| Zone / stage select, random stage | `selectionMenu.ts:48-49, 103` | Click only |
| Mode / difficulty / rules selects | `selectionMenu.ts:103`, `#mode` | Click on change |
| Start fight | `selectionMenu.ts:104` → `main.ts:242` | Click only. No "start" sting. |
| Partner select | `src/partnerPicker.ts:63-64, 92-131` | Click only |
| Loading fighter art | `main.ts:407-470` | Silent |
| Versus screen | `versusScreen.ts:32-40` (`skip.focus()` causes an incidental `menuMove` click) | Accidental click only. No VS slam or name calls. |
| Entrance / intro ("GET READY") | `render.ts:345-348`; `animationEvents.ts:18-21`; entrance clips on 159 atlases | Silent |
| Countdown 3 / 2 / 1 / FIGHT! | `fightCountdown.ts:15-23` | **Silent.** See the next row. |
| `roundStart` synth | `main.ts:195` | Plays when `presentation.phase` goes `intro`→`fight`. During the countdown that happens at countdown frame 52, while "3" is still on screen. Combat (and "FIGHT!") arrives at frame 180. **So the cue fires about 2.1 s before FIGHT!** On the story-intro path (`main.ts:1293`) it fires at countdown start. |
| Round N (best of 3) | `matchRules.ts:65`; `main.ts:1317-1322` (versus screen again) | `roundStart` synth (same timing issue) |
| Timer | `render.ts:307` (`matchDepth.remaining`) | **No low-time warning or tick** |
| Health | `render.ts` `health()` (around line 127) | **No low-health cue** |
| Meter full | `render.ts:141` ("TEAM SPECIAL READY") | Only if it came from a clean finish (`charge`) |
| Combo counter | `render.ts:319-327` | **Silent** |
| Notice banners | `render.ts:331-336` | Only THROW BREAK (`tech`) |
| Pause | `main.ts:622-628` → `showOverlay` (`main.ts:566-583`) | Click from button focus only. No pause sound and no music duck (music keeps playing). |
| Pause-menu song picker | `main.ts:726` | Click |
| KO | `step.ts:385`; `main.ts:1354-1371` | `ko_01.mp3` |
| KO slow-mo | `main.ts:1389, 1410-1413` (20 frames at 0.4×) | No audio treatment (no pitch-down or low-pass) |
| KO / DOUBLE K.O. / TIME banner | `render.ts:349-353` (`drawKoBanner`) | Double KO: `ko` only. TIME: **nothing**. |
| Perfect | Not implemented (no check for `hp === startHp`) | — |
| Time-up draw | `matchRules.ts:40-45` | **Silent** (winner 2 → no win or lose) |
| Round win / loss | `audioEvents.ts:139-141` | `win`/`lose` synth 0.45 s after the winner is set. Local versus always plays `win` (`main.ts:198`). |
| Match result screen | `main.ts:1325-1341` (`showOverlay` YOU WIN / YOU LOSE / PLAYER n WINS / MATCH DRAWN) | Music stops (`fightMusicCue` `fightOver`). Only the focus click. No result jingle beyond the round win/lose. |
| Rematch / restart | `main.ts:650-663` | Click |
| Tutorial lesson cleared / complete | `main.ts:1487, 1491` | `charge` / `win` |
| Training / practice | `training.ts`; dummy refill at `step.ts:394` | Silent |
| CPU mode | Same flow as above | Same |
| Story map, dialogs, cutscenes | `storyMode.ts`, `campaignMap.ts`, `storyDialogueView.ts`, `*Cutscene.ts` | `story` synth loop. No dialogue blips, no node-select or recruit fanfare, no cutscene SFX. |
| Story boss fights | `storyBoss.ts:289-330` | **Silent** except KO and win |
| Hub reward / relic toast | `main.ts:256` (`hubToast`) | Silent |
| Online: connecting / queued | `main.ts:1124, 1145` | Silent |
| Online: opponent found | `main.ts:1177` | **Silent** |
| Online: rematch requested / declined | `main.ts:1117, 1121` | Silent |
| Online: connection lost / failed / desync / forfeit | `main.ts:1125-1127`; `onlineMatch.ts:205-210`; `onlineFailureText` `main.ts:1149-1165` | Silent |
| Online: reconnecting / stalled | `main.ts:1254` (status label only); `onlineMatch.ts:191` | Silent |
| Online: result and wager payout | `main.ts:1226-1250` (`showOnlineResult`) | Silent (Tickets ± text only) |

---

### 4. Animation-synced opportunities

Pose slots (`src/poseAtlas.ts:11-19`):

```
guard, breathe, walkNear, passNear, walkFar, passFar, dash, jumpAnticipation, airRise, airFall,
crouchLanding, punchWindup, punchExtended, punchRecover, upperWindup, uppercut, kickChamber,
kickHalf, kickFull, kickRecover, sweep, sweepRecover, airKickChamber, airKickFull, hit, block,
grabReach, grabHold, throwRelease, powerCharge, powerRelease, special
```

Atlas clips (`animationEvents.ts:2-8`; counts are from `public/fighters/pose-atlas.json`, 275 atlases):

| Group | Clip | Atlases |
|---|---|---|
| Event | `intro` | 260 |
| Event | `special` | 260 |
| Event | `cast` | 260 |
| Event | `recoil` | 260 |
| Event | `defeat` | 260 |
| Action | `dash` | 156 |
| Action | `jump` | 156 |
| Action | `heavy` | 156 |
| Action | `airKick` | 156 |
| Action | `victory` | 156 |
| Action | `signatureCast` | 0 |
| Assist | `assistEnter` / `assistAttack` / `assistExit` / `assistVictory` | 4 each |
| Identity | `entrance` | 159 |
| Identity | `death` | 159 |
| Identity | `ranged` | 134 |

All 275 atlases have `walkFrames`. `walkCycleDistance` is 112 px for 256 atlases, 64 for 17 and 176 for 2.

| Opportunity | Sim or render hook | Notes |
|---|---|---|
| **Footsteps (walk)** | `poseAtlas.ts:90` `walking(f)`; `:165-167` accumulates `travel` by dx; `:148` picks walkNear, passNear, walkFar, passFar by `phase*4` | Footfalls land on the **contact poses**, when `phase` crosses 0 and 0.5 of `cycle`. That is every 56 px at cycle 112, or about 11 frames at walk speed 5.06 px/f, about 5.4 steps/s. The same rule can run in the audio tracker from `f.x` deltas while grounded, `!move`, `!stun`, `!dash`, `|vx| > .5` and not crouching. It needs `atlas.cycle`, so expose it. |
| **Run** | `step.ts:177-178` (`runDirection`, ×1.35 speed) | A faster footstep cadence plus a cloth whoosh |
| **Jump takeoff** | `combat.ts:238-251` (`vy = -jump`, `y -= 1`); `jumpAnticipation` slot while `jumpDelay > 0` (`poseAtlas.ts:146`) | Detect grounded → airborne with `vy < 0` and `reaction === null`. The launcher chase-jump (`vy = -17`) can get a distinct sound. |
| **Landing** | `step.ts:202-206`; render `landedAt` (`poseAtlas.ts:168`) shows `crouchLanding` for 3 frames | Detect airborne → grounded without a knockdown |
| **Dash** | `combat.ts:323-330` | Has a sound already. The `dash` clip covers 156 atlases. |
| **Knockdown / body fall** | `step.ts:208-214` (`hit` effect at FLOOR-8; `reaction.phase='down'`) | Today it plays the medium-punch clip. It needs a real thud or body-drop, possibly scaled by fall `vy`. |
| **Launch / juggle airborne** | `combat.ts:178-185, 201` (`reaction.kind 'launch'`) | A rising whoosh |
| **Wake-up** | `step.ts:139` (`down`→`rise`), `:140` (`rise`→null); render `crouchLanding` for t<4 (`poseAtlas.ts:93`) | Quick rise (`riseDelay 6`) and delayed rise (24) are sampled at `step.ts:209`. A tech-roll style sound would reward the quick rise. |
| **Wall stop** | `step.ts:184-185` (clamp at `fighterWall`) | No wall bounce exists. A wall thud is possible when a knockdown flight is clamped (`reaction.phase === 'flight'` and `nextX !== f.x`). |
| **Throw slam** | `combat.ts:104-117` (`phase hold`→`release`, damage at the release frame); poses `grabReach`, `grabHold`, `throwRelease`; back throw lift at `step.ts:179-182` | Replace the three punch clips with catch, release slam and body-fall |
| **Block push** | `combat.ts:147` (`b.vx = a.facing*push*blockPush`) | Optional: a foot-slide scrape scaled by push |
| **Hit recoil** | `recoil` clip; `combat.ts:201` | Vocal hurt grunt (light or heavy) |
| **Team Special contacts** | `COMBAT_STYLES[id].specialFrames` (contact ticks); partner assist plan `teamSpecial.ts:17-45` (enter, contact, retreat) | Per-contact impacts by family; assist enter and exit whooshes |
| **Projectile cast** | `step.ts:286` (`attack.t === m.startup`); `cast` and `ranged` clips; `castFrame()` | Cast voice or charge before startup |
| **Entrance / victory / death** | `presentation` intro (52 f), outro (96 f), `entranceFrame`/`deathFrame` (`animationEvents.ts:32-41`); `poseAtlas.ts:432-435` | Entrance sting, victory pose sting, death collapse thud on a `deathFrame` key cel |
| **Idle breathe** | `poseAtlas.ts:550-552` (36 f alternation) | Not needed |

Frame-event hook. The cleanest place is a render-side `AnimationSoundTracker` next to `SoundTracker`. Two options:
- It reads `getPoseAtlasDebug(f, frame)` (`poseAtlas.ts:581`, which returns `slot`, `name`, `walkPhase`, `sequence`, `frameIndex`) and fires on key cels: walk contact cels, `crouchLanding` entry, a `death` cel index, and so on.
- It derives the same from `CombatState` diffs. That is deterministic and rollback-friendly, with the same age guard as section 1.5.

Either way it must stay outside `src/sim/`.

---

### 5. Top 25 missing or wrong sounds, ranked by gameplay impact

| # | Sound | Where to hook it | Why |
|---|---|---|---|
| 1 | **Split swing from impact** (swing-only whooshes plus separate light, medium, heavy impact layers) | `audioEvents.ts:79-89, 124`; `combatSfx.ts:20-25` | Whiffs and blocks currently play the full "hit" clip, so the player cannot hear whether an attack landed. This is the core feedback of a fighting game. |
| 2 | **Real body-fall / knockdown thud** | `step.ts:208-214`; `audioEvents.ts:117-118` | Every knockdown currently plays the medium-punch clip |
| 3 | **Clean throw sequence** (catch, slam, body-fall) | `combat.ts:103-117`; `audioEvents.ts:91` | A throw plays light punch, grab, light punch, medium punch today |
| 4 | **Counter-hit sting** | `combat.ts:161, 216` (colour `#ff8844`) | A distinct reward cue. Counter-hit is invisible to audio today. |
| 5 | **Countdown 3/2/1 ticks and "FIGHT!" (announcer or sting); fix `roundStart` timing** | `fightCountdown.ts:19-23`; `main.ts:195` | `roundStart` fires about 2 s before FIGHT! |
| 6 | **KO impact + announcer "K.O." / "DOUBLE K.O." + slow-mo audio** (pitch or low-pass during `koSlow`) | `step.ts:385`; `main.ts:1410-1413`; `render.ts:352` | Climax moment |
| 7 | **Family-based Team Special start and impact clips** for the 228 fighters without their own file | `combatSfx.ts:40-81`; needs an `id → family` table (section 2) | 89% of the roster shares one `atk_special_01` |
| 8 | **Projectile family sounds** by shape (orb, ring, spark, prism, coin, drop, beam, boomerang, arcing) | `step.ts:286-307`; `COMBAT_STYLES[id].projectile` | Every projectile uses `atk_ranged_01` |
| 9 | **Story boss fight SFX**: auto-fire, beam, ball, telegraph warning, hazard spawn, blast, boss hit | `storyBoss.ts:289-330` | An entire mode is silent apart from KO and win |
| 10 | **Jump takeoff and landing** | `combat.ts:238-251`; `step.ts:202-206` | Movement feel; currently silent |
| 11 | **Time-up "TIME" call and draw sting** | `matchRules.ts:40-45`; `render.ts:351-352` | Time-up with even HP is fully silent |
| 12 | **Timer low warning** (last 10 s ticks) | `render.ts:307`; `matchDepth.remaining` | Best-of-3 and story chapter clock |
| 13 | **Meter full / "TEAM SPECIAL READY"** on any path to 3 pips, plus per-pip gain | `matchRules.ts:28-35`; `render.ts:141` | Silent when meter comes from damage or guard |
| 14 | **Fighter vocal grunts**: attack kiai and hurt (light or heavy), KO scream, per voice type | Move start / `damage()` / KO hooks above; only `retain.wav` exists today | Character identity across 255 fighters. Also route `characterVoice.ts` through the effects bus; it ignores the volume sliders. |
| 15 | **Footsteps** (walk and run cadence) | `poseAtlas.ts:90,148,165-167` or derive from `f.x` | Grounding and immersion |
| 16 | **Round / match win jingles and announcer** ("Round 1", "You Win", "Player 2 Wins", "Perfect") | `matchRules.ts:46-65`; `main.ts:1317-1341` | Synth arpeggios only today, and the same on every round |
| 17 | **Versus screen slam and name calls** | `versusScreen.ts:32-40` | Silent apart from the accidental focus click |
| 18 | **Character select**: distinct cursor, lock-in (per-fighter name or voice), random roll, partner confirm, start-fight sting | `selectionMenu.ts:96-104, 36`; `partnerPicker.ts:63-64` | One click sound is used for everything |
| 19 | **Combo counter ticks and combo-end** ("CLEAN FINISH" sting) | `combat.ts:17-37, 203`; `render.ts:319-327` | Rewards routing |
| 20 | **Wake-up / quick-rise / delayed-rise** cues | `step.ts:139-140, 209` | Teaches the hidden quick-rise rule |
| 21 | **Chip damage and blocked-projectile variant**, plus a just-defend parry ring layered on block push | `combat.ts:143-158`; `audioEvents.ts:34` | Guard feedback |
| 22 | **Projectile clash / cancel** | `geometry.ts:58-66` | Silent today |
| 23 | **Pause open and close, with music duck** | `main.ts:622-628, 566-583` | Music keeps playing at full level while paused |
| 24 | **Online lobby cues**: match found, opponent ready, rematch accepted or declined, connection lost or desync, wager won or lost | `main.ts:1117-1177, 1226-1250`; `onlineMatch.ts:205-210` | Player may be alt-tabbed while queueing |
| 25 | **Low-health heartbeat or alarm, and stage ambience beds** (crowd, wind, water per zone) | `render.ts` `health()`; `stageGroups.ts` zones | Tension and atmosphere |

Lesser items: launch whoosh, wall thud on knockdown flight, juggle-cap sting, slow and drain power cues, simultaneous-grab clash, run loop, dialogue text blips, story-map node and recruit fanfare, hub ticket toast chime. `ko_02.mp3` ships but is unused.

#### Implementation notes for the audio agent

- Keep every trigger in presentation, either `SoundTracker` or a sibling tracker. The sim must stay audio-free: `hashState` covers the whole state, and the hub runs the same sim.
- Add an age guard to move cues: voice a move only if `t <= 2` or `3` when first seen, and key it by `(slot, id, frame - t)`. That stops late and duplicate whooshes after a rollback. It does not mute mispredictions.
- For announcer and UI cues online, prefer the confirmed-event observer in `onlineMatch.ts:105-121`. Extend `OnlineEvent` with round, time and meter-full events.
- A per-fighter special family table can live next to `FIGHTER_SPECIAL_FILES` in `combatSfx.ts`. Keep the 27 bespoke files as overrides and use the family as the fallback.

---

## Part 3 — Arenas, story, bosses, menus, arcade

Repo: worktree `audio-immersive-sound-29130c`, HEAD `3ec67bce` (== `main` == `origin/main`). Read-only audit.

### 0. Music assets (public/audio/music)

| file | zone field | BPM | bars | loop s | playback gain |
|---|---|---|---|---|---|
| trenches_fight_loop_6min.mp3 | trenches | 128 | 192 | 360.0 | 1 |
| city_house_loop_6min.mp3 | circuit | 125 | 192 | 368.64 | 1 |
| yacht_groove_loop_6min.mp3 | yacht | 125 | 192 | 368.64 | 1.0471 (+0.4 dB) |
| ranch_country_loop_6min.mp3 | ranch | 125 | 192 | 368.64 | 1 |
| castle_vampire_loop_6min.mp3 | throne | 125 | 192 | 368.64 | 1 |
| bar_rock_loop_5min.mp3 | bar | 125 | 160 | 307.2 | 1 |
| hatchery_alien_loop_6min.mp3 | hatchery | 125 | 192 | 368.64 | 0.944 (-0.5 dB) |
| verse_alien_loop_6min.mp3 | verse | 125 | 192 | 368.64 | 1 |
| menu_theme_loop.mp3 (music_manifest.json) | menus | 125 | 30 | 57.6 | - |

All 48 kHz stereo, 192 kbps, 1105-sample MP3 priming, loudness around -12.3 LUFS, true peak -1.0 to -1.4 dBTP. Only Trenches is 128 BPM;
everything else is 125 BPM (useful for beat-synced stingers/ambience). `music_manifest.json` also documents `../sfx/ui_select.mp3`
(the single UI click). The music JSONs are excluded from `dist/` (vite.config.ts DIST_EXCLUDE `audio/music/*.json`), so runtime code
hard-codes loop lengths in `src/audio.ts` (FIGHT_BED_SPECS).

Three tracks exist in the engine (`MusicTrack = 'menu' | 'fight' | 'story'`, src/audio.ts:12):
- `menu` -> menu_theme_loop.mp3 (synth fallback `SONGS.menu`).
- `fight` -> the zone's recorded bed (synth `SONGS.fight` fallback when the file fails, or bed `synth`).
- `story` -> **synth only** (`SONGS.story`, 104 BPM triangle pattern, src/audio.ts:316). There is no recorded story-map/cutscene music.

### 1. Arenas / stages

#### Counts
`STAGES` in `src/stage.ts:186` has **121 entries**, all selectable in free play (README's "70 selectable arenas" is stale; the
README elsewhere says "121 installed backgrounds"). The fighter select shows 8 zone buttons, then the zone's variations
(`src/selectionMenu.ts:48-49`, filtered by `stageZone`).

| zone id | menu name | arenas | music bed |
|---|---|---|---|
| trenches | The Trenches | 15 | trenches |
| circuit | The City | 19 (incl. `retro` Neon Tomorrow + 3 retro variants) | city |
| yacht | The Yacht | 15 | yacht |
| ranch | The Ranch | 13 | ranch |
| throne | The Castle | 19 (incl. `castle` Moonkeep Castle + 3 castle variants) | castle |
| bar | The Bar | 13 | bar |
| hatchery | The Hatchery | 12 | hatchery |
| verse | The Verse | 15 | verse |

#### Stage -> zone -> music mapping (code)
1. `stageZone(id)` - `src/stageGroups.ts:12`: follows `parent`, maps `retro -> circuit`, `castle -> throne`, base zone ids map to
   themselves, other stages are resolved by matching their image against `STORY_LOCATIONS` (`src/stageVariants.ts:12`).
2. `ZONE_BEDS` / `fightBedForZone(zone)` - `src/audio.ts:166-169`: `{trenches, yacht, circuit->city, throne->castle, verse, bar, ranch, hatchery}`; anything else -> `'synth'`.
3. `FIGHT_BED_SPECS` - `src/audio.ts:153-162`: bed -> mp3 path, loop length, encoder delay, gain. `LONG_FIGHT_BEDS` (:164) keeps only one decoded.
4. Per-frame selection: `updateAudio()` - `src/main.ts:180-196`: `bed = online ? fightBedForZone(stageZone(currentStage)) : fightSongs.bedFor(currentStage)`.
5. `fightSongs` (pause-menu song override) - `src/fightSong.ts:42` `bedFor()` returns the pause-menu pick if the same stage+zone, else the zone bed.
6. Preload: `audio.prepareBed(fightSongs.bedFor(setup.stage))` `src/main.ts:425` (local) and `audio.prepareBed(fightBedForZone(stageZone(stage)))` `src/main.ts:1179` (online).

**Every arena resolves to one of the 8 recorded beds.** No arena/zone is without its own music. There is no per-arena music: all
15-19 arenas in a zone share the zone loop. `retro` (Neon Tomorrow, retrofuturistic city) uses City; `castle` (Moonkeep Castle courtyard)
uses Castle. The synth fight fallback is only reached if a file fails to decode.

Stage art is static images (`drawStage` in src/stage.ts:417 just draws a picture); there are no animated weather/crowd systems to hook.
Arena names carry the mood (storm, rain, snow, night, forge...) and can drive per-arena ambience variants.

#### Zone soundscapes (ambience bed proposals)

- **Trenches** (Mudline Trenches, "city below"; drainage floodgates, canal underpasses, scrapyards, pump stations, monsoon/floodwall variants):
  dripping and running water in concrete culverts, distant sluice/pump machinery hum, metal creaks and scrap clanks, low city rumble from above,
  occasional rain (Violet Monsoon, Rainworks Spillway, Winter Floodwall = wind).
- **City / Circuit** (Circuit Gate challenge gate, maglev terminal, control bunker, night market, skyrail, data vault, arcade, power grid; Retro neon city):
  urban traffic wash, maglev whoosh pass-bys, electrical hum/neon buzz, PA chimes and announcements, crowd murmur at markets/plazas, fountain water at Ion Plaza,
  rain on glass for Jade Rain/Stormlit Arcade, server-room fans in Data Vault/bunker.
- **Yacht / Tidebreak Marina** ("$Bitcoin Yacht Party"; piers, sun deck, dry dock, salon, helipad, regatta, storm deck):
  lapping waves against hulls, gulls, rigging/halyard clinks, creaking docks, distant party crowd and muffled music for salon/club variants, wind gusts on helipad,
  full storm (rain + thunder + heavy surf) for Upper deck in a storm / Sapphire Squall, night crickets-free quiet harbour for Moonlit Dry Dock / Silver Moon Berth.
- **Ranch** (Sproto Ranch sunset farmstead; barn, paddock, farmhouse yard, orchard, windmill, creek, hayfields, stable):
  wind through grass, birdsong (day), crickets/frogs (night: Moonlit Creek, Moonflower Stable), distant cattle/horse, windmill creak (Stormwind Mill), creek babble,
  barn wood creaks and lantern hiss, rain for Emerald Rain Paddock, cold wind for Frostblue Homestead.
- **Castle / Throne** (Crown Relay Chamber "relay throne", Moonkeep courtyard; great hall, armory forge, snow battlements, glass garden, chainforge, chapel, clockwork library, frost bastion):
  large stone-hall reverb tail, torch/brazier crackle, distant bells/choir pad, forge hammer + bellows (Chainforge, Armory, Furnace relay vault), clock ticking gears (Royal Library),
  howling wind and snow (Battlements, Frostglass, Azure Snow Court), electrical relay hum (power conduit gallery, relay chamber) for the "relay" sci-fi twist.
- **Bar / HPOS10i Club** (neon nightlife; cellar, patio, games room, treehouse exterior, neon lounge, blue terrace, vinyl room, last call):
  indoor crowd walla, glass clinks, bottle sets, pool balls in Games Room, muffled bass through walls, vinyl crackle in Magenta Vinyl Room; exterior patios: night insects,
  outdoor chatter, distant traffic; morning courtyard: birds, quiet sweeping.
- **Hatchery** ("alien hive before the Verse"; spore grove, amber egg cathedral, pearl incubation chamber, root reservoir, molting hall, broodpool, chrysalis garden):
  wet organic squelches, slow heartbeat-like pulses from eggs, insectile chittering/clicks, bubbling fluid, dripping resin, low drone; bioluminescent spore grove = airy shimmering pads.
- **Verse** ("final gateway"; asteroid causeway, crystal cavern, dimensional sea, starbridge, event horizon observatory, gravity archive, aurora terrace, shattered sun dial):
  deep space drone/sub-rumble, crystalline resonant tones (cavern, starbridge), cosmic wind, gravitational warble/doppler sweeps (event horizon), faint radio static,
  shimmering aurora pads; very little "real" sound, more synthetic tonal bed.

#### Story scenery vs stage id (important for ambience keying)
In story fights `currentStage` is always the chapter's base stage (`trenches`, `circuit`, `yacht`, `ranch`, `throne`, `bar`, `hatchery`, `verse`),
while the background is a *story location* (`storyLocationForEncounter`, `src/main.ts:429`; `setActiveStoryLocation`, `STORY_LOCATIONS` in
`src/stageVariants.ts:12`). 112 story locations: trenches 14, circuit 14, retro 3, yacht 14, throne 14, castle 3, verse 14, ranch 12, bar 13, hatchery 11.
An ambience system keyed only on `currentStage` would play the same bed for every story fight in a chapter; key it on the active story
location (title/image) when present, else the stage, if per-scene weather (storm/rain/snow/night) is wanted. Music stays per-zone.

### Full arena list

#### The Trenches (zone id `trenches`, 15 arenas) -> bed `trenches` = trenches_fight_loop_6min.mp3 (128 BPM, 192 bars, 360 s)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `trenches` | Mudline Trenches | The Trenches / city below | ch 1 |
| `rainworks` | Rainworks Spillway | Trenches / Rainworks Spillway |  |
| `scrapyard` | Copperbone Scrapyard | Trenches / Copperbone Scrapyard |  |
| `rustcanal` | Rustwater Canal | Trenches / Rustwater Canal |  |
| `ashstation` | Ashfall Pump Station | Trenches / Ashfall Pump Station |  |
| `culvertgarden` | Culvert Wildgarden | Trenches / Culvert Wildgarden |  |
| `00-trenches-drainage-floodgate` | Drainage floodgate | Trenches / Drainage floodgate |  parent trenches |
| `01-trenches-sun-baked-scrapworks` | Sun-baked scrapworks | Trenches / Sun-baked scrapworks |  parent trenches |
| `02-trenches-canal-underpass` | Canal underpass | Trenches / Canal underpass |  parent trenches |
| `nov04-trenches-1` | Copper Dawn | Trenches / Copper Dawn |  parent trenches |
| `nov04-trenches-2` | Violet Monsoon | Trenches / Violet Monsoon |  parent trenches |
| `nov04-trenches-3` | Verdant Reclamation | Trenches / Verdant Reclamation |  parent trenches |
| `nov04-trenches-4` | Ember Shift | Trenches / Ember Shift |  parent trenches |
| `nov04-trenches-5` | Winter Floodwall | Trenches / Winter Floodwall |  parent trenches |
| `nov04-trenches-6` | Cobalt Blackout | Trenches / Cobalt Blackout |  parent trenches |

#### The City (zone id `circuit`, 19 arenas) -> bed `city` = city_house_loop_6min.mp3 (125 BPM, 192 bars, 368.64 s)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `circuit` | Circuit Gate | The City / challenge gate | ch 2 |
| `retro` | Neon Tomorrow | Retrofuturistic city | ch 2 |
| `skyrail` | Skyrail Junction | Circuit / Skyrail Junction |  |
| `nightmarket` | Neon Night Market | Circuit / Neon Night Market |  |
| `datavault` | Municipal Data Vault | Circuit / Municipal Data Vault |  |
| `ionplaza` | Ion Fountain Plaza | Circuit / Ion Fountain Plaza |  |
| `stormarcade` | Stormlit Arcade | Circuit / Stormlit Arcade |  |
| `03-circuit-checkpoint-lockdown` | Checkpoint lockdown | Circuit / Checkpoint lockdown |  parent circuit |
| `04-circuit-daylight-maglev-terminal` | Daylight maglev terminal | Circuit / Daylight maglev terminal |  parent circuit |
| `05-circuit-underground-control-bunker` | Underground control bunker | Circuit / Underground control bunker |  parent circuit |
| `06-midnight-market-alley` | Midnight market alley | Retro / Midnight market alley |  parent retro |
| `07-antenna-rooftop-at-dawn` | Antenna rooftop at dawn | Retro / Antenna rooftop at dawn |  parent retro |
| `08-night-transit-tunnel` | Night transit tunnel | Retro / Night transit tunnel |  parent retro |
| `nov04-circuit-1` | Roseglass Commute | Circuit / Roseglass Commute |  parent circuit |
| `nov04-circuit-2` | Jade Rain District | Circuit / Jade Rain District |  parent circuit |
| `nov04-circuit-3` | Amber Data Exchange | Circuit / Amber Data Exchange |  parent circuit |
| `nov04-circuit-4` | Ultraviolet Overpass | Circuit / Ultraviolet Overpass |  parent circuit |
| `nov04-circuit-5` | Pearl Cloud Terminal | Circuit / Pearl Cloud Terminal |  parent circuit |
| `nov04-circuit-6` | Crimson Power Grid | Circuit / Crimson Power Grid |  parent circuit |

#### The Yacht (Tidebreak Marina) (zone id `yacht`, 15 arenas) -> bed `yacht` = yacht_groove_loop_6min.mp3 (125 BPM, 192 bars, gain 1.047)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `yacht` | Tidebreak Marina | $Bitcoin Yacht Party | ch 3 |
| `sundeck` | Gilded Sun Deck | Yacht / Gilded Sun Deck |  |
| `drydock` | Moonlit Dry Dock | Yacht / Moonlit Dry Dock |  |
| `coralsalon` | Coral Glass Salon | Yacht / Coral Glass Salon |  |
| `helipad` | Oceanwind Helipad | Yacht / Oceanwind Helipad |  |
| `regatta` | Regatta Anchorage | Yacht / Regatta Anchorage |  |
| `09-sunlit-cargo-pier` | Sunlit cargo pier | Yacht / Sunlit cargo pier |  parent yacht |
| `10-upper-deck-in-a-storm` | Upper deck in a storm | Yacht / Upper deck in a storm |  parent yacht |
| `11-grand-salon-after-dark` | Grand salon after dark | Yacht / Grand salon after dark |  parent yacht |
| `nov04-yacht-1` | Apricot Departure | Yacht / Apricot Departure |  parent yacht |
| `nov04-yacht-2` | Sapphire Squall | Yacht / Sapphire Squall |  parent yacht |
| `nov04-yacht-3` | Coral Horizon | Yacht / Coral Horizon |  parent yacht |
| `nov04-yacht-4` | Seafoam Lagoon | Yacht / Seafoam Lagoon |  parent yacht |
| `nov04-yacht-5` | Silver Moon Berth | Yacht / Silver Moon Berth |  parent yacht |
| `nov04-yacht-6` | Golden Regatta Club | Yacht / Golden Regatta Club |  parent yacht |

#### The Ranch (zone id `ranch`, 13 arenas) -> bed `ranch` = ranch_country_loop_6min.mp3 (125 BPM, 192 bars)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `ranch` | Sproto Ranch | Sproto Ranch / sunset farmstead | ch 4 |
| `21-ranch-lantern-lit-barn` | Lantern-lit barn | Ranch / Lantern-lit barn |  parent ranch |
| `22-ranch-green-paddock-at-midday` | Green paddock at midday | Ranch / Green paddock at midday |  parent ranch |
| `23-ranch-dusty-farmhouse-yard` | Dusty farmhouse yard | Ranch / Dusty farmhouse yard |  parent ranch |
| `ranch-orchard` | Dawn Orchard | Ranch / Dawn Orchard |  parent ranch |
| `ranch-windmill` | Stormwind Mill | Ranch / Stormwind Mill |  parent ranch |
| `ranch-creek` | Moonlit Creek Crossing | Ranch / Moonlit Creek Crossing |  parent ranch |
| `nov04-ranch-1` | Lavender Hayfields | Ranch / Lavender Hayfields |  parent ranch |
| `nov04-ranch-2` | Emerald Rain Paddock | Ranch / Emerald Rain Paddock |  parent ranch |
| `nov04-ranch-3` | Russet Harvest Yard | Ranch / Russet Harvest Yard |  parent ranch |
| `nov04-ranch-4` | Frostblue Homestead | Ranch / Frostblue Homestead |  parent ranch |
| `nov04-ranch-5` | Honeywind Pasture | Ranch / Honeywind Pasture |  parent ranch |
| `nov04-ranch-6` | Moonflower Stable | Ranch / Moonflower Stable |  parent ranch |

#### The Castle (zone id `throne`, 19 arenas) -> bed `castle` = castle_vampire_loop_6min.mp3 (125 BPM, 192 bars)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `throne` | Crown Relay Chamber | The Castle / relay throne | ch 5 |
| `castle` | Moonkeep Castle | Castle courtyard | ch 5 |
| `glassgarden` | Royal Glass Garden | Throne / Royal Glass Garden |  |
| `chainforge` | Crown Chainforge | Throne / Crown Chainforge |  |
| `lunarchapel` | Lunar Relay Chapel | Throne / Lunar Relay Chapel |  |
| `royallibrary` | Clockwork Royal Library | Throne / Clockwork Royal Library |  |
| `frostbastion` | Frostglass Bastion | Throne / Frostglass Bastion |  |
| `12-throne-furnace-relay-vault` | Furnace relay vault | Throne / Furnace relay vault |  parent throne |
| `13-throne-power-conduit-gallery` | Power conduit gallery | Throne / Power conduit gallery |  parent throne |
| `14-throne-broken-crown-sanctuary` | Broken crown sanctuary | Throne / Broken crown sanctuary |  parent throne |
| `15-castle-stained-glass-great-hall` | Stained-glass great hall | Castle / Stained-glass great hall |  parent castle |
| `16-castle-smoky-armory-forge` | Smoky armory forge | Castle / Smoky armory forge |  parent castle |
| `17-castle-snow-swept-battlements` | Snow-swept battlements | Castle / Snow-swept battlements |  parent castle |
| `nov04-throne-1` | Ruby Coronation Hall | Throne / Ruby Coronation Hall |  parent throne |
| `nov04-throne-2` | Azure Snow Court | Throne / Azure Snow Court |  parent throne |
| `nov04-throne-3` | Jade Relay Sanctum | Throne / Jade Relay Sanctum |  parent throne |
| `nov04-throne-4` | Rose Quartz Battlement | Throne / Rose Quartz Battlement |  parent throne |
| `nov04-throne-5` | Amber Armory Vault | Throne / Amber Armory Vault |  parent throne |
| `nov04-throne-6` | Amethyst Eclipse Terrace | Throne / Amethyst Eclipse Terrace |  parent throne |

#### The Bar (HPOS10i Club) (zone id `bar`, 13 arenas) -> bed `bar` = bar_rock_loop_5min.mp3 (125 BPM, 160 bars, 307.2 s)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `bar` | HPOS10i Club (Bar) | HPOS10i Club / neon nightlife | ch 6 |
| `cellar` | Bottle Vault Cellar | The Bar / Bottle Vault Cellar |  |
| `rooftop` | Oakshade Patio | The Bar / Oakshade Patio |  |
| `backstage` | Mural Games Room | The Bar / Mural Games Room |  |
| `lanterncourt` | Treehouse Club Exterior | The Bar / Treehouse Club Exterior |  |
| `aquariumbar` | Neon Mural Lounge | The Bar / Neon Mural Lounge |  |
| `bluebar` | Blue Terrace Bar | Bar / Blue Terrace Bar |  |
| `nov04-bar-1` | Turquoise Afterhours | Bar / Turquoise Afterhours |  parent bar |
| `nov04-bar-2` | Papaya Sunset Patio | Bar / Papaya Sunset Patio |  parent bar |
| `nov04-bar-3` | Magenta Vinyl Room | Bar / Magenta Vinyl Room |  parent bar |
| `nov04-bar-4` | Sage Morning Courtyard | Bar / Sage Morning Courtyard |  parent bar |
| `nov04-bar-5` | Indigo Lantern Balcony | Bar / Indigo Lantern Balcony |  parent bar |
| `nov04-bar-6` | Copper Last Call | Bar / Copper Last Call |  parent bar |

#### The Hatchery (zone id `hatchery`, 12 arenas) -> bed `hatchery` = hatchery_alien_loop_6min.mp3 (125 BPM, 192 bars, gain 0.944)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `hatchery` | The Hatchery | The Hatchery / alien hive before the Verse | ch 7 |
| `sporegrove` | Bioluminescent Spore Grove | Hatchery / Bioluminescent Spore Grove |  |
| `ambernursery` | Amber Egg Cathedral | Hatchery / Amber Egg Cathedral |  |
| `pearlchamber` | Pearl Incubation Chamber | Hatchery / Pearl Incubation Chamber |  |
| `rootreservoir` | Root Reservoir | Hatchery / Root Reservoir |  |
| `moltinghall` | Molting Hall | Hatchery / Molting Hall |  |
| `nov04-hatchery-1` | Aquamarine Broodpool | Hatchery / Aquamarine Broodpool |  parent hatchery |
| `nov04-hatchery-2` | Amber Chrysalis Garden | Hatchery / Amber Chrysalis Garden |  parent hatchery |
| `nov04-hatchery-3` | Violet Spore Cathedral | Hatchery / Violet Spore Cathedral |  parent hatchery |
| `nov04-hatchery-4` | Pearl Molting Grotto | Hatchery / Pearl Molting Grotto |  parent hatchery |
| `nov04-hatchery-5` | Crimson Root Chamber | Hatchery / Crimson Root Chamber |  parent hatchery |
| `nov04-hatchery-6` | Mint Starlit Nursery | Hatchery / Mint Starlit Nursery |  parent hatchery |

#### The Verse (zone id `verse`, 15 arenas) -> bed `verse` = verse_alien_loop_6min.mp3 (125 BPM, 192 bars)

| id | name | theme | story chapter / parent |
|---|---|---|---|
| `verse` | Verse Gate | The Verse / final gateway | ch 8 |
| `starbridge` | Prismatic Starbridge | Verse / Prismatic Starbridge |  |
| `observatory` | Event Horizon Observatory | Verse / Event Horizon Observatory |  |
| `gravityarchive` | Gravity Archive | Verse / Gravity Archive |  |
| `auroragate` | Aurora Gate Terrace | Verse / Aurora Gate Terrace |  |
| `sundial` | Shattered Sun Dial | Verse / Shattered Sun Dial |  |
| `18-verse-red-sun-asteroid-causeway` | Red-sun asteroid causeway | Verse / Red-sun asteroid causeway |  parent verse |
| `19-verse-cosmic-crystal-cavern` | Cosmic crystal cavern | Verse / Cosmic crystal cavern |  parent verse |
| `20-verse-beyond-the-dimensional-sea` | Beyond the dimensional sea | Verse / Beyond the dimensional sea |  parent verse |
| `nov04-verse-1` | Golden Nebula Causeway | Verse / Golden Nebula Causeway |  parent verse |
| `nov04-verse-2` | Iceblue Event Horizon | Verse / Iceblue Event Horizon |  parent verse |
| `nov04-verse-3` | Scarlet Comet Observatory | Verse / Scarlet Comet Observatory |  parent verse |
| `nov04-verse-4` | Opal Aurora Bridge | Verse / Opal Aurora Bridge |  parent verse |
| `nov04-verse-5` | Emerald Dimensional Ruins | Verse / Emerald Dimensional Ruins |  parent verse |
| `nov04-verse-6` | Violet Final Threshold | Verse / Violet Final Threshold |  parent verse |
### 2. Story / campaign mode

#### Structure
- Source: `src/storyProgress.ts` (`campaignForStages`, `STORY_ENCOUNTERS`), `src/campaignRoster.ts` (curated rivals, `RELIC_GUARDIAN_RIVALS`),
  `src/storyMode.ts` (the `journey-dialog` UI, launch/result flow), `src/storyRules.ts` (chapter-end rule), `src/difficulty.ts` (CPU skill curve 2 -> 3.83, finale 3.95).
- **8 chapters = 8 zones = 8 story stages** (`STORY_STAGE_IDS`, `src/stage.ts:184`): Trenches -> City (circuit) -> Marina (yacht) -> Sproto Ranch -> Castle (throne) -> Bar -> Hatchery -> Verse.
- **248 encounters, 251 rivals**; all encounters of a chapter are contiguous and share one `encounter.stage` (only 7 stage switches across the route):

| ch | stage | encounters | notable |
|---|---|---|---|
| 1 | trenches | 1-36 | opening cutscene "Mud Wake" before enc 1; "First Quiet" after it; last: LoadTheBags (double-meter rule) |
| 2 | circuit | 37-72 | arrival cutscene "The Route"; last: sir bitcoin (low-gravity) |
| 3 | yacht | 73-108 | arrival "No Dock"; guardian Captain Green (enc 83); last: CryptoBoy (standard rules + 60 s clock) |
| 4 | ranch | 109-144 | arrival "Sunset That Does Not Move"; last: Otorps (sudden death, 300 HP) |
| 5 | throne | 145-181 | arrival "A Lot of Crown"; guardian Sun God (enc 156); last: Yusuf (reflect projectiles) |
| 6 | bar | 182-217 | arrival "A Copy of a Room"; guardian Pissing Sproto (enc 192); last: Sprotel Bitcoin (double meter) |
| 7 | hatchery | 218-246 | arrival "Waiting to Be Born"; Halloween 2008 (enc 223, Tidebreaker Belt); Golden Sproto (245); **Artdude -> Artchick gauntlet (246)**; chapter rule (low gravity) goes to the last non-transformed rival |
| 8 | verse | 247-248 | **Nick -> Juicy (247)**, **Morelight -> VMU final (248)** |

- Screens in the story dialog (`view` in storyMode.ts): `worlds` (story route + illustrated campaign map, `src/campaignMap.ts`), `levels` (free-play level select),
  `cutscenes` (cutscene viewer), `scene` (chapter slate / cutscene panels), `result` (encounter preview / win / loss). Cutscenes are panel slideshows
  (`src/storyCutscene.ts`, catalog `src/storyCutsceneCatalog.ts`: ~27 scenes incl. 6 chapter arrivals and `encounterVictories`). Dialogue text:
  `src/storyDialogue*.ts`. **None of these have any audio of their own** (no voice, no stingers); they sit under whatever music track is active.
- In-canvas boss cinematics (`src/storyAnimation.ts`: intro/boss/mecha/outro clips) play inside the fight view; music stays on `fight` during them
  (`fightOver` is false while `storyAnimation.active`, main.ts:189).

#### Where fights start/end
- Start: `storyMode.launch()` (storyMode.ts:85) -> hook `launch` (main.ts:705) -> `launchSelection(setup,isStory)` (main.ts:409) -> `updateStage(setup.stage)` (main.ts:396), versus card (`src/versusScreen.ts`), countdown (`src/fightCountdown.ts`).
- KO: `story.finishMatch(winner)` (saves the win at KO), then after the outro `story.onRoundEnd(winner)` (storyMode.ts:281) -> next bout (gauntlet), intro cutscene, victory cutscene, `showResult()`, or next-region `scene(next,true)`.

#### What plays now
- Story map / route / slate / cutscenes / result screens: `story` synth track (`fightMusicCue`, src/audio.ts:231-238: `storyOpen -> 'story'`), unless the fight carry applies.
- Fights: the zone's recorded loop. Result screen with nothing carried: music stops (`fightOver -> null`).
- Fight song restart: `startFightSample` always starts at `loopStart` (0) (src/audio.ts:619-638), so any track change restarts the song from the top.

#### Does main keep the zone's fight song playing between story fights? **YES**
Evidence:
- The user-branch commit `f7343334` ("Keep the zone's fight song playing between story fights", branch `claude/story-music-carry`) is **not** an ancestor of HEAD
  (`git merge-base --is-ancestor f7343334 HEAD` -> exit 1), but it was **squash-merged to main as `4d4ac4bf` (#67)** (`--is-ancestor 4d4ac4bf HEAD` -> exit 0;
  identical stat: audio.ts +6, main.ts, storyMode.ts, tests/audio-events.test.ts).
- Current code: `MusicCueInput.carryFight` + `if (input.carryFight) return { track: 'fight', bed }` placed **before** `storyOpen`/`fightOver` (src/audio.ts:228, 235);
  `story.musicCarry` getter (src/storyMode.ts:379) and `nextFightStage()` (storyMode.ts:61); `carryStage=nextFightStage(...)` at round end (storyMode.ts:285);
  consumed in `updateAudio()` (src/main.ts:185-190). Tests: tests/audio-events.test.ts:223-226, tests/fight-song.test.ts.
- **One change since #67:** PR #74 (`0e9af196`, pause-menu fight-song pick) replaced the zone-bed comparison
  `fightBedForZone(stageZone(carry)) === bed` with `fightSongs.sameArea(currentStage, carry)` (src/fightSong.ts:39), which requires the **same stage id and zone**,
  and added `!online`. In story this is equivalent, because every encounter of a chapter uses the same base stage id (scenery is separate), so consecutive story
  fights in a zone still carry. It would only differ if two different stage ids in one zone followed each other, which the campaign never does.
- When it carries: retry after a loss/draw, "Retry with easier CPU", next bout of a gauntlet, the "Next: <rival>" button within the same chapter, victory cutscenes
  (`encounterVictories`), the between-bout intro cutscenes `artchickBefore` and `vmu` (carryStage stays set during `showCutscene`), and the launch load.
- When it does **not** carry (song stops or switches to `story` synth, then restarts from bar 1): entering a new chapter (arrival scene), any `openingFor()` encounter
  (`openingCutscene` sets `carryStage=null`: Trenches opening, Nick/Juicy before, **Morelight before** - so moving from enc 247 to 248 inside the Verse restarts the song),
  after VMU (finale -> `null`), opening the story route/map, the cutscene viewer, `close()`, `leaveStory()`, and all online/free-play flows.

### 3. Bosses

#### Story bosses with transformed forms ("fixed-screen" shmup phases)
Defined in `src/storyAnimation.ts:13-24` (`storyAnimationPlan`) and `src/storyBoss.ts` (`BossForm = 'giant'|'mecha'|'dragon'|'juicy'|'art'|'vmu'`, attacks table, `formConfig` titles :103-110):

| encounter | bout 1 (normal fighter) | then | form title |
|---|---|---|---|
| 246 Hatchery (art gauntlet) | Artdude (sproto865) normal fight | Artchick (sproto943): normal fight -> clips `art-fusion`, `mega-woman-growth` -> form `art` | MEGA ARTCHICK |
| 247 Verse (nick-juicy gauntlet) | Nick: intro clip `nick-juicy`, normal fight -> `nick-mount` -> form `dragon`, outro `nick-flight` | Juicy (guest07): normal fight -> `juicy-robot` -> form `juicy` | NICK & DRAGON / JUICY MECHA |
| 248 Verse (final gauntlet) | Morelight (vela): normal fight -> `morelight-smoke` -> form `giant` -> `morelight-shrink`,`morelight-mecha` -> form `mecha` -> outro ejection/wizard/exit (+ cutscene "Here to Have Fun") | VMU (vaudream): after cutscene "Not in This Build", form `vmu` directly (blackout entry), outro `vmu-shield`,`vmu-black-hole`, then "White Step" ending | GIANT MORELIGHT, MORELIGHT MECHA, **VMU - FINAL BOSS** |

Phase logic: main.ts:1356-1371 (`nextPhase`: normal -> `boss`, `giant` -> `mecha`), `enterBoss()` main.ts:1274, blackout entry for VMU main.ts:1280-1284.
Each form has 1000 HP; every boss hit costs the player 200 of 1000; player weapons auto/beam/ball (`BOSS_PLAYER_DAMAGE`, storyBoss.ts:51).
Attacks cycle on a fixed period per form (`formConfig.period` 136-166 frames) with a **24-frame telegraph warning** before each volley
(storyBoss.ts:180-181, 300-304). **No HP-based enrage/desperation**; escalation is only the phase chain. Good hook points: form entry
(blackout/reveal), each volley warning, form defeat, final outro.
Morelight is a genuine 3-stage fight (fighter -> Giant -> Mecha); the final encounter overall is 5 stages (Morelight x3, VMU fighter-less form).

#### Other "boss" designations
- Hub `STORY_BOSSES` (`src/hub/config.ts:17`): Captain Green (enc 83, yacht), Sun God (156, throne), Pissing Sproto (192, bar) - Relic guardians, regular fights with their own victory cutscenes;
  Golden Sproto (rivet, enc 245); Artdude, Artchick, Nick, Juicy, Morelight, VMU. Paid 20 Tickets each per day.
- **Chapter-end rivals** (`src/storyRules.ts`, `chapterBossModifier` src/sim/matchRules.ts:78-80): last non-transformed rival of each chapter fights with a **60-second clock**
  and a rule: ch1 double-meter, ch2 low-gravity, ch3 none, ch4 sudden-death (300 HP), ch5 reflect-projectiles, ch6 double-meter, ch7 low-gravity.
  The clock (`matchDepth.remaining`, rendered at src/render.ts:307) is a natural "time running out" intensity trigger.

#### Round / final-round concepts (for a music intensity layer)
- Default free play ("classic"): single round, no timer.
- **Best of 3** (`rules: 'bo3'` in the fighter select, CPU and local versus only; main.ts:411): `MatchDepth` in src/sim/matchRules.ts:8-21 has `round`, `wins[2]`, `remaining`,
  `complete`. Match ends at 2 wins or 2 draws; `nextMatchRound()` sets the notice `ROUND n`. Final round = `round===3` or both `wins===1`; match point = either side at 1 win.
  These rounds also run a 60 s clock (`remaining = 60*TICK_RATE`).
- Story: always one round (chapter-end uses `rounds:false` + clock). Online: single round, no matchDepth (hub decides time-up).
- Existing cues: only `roundStart`, `ko`, `win`, `lose` synth one-shots (src/audio.ts:302-305, src/audioEvents.ts). No low-HP, final-round, match-point or timer-warning audio exists.

### 4. Menus & screens

| screen | rendered by | music now |
|---|---|---|
| Fighter select (main menu: stage zone rail + variations, rules, mode, CPU skill, roster) | `src/selectionMenu.ts` (`#selection-view`), styles `src/arcadeSelection.css`, `src/pixelUI.css`, `src/mysticUI.css` | menu |
| Partner select | `src/partnerPicker.ts` (`#partner-picker`) | menu (the picker hides `#selection-view` directly, partnerPicker.ts:117, without `selection.hide()`, so `selection.isOpen` stays true) |
| Versus card (pre-fight portraits) | `src/versusScreen.ts` | fight |
| 3-2-1 FIGHT countdown | `src/fightCountdown.ts` | fight (+ `roundStart`) |
| Fight HUD (health, meter, timer, notices) | `src/render.ts` (canvas), `#fight-view` in index.html | fight |
| Pause / result overlay (Resume, Restart, Main menu, Story worlds, Settings, Controller settings, Full screen, Send feedback, Return to hub, **Fight song** picker, move list) | `showOverlay` in `src/main.ts`, `#overlay`, move list `src/moveList.ts` | fight continues under pause; result -> stops |
| Settings / Controller settings dialog (volume sliders master/sfx/music, online delay, testing, bindings) | `#controls-dialog`, `src/main.ts` (showSettingsPage ~:738), `src/controlsStorage.ts` | unchanged (no cue) |
| Story dialog: route/map, level select, cutscene viewer, chapter slate, encounter preview, result | `src/storyMode.ts` (`#journey-dialog`), map `src/campaignMap.ts` (+ `campaignMapLayout.ts`, `campaignMapViewport.ts`, `campaignMap.css`) | story synth (or carried fight) |
| Story cutscenes (panel slideshows) | `src/storyCutscene.ts`, `src/storyCutsceneCatalog.ts`, per-scene scripts (`chapterCutscenes.ts`, `journeyCutscenes.ts`, `trenchesCutscene.ts`, `yannixCutscene.ts`, `artchickCutscenes.ts`, `nickJuicyCutscenes.ts`, `morelightCutscene.ts`, `morelightMechaCutscene.ts`, `vmuCutscene.ts`, `vmuAfterCutscene.ts`), CSS `storyCutscene.css` | story synth / carried fight |
| In-fight story cinematics & boss forms | `src/storyAnimation.ts`, `src/storyBoss.ts` | fight |
| Tutorial / training | `src/tutorial.ts`, `src/training.ts` | fight |
| Feedback window (N twice) | `src/feedback.ts` | music stops (`feedbackHold`) |
| Crash panel | `src/crashPanel.ts` | - |
| Hub toast | `hubToast` in `src/main.ts` | - |
| Full screen | `src/fullscreen.ts`, `src/fullscreen.css` | - |

UI SFX: every focus/click/change/cancel plays the recorded `ui_select.mp3` via `menuSound()` (main.ts:153-178).

### 5. Arcade mini-games (`public/arcade/`)

- **What:** three standalone, engine-less HTML5 canvas games plus a launcher page, all plain hand-written JS (no build, no TypeScript, no imports):
  - `index.html` "Sproto Arcade" launcher with three links.
  - `Tidebreak Marina/` - looping pier run-and-gun "loop test" (one level, checkpoint per lap).
  - `Box Barrage/` - 4-boss rush (Fat Head Dave, Halloween 2008, Big Swole, Bot Sales) with auto fire, tracking missile (C) and bomb (V); bosses have `phase`s.
  - `Campaign/` - "The Long Way Home", 99-backdrop run-and-gun with bosses and checkpoints.
  Each folder: `index.html`, `game.js` (15-24 KB), `assets.js`, `original-art.js`, `art/`, `fighters/`, `PLAY.txt` ("Extract the whole folder and open index.html ... runs offline").
- **Built/served:** nothing builds them. Vite copies `public/` verbatim, and `public/arcade` is not in `DIST_EXCLUDE`, so they ship at `/arcade/index.html`
  (README "Sproto Arcade" section, README.md:441-449). Not part of `npm run check`/tests.
- **Audio:** no audio files at all. Each `game.js` has one tiny WebAudio helper `sound(freq,end,length,volume)` = a single triangle oscillator pitch sweep
  straight to `audio.destination` (Tidebreak game.js:67, Campaign :79, Box Barrage :107), with an `AudioContext` created on first key press
  (Tidebreak :384, Campaign :429, Box Barrage :645). Call sites: Tidebreak 4, Campaign 6, Box Barrage 14 (jump, dash, spit/shot, hit, missile, bomb, boss phase change,
  floor-hazard warnings, boss defeat, weak-spot hit). No music, no volume control, no mute, not routed through `src/audio.ts`.
- **Linked from the main game?** No. Nothing in `src/`, `index.html` or the hub adapter references `/arcade`; it is reachable only by URL (README). (The "Sproto Arcade"
  in the Relic table refers to a separate hub game.)
- **Provenance / in scope?** Added by the owner in one commit `73074a96` (2026-11-02, "Add Sproto Arcade launcher and three playable modes"), then a reverted tweak.
  No README/VENDOR note naming an upstream source repo; `PLAY.txt` reads like a packaged offline download, and the Campaign PLAY.txt says the art comes
  from "Sproto Fighter's directional-spit build". They look like exported standalone builds rather than maintained sources. Modifying them is technically
  possible (plain JS) but they are outside the game, untested and unlinked; recommend treating them as **out of scope** for the main audio overhaul unless the owner
  asks (at most: swap the oscillator helper for shared sample one-shots).

### 6. Online play screens (sound-relevant)

All online UI is the pause overlay (`showOnlineOverlay`, src/main.ts:1166) driven by `OnlineMatch` phases (`src/net/onlineMatch.ts:12`:
`connecting | queued | starting | playing | finished | failed`):
- "Connecting to the hub..." (main.ts:1145), "Finding an opponent..." (queued, :1124; wager copy for 10-Ticket mode), "Rematch requested" / "No rematch" (:1117-1121),
- **"Opponent found!" / Loading fighters...** (`beginOnline`, :1177) - natural "match found" stinger point,
- versus card auto-skips after both READY + 2.5 s (:1200-1207),
- result "You win." / "You lose." / "Double knockout." with verified-outcome copy and Ticket deltas (`showOnlineResult`, :1235),
- failure/"Connection lost" overlays (:1125-1128).
Music during these (from `fightMusicCue` inputs): `selection.hide()` is called before queueing (:1144) and the story dialog is closed, so the cue is `fight`
for the *current* stage's bed while searching, and after `showOnlineResult` sets `started=false` the `fightOver` condition is false again, so the fight bed
keeps/returns rather than stopping. There is no dedicated lobby/queue music or match-found sound today (by code reading; not verified in a browser).
Online uses the zone bed only (`fightSongs` pick ignored, `carryFight` disabled for online).
