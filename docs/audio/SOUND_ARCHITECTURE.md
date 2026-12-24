# Sound architecture (2026-12-14, updated after the architecture pass)

Step B of the audio overhaul, and the design the code now follows. Inputs: the audit [SOUND_QA.md](SOUND_QA.md), the
lead's decisions, and `~/games/audio-overhaul/AUDIO_SPEC.md` §3–§9 (with the Sproto-Fighter section of
`ARCHITECTURE_REVIEW.md`). The repo's `AGENTS.md` wins over the spec. Line numbers in §1 are as of `3ec67bce`; the
rest of the doc names files and symbols. Where this doc and the code disagree, the code is right and this doc is stale.

Ground rules used throughout:
- `createAudio` is extended, not replaced. Every existing export, the saved `sproto-arena-audio` format (plus an
  optional `muted`), `fightMusicCue`, story music carry, loop regions and synth fallbacks keep working as before.
- `public/audio/music/*`, `music_manifest.json` and the 41 files in `public/audio/sfx/combat/` are not touched.
- Nothing in `src/sim/**` changes. Audio stays render-side and never feeds back: gameplay never awaits audio and never
  reads the audio clock, and an audio error never stops a frame (§2.5).
- New audio ships as MP3 at 48 kHz. The target was 9 MB; `tests/sound-catalog.test.ts` caps the delivered new files at 12 MB.

Contents: §1 starting point · §2 engine · §3 director · §4 event mapping · §5 bosses · §6 ducking and the KO ·
§7 manifest and catalog · §8 budget and robustness checks · §9 implementation plan (done) · §10 deviations from
AUDIO_SPEC §9 · §11 spec items not built yet.

---

## 1. Starting point (`3ec67bce`) and what replaced it

| Area | Before | Problem | Now |
|---|---|---|---|
| Graph | `sfx → sfxLimiter → master → ceiling` (`audio.ts:528-540`). Menu and fight loops straight into `master`; `musicBus` carried only the synth songs. | No single music node: music could not be ducked or filtered. No ui, voice or ambience bus. | §2.1: five buses, keyed ducks, bed low-pass. |
| Volume | `{master,sfx,music,mix:2}` under `sproto-arena-audio`. | Fine. `status().fightMusic` is asserted by `audio-smoke`. | Unchanged, plus a separate mute (§2.6). `fightMusic` still equals slider × trim. |
| Loading | Boot loaded the menu, the click and 12 shared clips; `prepareBed` / `prepareFighters` lazily; one long bed decoded. | No scopes for new files. | §2.2: scoped clip loader with its own decode queue; streamed beds on low-memory devices (§2.5). |
| Playback | `play(name)`: UI retrigger, 30 ms dedupe, synth fallback. | No limits, priority, stealing, round-robin or jitter. | §2.3: `playId` with all of these. |
| Events | `SoundTracker.collect` diffed the state. | Whiffs sounded like hits, blocks played the hit clip, a throw played 4 clips, body falls played `hitMedium`, no move age guard, KO on predicted state. | §4: `collectEvents` (second stream, `collect()` frozen). |
| Music logic | `fightMusicCue` from `updateAudio`; `roundStart` 2.1 s before FIGHT!. | No director, layers, stingers, low health, ducking or bar quantisation. Story music was the synth loop. | §3: `MusicDirector`; `vo_fight` on the FIGHT! frame; recorded story loop. |
| Voice | `retain.wav` through an `HTMLAudioElement`. | Ignored sliders and unlock. | `vo_retain` on the voice bus through the engine only (§2.3). |
| Hidden tab | `visibilitychange` only paused the game. | Music kept playing. | §2.5: fade, suspend, resume, fade in. |
| Bosses | `stepStoryBoss` pushed no effects. | Boss fights were silent apart from K.O. and win. | §4.5, §5. |

Correction to the audit: a boss volley's telegraph opens at `beat===24` and fires at `beat===76` (`storyBoss.ts:303-311`).
The warning therefore lasts **52 frames (0.87 s)**. "24" is the offset inside the period, not the telegraph length.

---

## 2. Engine (WP1, done: `src/audio.ts`, `src/audioEngine{Ducks,Pool,Guard,Unlock}.ts`, generated `src/soundCatalog.ts`)

### 2.1 Bus graph

```
 BEDS
 menuSrc → menuGain (vol.music) ───────────────┐
 fightSrc | stream → fightFade → fightLevel ───┤
 storySrc → fade → storyLevel (vol.music) ─────┼─→ bedSum → bedDuck → bedLowpass ──┐
 layerSrc → fade → layerLevel (vol.music) ─────┤                                   ├─→ musicMix ──────────┐
 synth songs → musicBus (vol.music × .5) ──────┘                                   │                      │
 STINGERS   chain → stingerGain (vol.music) → stingerDuck ─────────────────────────┘                      │
 AMBIENCE   bed, crowd, weather → fade → ambienceBus (vol.sfx × AMB_TRIM) → ambDuck ──────────────────────┤
 SFX        clips, synth voices, heartbeat → [gain → panner] → sfx (vol.sfx) → sfxLimiter ────────────────┤
 UI         clips → [gain → panner] → uiBus (vol.sfx) → sfxLimiter                                        │
 VOICE      announcer, vo_retain → gain → voiceBus (vol.sfx × VOICE_TRIM) ────────────────────────────────┤
                                                                                                          ▼
                master (vol.master, 0 while muted) → focus (hidden-tab fade) → ceiling (OUTPUT_LIMIT) → destination
```

- Only the ceiling connects to `ctx.destination`, and every sound (the synth fallbacks included) passes the master
  and the ceiling. `tests/audio-engine.test.ts` ("mixer graph") walks the graph to prove it. No other module creates an
  AudioContext.
- `[gain → panner]` chains come from `ChainPool` (`audioEnginePool.ts`): one gain, plus a `StereoPannerNode` only for a
  panned sound, reclaimed by time and reused (900 plays build at most 24 gains and 12 panners). Panned and unpanned
  chains are pooled apart, so an unpanned sound never loses the 3 dB of an equal-power centre.
- **Ducks are keyed and the deepest wins** (`DuckMixer`, `audioEngineDucks.ts`; AUDIO_SPEC §9). There is one duck
  node per path, `bedDuck`, `stingerDuck` and `ambDuck`, and each holds keyed envelopes (attack, hold, release, or a
  sustained level). The node's gain is the deepest active cut; a positive request (a swell) applies only while no key
  cuts, and only on ambience. The curve is written to the `AudioParam` only when a duck changes, as linear ramps
  through each envelope corner and midpoint; nothing runs per frame. This replaces the planned three series nodes
  (`duckScene`, `duckVoice`, `duckImpact`) and the `ambSustain` node, under which overlapping ducks multiplied
  (KO −30 dB plus announcer −6 dB was −36 dB; it is now −30 dB).
  - `bedDuck` keys: `sustained` (the director's `sceneDuckDb`), `scene` (the director's one-shots), `stinger`, `voice`, `impact`.
  - `stingerDuck` keys: `voice`, `impact` only. Stingers are never ducked by the scene or by another stinger.
  - `ambDuck` keys: `sustained` (the director's `ambienceDuckDb`), `oneshot` (KO near-silence, crowd swell).
- `bedLowpass` is a `BiquadFilterNode` (lowpass, Q 0.7) that sits at 20 kHz when idle and moves with a 0.15 s time
  constant going down and 0.3 s coming back. Only the beds pass through it; stingers bypass it and the scene duck, so a
  victory stinger is never muffled by the scene it ends.
- UI keeps going through `sfxLimiter`, so `UI_SELECT_GAIN = 3.2` keeps its calibration. "Never ducked" means it has no duck.
- Limiters: `SFX_LIMIT` (−10 dB, knee 30, 8:1, 3 ms / 150 ms) on sfx and ui, then `OUTPUT_LIMIT` (−1 dB, knee 2,
  20:1, 2 ms / 50 ms) as the ceiling. This is the calibrated mix, kept on purpose (§10 item 1).
- Slider mapping. There is no new slider, and `Volume`, `readVolume`, `DEFAULT_VOLUME` and `AUDIO_MIX_VERSION` stay
  the same apart from the optional `muted` flag (§2.6). Sliders are linear (§10 item 2).
  - music: beds, layers, story loop and stingers (`musicBus` at `volume.music × .5` for the synth songs, as before).
  - ambience: `volume.sfx × AMB_TRIM`, with `AMB_TRIM = 0.55` (−5.2 dB). The beds are mastered at −24 LUFS.
  - ui: `volume.sfx`. voice: `volume.sfx × VOICE_TRIM`, with `VOICE_TRIM = 0.9`.
  - `applyVolume()` sets every bus; the master ramps linearly over `MUTE_RAMP_SECONDS` (30 ms), so neither a slider
    move nor mute clicks.

### 2.2 Clip loader with scopes

- Each `SOUND_CATALOG` entry has a `scope`. A `clipRows` map (one row per file path) is separate from the bed slots and
  has its own decode queue with at most 2 decodes at once (`MAX_CLIP_DECODES`), so a 140 MB bed decode never holds up an
  announcer line. Rows that are wanted now decode first, then boot rows.
- Each row has a policy:
  - `legacy`: `audio/sfx/combat/*` and `ui_select.mp3` stay with their old loaders (the 12 shared clips at boot, a
    fighter's bespoke special on `prepareFighters`).
  - `resident`: decoded while its scope is required.
  - `stinger`: a music one-shot keeps its compressed bytes while in scope and decodes only when played; the PCM is
    dropped when it ends.
  - `wanted`: weather beds and the story-map loop keep their bytes in scope and decode only while the director plays
    them (the story scope stays required through story fights, where 23.6 MB of idle map-loop PCM would sit).
- The required set is `boot` + the caller's scopes (`requireScopes`, or the directive's `scopes`) + the coming
  match's fighter scopes + the prepared and playing zone + the scope of every loop the directive wants. It is
  recomputed only when an input changed (`requireScopes` compares the array by reference, then item by item), so it
  is free per frame. Anything outside the set loses its bytes and PCM, except a buffer that is playing.
- Failed files (§2.5): an HTTP error or a decode error is permanent for the session; a network error is fetched again
  only when its scope comes back.

| Scope | Contents (catalog ids) | Required by |
|---|---|---|
| `boot` | every `ui_*` except the story ones, every `vo_*` announcer line, movement, combat, KO, meter, crowd one-shots, timer and heartbeat sfx, the non-zone stingers (`versus`, `round_win`, `victory`, `defeat`, `perfect`, `time_up`, `final_round`, `story_encounter`, `chapter_clear`), the `atk_*` / `ko` / `ui_select` legacy clips | always |
| `zone:<zone>` (`trenches`, `circuit`, `yacht`, `throne`, `bar`, `verse`, `hatchery`, `ranch`) | `amb_<bed>`, `amb_crowd_<bed>`, `mus_layer_<bed>`, `mus_stinger_victory_<bed>` (and the bed-engine themes `mus_zone_*`, never loaded as clips) | `prepareBed` and the playing fight bed (engine); the stage zone and the recorded bed on screen (directive) |
| `weather` | `amb_weather_{rain,storm,snow_wind,night_insects}` | the directive, when the location or stage name has weather (`weatherFor`) |
| `fighter:<id>` | the 27 bespoke `special_*` clips; `vo_retain` (`fighter:michael`) | `prepareFighters` |
| `special:<family>`, `projectile:<family>` | `sfx_special_<family>_{activate,impact}`, `sfx_proj_<family>_{fire,impact}` | `prepareFighters`, through `fighterSoundIds(id)` |
| `boss` | the shared `sfx_boss_*` set, `mus_layer_boss`, `mus_stinger_boss_{intro,defeated}` | the directive, while `snapshot.boss !== null` (known at the versus card) |
| `boss:<form>` | `boss:mecha` servo and stomp, `boss:giant` step, `boss:dragon` roar | the directive, through `bossFormScopes(form)` (mecha, juicy and vmu add `boss:mecha`; giant and art add `boss:giant`; art adds `projectile:splat` for its paint-splat flavour) |
| `story` | `mus_story_map`, `ui_map_node_select`, `ui_chapter_unlock`, `ui_cutscene_swoosh`, `ui_dialog_blip` | the directive, while the track is `story` or the mode is story |

### 2.3 Playback, voice management and variation

- `playId(id, options)` plays a catalog id. Variants are a shuffled bag per id with no immediate repeat, also across a
  reshuffle, and no allocation once the bag exists.
- Rate is `(1 + (rng()*2−1) × pitchJitter) × options.rate`. `pitchJitter` comes from the catalog (0.06 for footsteps
  and impacts, 0.05 for swings and projectiles, 0.02–0.03 for UI, 0 for music, voice and one-off stings). Combo ticks
  pass `rate` to step up a semitone per hit.
- Gain is `gainDb + U(−j, +j)` with `j = gainJitterDb`, default 1.5 dB on the sfx bus and 0 elsewhere.
- Pan is `options.pan × PAN_SCALE` with `PAN_SCALE = 0.75` on the sfx and ui buses, so `panFor`'s ±0.8 becomes ±0.6.
  `panFor` itself stays as it is (`audio-events.test.ts` pins it). Legacy fallbacks keep ±0.8 (§10 item 11).
- Voices (`admit()`):
  - Limits: `maxInstances` per id from the catalog; `BUS_LIMITS` sfx 24, ui 6, voice 2, ambience 3, music 2; and
    `GLOBAL_VOICE_LIMIT = 32` over every bus.
  - A full id gives up its own oldest instance. A full bus, then the global cap, gives up its voice with the lowest
    priority, oldest among equals, provided that priority is not above the new sound's. With no such voice the new
    sound is dropped.
  - The victims are chosen first and stopped only once the new sound is accepted, so a refused sound stops nothing.
  - A stolen voice fades out over `STEAL_FADE_SECONDS` (15 ms), then stops.
  - Priorities come from the manifest (announcer 100, KO and boss events 90–100, specials 80–85, hits 75–80, throws
    and blocks 65–75, projectiles 60–65, swings 55–60, UI 30–70, movement 25–55, crowd 30–35, ambience 10–20).
- The same id twice inside `REPEAT_GAP_SECONDS` (25 ms) is one sound (an undelayed play only). `play(name)` keeps the
  same gap per `SoundName`.
- KO gate (`KO_GATE`): for 300 ms after `sfx_ko_impact`, or after a scene duck at −24 dB or deeper (the KO
  near-silence), new sfx under priority 60 are dropped, so the killing blow rings.
- Fallback chain (`playChain`), never throwing:
  1. a decoded variant of the entry;
  2. the entry's `fallback` catalog ids in turn (at most 8 hops; the test proves the chains are loop-free);
  3. a `synth` name: that synthesised voice only, never its recorded clip (a missing swing must not play a whole
     `atk_*` swing-and-impact clip);
  4. the `legacy` `SoundName` through the old `play()`, which uses the old clip or its synth voice;
  5. silence, logged once in dev.
  An event's own `legacy` relabels `lastSound` and replaces a legacy name the chain already has, but never adds a
  recorded fallback to an id whose manifest fallback is null (a missing body fall stays silent).
- Late starts: a stinger, or a voice-bus or music-bus line that has not decoded, is loaded on demand and still starts
  if it is at most `LATE_START_LIMIT` (0.75 s) late; later than that, its fallback plays.
- Legacy names keep working. `play('menuMove'|'menuConfirm'|'menuBack')` uses `ui_cursor` / `ui_confirm` / `ui_back`
  once delivered, else the shared `ui_select.mp3` click, else the synth blip. `main.ts`'s generic focus and click cues
  call `playId('ui_select' | 'ui_confirm' | 'ui_back', { legacy })`. `lastSound` stays the `SoundName`, so
  `audio-smoke` still sees `menuMove`.
- `vo_retain` (`fighters/voices/retain.wav`, unchanged) is the retain callout. `main.ts` wires
  `setRetainPlayer(() => audio.playId('vo_retain'))`; the engine loads the line on demand when Michael's scope did not.
  The old `HTMLAudioElement` path is gone: it played outside the mixer and ignored mute.
- `status()` reports, for QA and `audio-smoke` (`toMatchObject` tolerates extra fields): `context`, `unlocked`,
  `track`, `played`, `lastSound`, the menu and bed fields as before (`fightMusic`, `fightLoop`, `bedsHeld`, …),
  `bedStreaming`, `scopes`, `clipsDecoded`, `clipMB` (decoded catalog clips only), `clipsFailed`, `layer`, `ambience`,
  `crowd`, `weather`, `storyLoop`, `heartbeat`, `director`, `hidden`, `muted`,
  `duckDb: {scene, voice, impact, stinger, bed, stingerPath, ambience}`, `lowpassHz`, `voices`, `lastId`,
  `chainsCreated`, `chainsActive`.

### 2.4 Applying a directive

`direct(d)` runs once per frame:
0. The director hands back the same frozen object while nothing changed. Then only the upkeep runs (`fightBed`,
   `music`, the loops). An equal but new object is compared slot by slot: the wanted loops sit in six fixed slots, so
   no frame allocates (tested over 400 frames).
1. `fightBed(d.bed)` and `music(d.track)`: the existing functions, unchanged.
2. Story: when `track === 'story'` and `mus_story_map` has decoded, it loops on `storyLevel` (0.6 s fade in) and stops
   the synthesised `SONGS.story`, which plays until then and whenever the loop is planned or failed.
3. Ambience: three slots, `bed`, `crowd` and `weather`, each crossfading (linear, 1.5 s in, 1.0 s out) when its id changes.
4. Layer: `d.layer` set and not playing starts it at `layerEntry(bedClock, now, layerBpm)` (§3.3), at offset
   `(bar index mod 8) × layer bar` and rate `bedBpm / layerBpm`. A layer swap, a null layer or a new bed ends the old
   one at the next bed bar with a 0.25 s ramp.
5. Sustained levels: `sceneDuckDb` and `ambienceDuckDb` are the `sustained` keys, written only when they change, as
   linear ramps (`SUSTAIN_RAMP`: 0.1 s going down, 0.9 s coming back; ambience 0.3 s down). Low-pass:
   `d.lowpassHz ?? 20000`.
6. Scopes: `requireScopes(d.scopes)`.
7. One-shot ducks: each `d.ducks` request goes to its key (`scene`, `voice`, `impact` on the beds; `ambience` on
   ambience). `db` is the absolute level for that key; `release: 'bar'` holds until the next bed bar, then releases
   over 0.3 s (no bed clock: after the hold).
8. One-shots: `playEvents(d.cues)`.
9. Heartbeat: `d.heartbeat > 0` loops `sfx_heartbeat_loop` on the sfx bus at its catalog −8 dB (`HEARTBEAT_TRIM_DB` 0)
   with `playbackRate = d.heartbeat`.

Engine-side ducks (no director involved):
- Any voice-bus play ducks `voice` −6 dB, 30 ms attack, held for the clip, 300 ms release, on both music nodes.
- An entry with `duck: 'impact'` ducks `impact` −4 dB, 10 ms attack, 250 ms hold, 300 ms release, at most one per
  400 ms, on both music nodes.
- An entry with `duck: { bedDb }`, or any other music-bus one-shot, ducks the beds under the `stinger` key
  (`STINGER_DUCK`: −8 dB, 50 ms, held for the clip, 500 ms). So a stinger played outside the director (the chapter-clear
  stinger from `storyMode`) still dips the bed, and never lifts a deeper duck.

### 2.5 Robustness

- **Unlock.** `unlock()` is idempotent and returns at once on a running context, so it is safe on every gesture and on
  every frame a pad button goes down. It creates the context (48 kHz, else the default rate) and the graph inside
  `try/catch`: on failure the game runs silent and the next gesture tries again. It resumes from any state but
  `running` (iOS reports `interrupted`), and never while the tab is hidden. A `statechange` listener resumes a
  context that has run before when it stops while visible. `main.ts` registers `pointerdown`, `keydown`, `touchend`
  and `click` on `window` (capture, passive, never removed). A controller press calls `unlock()` from the pad poll on
  each new press; if sound is still off 800 ms later, a one-time "Sound is off" toast says to press a key or click.
  `bindAudioUnlock` / `UNLOCK_EVENTS` (`audioEngineUnlock.ts`, adding `pointerup` and `mousedown`) are exported for
  other hosts; `main.ts` does not use them.
- **iOS return.** `createSoundOffNotice` (`audioGuard.ts`): if sound was running when the page was hidden and the
  context is still suspended or interrupted 800 ms after it returns (`visibilitychange`, or a `pageshow` from the
  back/forward cache), the player is told once to tap or press a key.
- **Hidden tab.** `setHidden(true)` fades `focus` to 0 over 50 ms, then suspends. `setHidden(false)` resumes only a
  context that has run before (it never unlocks early) and fades in over 150 ms.
- **Guard.** Every public method of the engine is wrapped twice: `guardApi` inside `createAudio` (a throw is logged
  once per method and answered with a safe default: `false`, `null`, the last status) and `guardMethods` in `main.ts`.
  Promise callbacks and timers go through `safely()`. `updateAudio` runs the snapshot, director and trackers under
  `guardAudio`; each distinct error is logged once (`AUDIO_ERROR_LIMIT` 50 distinct, then counted) and exposed as
  `neonRelay.audioErrors()`. The director and the trackers also catch internally and never throw.
- **Failed files.** An HTTP error or a decode error marks the file dead: it is never fetched or decoded again, and its
  fallback chain plays. A network error is retried once its scope returns. `status().clipsFailed` counts them.
- **Streamed beds.** On phones, on devices short of memory (`lowMemory()` in `src/deviceProfile.ts`, which counts touch
  devices that hide their memory) and with data saving on, the arena beds play from a media element
  through a `MediaElementAudioSourceNode` into the same fade, level and duck chain, so the ~140 MB of bed PCM never
  exists. The engine wraps the element at the bed's musical length each frame and keeps the bar clock on it (§10 item
  6): drift over 0.08 s is corrected, and it pauses while the page is hidden. Two elements are opened in the first
  gesture, for iOS. Layers, ambience and stingers stay decoded. A stream error falls back to the synthesised fight loop.
  `status().bedStreaming` reports it.
- **Log.** `?audiolog=1` keeps up to `AUDIO_LOG_LIMIT` (500) entries in `window.__audioLog` (also `audio.log()`):
  `{ t, from, to, reason }` for director states, tracks, loops, ducks, the low-pass, context state and visibility.

### 2.6 Settings

The sound settings have Master, Effects and Music sliders and a "Mute all sound" checkbox (`#volume-muted`). Mute is a
separate flag (`Volume.muted`): the master ramps to 0 over 30 ms and back, the sliders keep their values (moving one
while muted leaves it muted), one-shots are skipped while muted, and the flag is saved with the volumes (old saves read
as unmuted).

---

## 3. Music director (WP2, done: `src/musicDirector.ts`, pure)

There is no Web Audio inside it and no DOM. `now` is passed in, so tests use a fake clock. `update(s)` returns a
`DirectorDirective` (a `MusicDirective` plus `tension: 'last_hit' | null`); the engine reads only the
`MusicDirective` fields. It never throws: odd snapshots (NaN health, unknown zone, form or winner) are read
defensively, a clock that runs backwards rebases every stored time, and a throw inside a frame keeps the cue's track
and bed and drops that frame's one-shots.

### 3.1 Input: `AudioSnapshot`, built in `main.ts`

`main.ts` rebuilds one snapshot object in place every frame (`audioSnapshot()`). The fields are in `src/audioTypes.ts`:
- `cue`: `fightMusicCue`'s input, unchanged.
- Screen state: `versusOpen` = `versus.isOpen`; `countdown` = `countdown.word`; `phase` = `presentation.phase`, or null
  when `!started`; `paused` = `started && !running && !resultShowing()`.
- `mode`: `online`, `story`, `tutorial`, else the match mode. `listener`: the seat online, null in local versus, else 0.
- `match` from `state.matchDepth`. Drawn rounds so far are
  `draws = (roundRecorded ? round : round − 1) − wins[0] − wins[1]`; `remaining` in seconds.
- Health: `hp` = `state.fighters[i].hp`, `maxHp` = `matchDepth.startHp` or 1000.
- `ko`: local, from `state.winner` (`byTime = notice === 'TIME'`), a new object only when it changes; online, only
  `confirmedKoInfo`, set from the confirmed `OnlineEvent` `{kind:'ko', winner, hp, byTime}`.
- `boss` (not online): `kind: 'chain'` when `storyAnimation.bossForm` or `storyBoss` is set; `kind: 'guardian'` when
  story is active and the rival is in `STORY_BOSSES`. `id` is `<kind>:<encounter id>` (stable across bouts and
  retries); `form` and `formStartedAt` from `storyBoss`; `transforming` = blackout, or the `boss` / `mecha` animation.
- `zone` = the stage's recorded bed in a match; `weather` = `weatherFor(story location subtitle ?? stage title, zone)`.

### 3.2 States, transitions and modifiers

`MusicState`: `silent | menu | story_map | versus | fight | final_round | boss_intro | boss_p1 | boss_p2 | ko | round_end | victory | defeat | draw_end | boss_defeated | carry`.

`track` and `bed` are **always copied from `fightMusicCue(s.cue)`**. The director never changes them, so story carry and
every `fight-song.test.ts` and `audio-events.test.ts` case hold by construction; `tests/music-director.test.ts` checks
it over every combination of the cue's inputs.

Stingers never overlap: each one waits for the one playing (`stingerUntil`). Every stinger has a duck
(`STINGER_DUCKS`); it is sent as a `scene` one-shot on the frame the stinger starts, and skipped when the sustained
level already holds the bed at or below it, or no track plays (§6).

| From | To | Condition | On entry |
|---|---|---|---|
| any | `silent` | `cue.feedbackHold` | everything off; scopes kept; edges that happen meanwhile fire after it |
| any | `menu` / `story_map` | `fightMusicCue` track `menu` / `story` | layer, ambience and heartbeat off; low health, last hit and boss intros forgotten |
| no card answered yet | `versus` | `started && versusOpen`, once per card, no boss to introduce | `mus_stinger_versus`, or `mus_stinger_story_encounter` for a story card opened from the menu or map; zone ambience, no crowd |
| no card answered yet | `boss_intro` | the card of a guardian, or of a chain's first bout (once per chain id) | `mus_stinger_boss_intro` + `sfx_boss_intro_roar`; bed held at −18 dB |
| versus, menu, story_map, round_end, carry, results | `fight` / `final_round` / `boss_p1` / `boss_p2` | `fightStarting`: started, card closed, no KO, phase `fight` or a countdown word | a boss form → `boss_p2`; a boss fighter bout → `boss_p1`; `intense(s)` → `final_round` + `mus_stinger_final_round`; else `fight` |
| boss_intro | `boss_p1` / `boss_p2` | ≥ `BOSS_INTRO_SECONDS` (2.4 s), card closed, phase intro or fight or a countdown word | a −18 dB scene one-shot released on the next bar |
| fight | `final_round` | `intense(s)`, latched until the KO | `mus_stinger_final_round`; layer `mus_layer_<bed>` from the next bar |
| boss_p1 | `boss_p2` | guardian: rival health < 40 % (`GUARDIAN_P2_AT`) | `sfx_boss_phase_riser`, `sfx_boss_transform_hit` at +2.4 s, `RISER_DUCK` −12 dB until the hit, released on the bar; layer `mus_layer_boss` |
| a fight state or ko | `boss_p2` | chain: `boss.transforming` rises (a form reveal after a won bout, or a second transform) | `sfx_boss_phase_riser` (from a KO: at KO + 0.6 s, after the near-silence); bed held at −18 dB (first form) or −12 dB (second) while transforming; at the end `sfx_boss_transform_hit` and a one-shot at that depth released on the bar |
| boss_defeated, silent, menu, … | `boss_p2` | VMU blackout: `transforming` rises outside a fight | `mus_stinger_boss_intro` + `sfx_boss_intro_roar`; bed −18 dB; ambience off through the blackout; released on the bar, no transform hit |
| fight, final_round, boss_p1, boss_p2 | `ko` | a KO edge (online: confirmed only) | KO timeline (§6). Time-out: `mus_stinger_time_up` instead of the boom. Perfect (the listener, or anyone in local versus, wins at full health; not chains): `mus_stinger_perfect` at +1.3 s |
| same | `boss_defeated` | the listener wins on a last form (`vmu`, `mecha`, `art`, `dragon`, `juicy`) | KO timeline with `sfx_boss_defeat_explosion` (+0.22 s; VMU +0.30 s) and `mus_stinger_boss_defeated` at +1.2 s |
| ko | `round_end` | best-of-3 not complete, ≥ 1.3 s after the KO | `mus_stinger_round_win` if the listener won (any win in local versus) and no perfect stinger played; nothing on a lost round |
| ko | `victory` / `defeat` / `draw_end` | phase `result`, ≥ 0.5 s after the KO | `mus_stinger_victory_<zone>` (no zone: `mus_stinger_victory`), plus `sfx_crowd_cheer` 0.2 s after it for a guardian in the yacht or bar; `mus_stinger_defeat`; a draw has none. The winner of a best-of-3 comes from the round wins |
| victory, defeat, draw_end, boss_defeated | `carry` | `cue.carryFight`, once the stinger has played | the bed continues, no layer, ambience on |

`intense(s)`:
- Best-of-3 (`match.rounds`): only a true final round, both sides at one win (1–1). Match point alone and drawn rounds
  are not.
- Otherwise (story, online, classic, chapter clock): `min(hp/maxHp) < 0.35`, or `match.remaining < 15` s.

Modifiers (in the fight states `fight`, `final_round`, `boss_p1`, `boss_p2`):
- **Low health** (listener only): enter below 25 %, exit above 30 % (`LOW_HEALTH_AT` / `LOW_HEALTH_EXIT`). Low-pass
  1.2 kHz and the heartbeat at `1 + 0.25 × (1 − share/0.25)`, between 1 and 1.25.
- **Last-hit tension**: when a K.O. would decide the match (`koDecides`: a single-round fight, a boss form, or a
  best-of-3 round the other side wins the match with), a deciding side at or below 12 % health (`LAST_HIT_AT`; exit at
  16 %) is one heavy hit from the end. The bed's sustained level goes to −4 dB at most and the heartbeat runs at 1.25
  for every listener. Off in dummy, guard and tutorial, between fights and during a transform; it ends at the KO frame,
  where the near-silence takes over.
- **Pause** (any on-screen state): music −8 dB under a 900 Hz low-pass (the lower one wins with low health), ambience −10 dB.

Sustained bed level (`sceneDuckDb`) is the deepest of: `boss_intro` −18; `ko` and `boss_defeated` −12 (the KO outro);
`round_end` −8; a chain transform −18 or −12; last hit −4; pause −8.

Ambience: the zone bed plays from the versus card to the result (and on under carry). The zone crowd loop
(`amb_crowd_<bed>`) plays from FIGHT! to the result. The weather overlay follows the bed. Everything is off through the
VMU blackout.

Scopes in the directive: `boot`; `story` when the track is story or the mode is story; on screen, the stage zone, the
recorded bed's zone and `weather`; `boss` and the form scopes while a boss is set. The scopes array and the ambience
object are kept by reference while unchanged, and empty cue, duck and scope lists are shared frozen arrays.

### 3.3 Bar clock (pure; the engine uses the same maths)

```ts
export const BED_BPM: Record<RecordedBed, number> = { trenches: 128, city: 125, yacht: 125, castle: 125, verse: 125, bar: 125, ranch: 125, hatchery: 125 };
export function barPosition(c: BedClock, now: number) {
    const bar = 60 / c.bpm * c.beatsPerBar, len = c.loopEnd - c.loopStart;
    const pos = (((now - c.startedAt) % len) + len) % len;     // seconds into the musical loop
    return { bar, pos, index: Math.floor(pos / bar + 1e-6) };   // index 0 = loop downbeat
}
export function nextLayerStart(c: BedClock, now: number, lookahead = 0.05): { at: number; offset: number } {
    const { bar, pos, index } = barPosition(c, now);
    let next = index + 1, at = now + (next * bar - pos);
    if (at - now < lookahead) { next++; at += bar; }
    return { at, offset: (next % 8) * bar };                    // 8-bar layer, phase-locked to the bed's 8-bar grid
}
```

The engine's versions are `nextBedBar` and `layerEntry` in `src/audio.ts` (the same grid, plus the layer rate).
`startFightSample` records `startedAt = now` and the loop region; the bed starts at buffer offset `loopStart`.
`bedClock()` returns null when no recorded bed is playing; with no clock, layers do not start and `'bar'` releases fall
back to their hold. A streamed bed moves `startedAt` each time the engine wraps it.

Why the layer stays in phase:
- Every bed is a whole number of 8-bar phrases: 192, 192 and 160 bars.
- At 48 kHz, 368.64 s is 24 × 737,280 samples (the 125 BPM layer), 360 s is 24 × 720,000 (the 128 BPM layer), and 307.2 s is 20 × 737,280.
- So a sample-exact loop that starts at bed bar `n` with offset `(n mod 8)` bars stays in phase across the bed's wrap.

Layer files:
- Their region comes from `clipLoopRegion`, which uses the catalog `loop.seconds` (8 × 240 / bpm) and the 1105-sample
  priming. `tests/sound-catalog.test.ts` checks the length and that each bed loop is a whole number of layers.
- With a context that is not 48 kHz each start is re-aligned; drift is at most 1 sample per loop.

`mus_layer_boss` is written at 125 BPM. On a Trenches bed (128 BPM) the engine plays it at `playbackRate = 128/125`.
The layer is unpitched drums, so the 2.4 % speed-up is inaudible.

The story-map loop is 28 bars at 125 BPM (53.76 s). Ambience, crowd and weather beds loop at 28.5 s.

### 3.4 Coexisting with `fightMusicCue` and carry

- `fightMusicCue`, `MusicCueInput` and `carryFight` stay exported and unchanged. `updateAudio` calls
  `audio.direct(director.update(snapshot))`; the directive carries the identical `track` and `bed`.
- Under carry, the result screen keeps `track = 'fight'`. The director goes to `carry`: no layer, and the stinger plays
  ducked over the bed.
- Opening the story map switches to `story`: the recorded `mus_story_map`, with the synth as fallback. Cutscenes between
  fights that keep `carryStage` still carry the fight bed (`SOUND_QA` Part 3 §2).

---

## 4. Event mapping (WP3, done)

Ids and triggers per sound are in [SOUND_MAP.md](SOUND_MAP.md); this section is the detection logic.

### 4.1 `SoundTracker.collectEvents` (second output; legacy `collect()` frozen)

`collect()` keeps returning exactly the old `SoundCue[]` (`audio-events.test.ts` pins it; `combat-events.test.ts`
checks a golden run of 2224 events and that `collect()` is byte-identical with or without `collectEvents()` on the same
frame). One diff pass per frame feeds both. No `SoundName` and no file in `sfx/combat/` was added; new sounds are
catalog ids, and each event carries `legacy` where one fits. Online, `collectEvents` leaves out `sfx_ko_impact` and
turns the K.O.'d body's `ko` crash into `sfx_bodyfall`: `main.ts` plays `sfx_ko_impact` from the confirmed `ko` event.

| Event (detection) | Ids | Legacy |
|---|---|---|
| Move start: light, low, airLight / medium, airMedium, launcher / heavy, sweep, airHeavy | `sfx_whoosh_{light,medium,heavy}` (swing only; whiff, block and hit alike) | `whooshLight`… (fallback is the synth voice only) |
| Grab start with nothing caught | `sfx_whoosh_light` at 0.5 | `whooshLight` |
| Team Special start | the bespoke `special_*` clip, or `sfx_special_<family>_activate` | `teamSpecial` |
| Team Special contact (`special` effect) | `sfx_special_<family>_impact` (last contact at 1.25); none for a bespoke clip, which contains its contacts | — |
| Partner assist in / out | `sfx_assist_enter` / `sfx_assist_exit` | — |
| Bolt reaches startup | `sfx_proj_<family>_fire` | `shot` |
| Melee hit (`hit` with a striker; freeze 4/6/9) | `sfx_impact_{light,medium,heavy}` (always; no "attack covered" suppression) | `hitLight`… |
| Counter-hit (`hit` colour `#ff8844`) | adds `sfx_counter_hit`, and `sfx_crowd_gasp` at +0.1 s | — |
| Projectile hit (no melee striker) | `sfx_proj_<family>_impact` | `shotImpact` |
| Block / just-defend | `atk_block` / `atk_justdefend` only, no impact | `block` / `justDefend` |
| Chip (the defender loses health on a guarded frame) | adds `sfx_chip` at +30 ms | — |
| Throw catch (`throwState` null → set) | `sfx_throw_catch` | `throw` |
| Throw release (hold → release) | `sfx_throw_slam` (duck impact); the release hit and the thrown fighter's body fall are covered for 40 frames | `hitLight` |
| Throw break (`THROW BREAK` notice) | `atk_tech` | `tech` |
| Knockdown floor hit | `sfx_bodyfall`; a K.O.'d body lands with `ko` (ko_01) | `hitMedium` / `ko` |
| K.O. frame (winner set) | `sfx_ko_impact` (local; online from the confirmed event) | `ko` |
| Jump (grounded → airborne, `vy < 0`, no reaction) | `sfx_jump` (launcher chase-jump at 1.2) | — |
| Land (airborne → grounded, not a knockdown) | `sfx_land` | — |
| Footsteps (grounded, no move or reaction, not dashing) | `sfx_footstep` per 56 px walked, 0.45 (running 0.57) | — |
| Wake-up (down → rise) | `sfx_quick_rise` when `riseDelay ≤ 6`, else `sfx_wakeup` | — |
| Launch reaction (`vy ≤ −8`) / knockdown flight at the wall | `sfx_launch_whoosh` / `sfx_wall_thud` | — |
| Combo tick (combo rises to 2+) | `sfx_combo_tick`, a semitone up per hit (cap 12), 0.8; at 5+ `sfx_crowd_cheer` (240-frame cooldown) | — |
| Meter (pips rise) | clean finish to 3: `sfx_relay_ready` (+0.25 s); 3 otherwise: `sfx_meter_full`; else `sfx_meter_pip` | `charge` |
| Clean finish / dash / pumpkin | `atk_charge` / `atk_dash` / `sfx_proj_thrown_impact` | `charge` / `dash` / `shotImpact` |
| Projectile clash / reflect | `sfx_projectile_clash` / `sfx_projectile_reflect` | — |
| Low timer (each whole second ≤ 10) | `sfx_low_timer_tick` | — |
| KO, win/lose | **not** emitted here: the director and the announcer own them (§3.2, §4.3) | — |

`IGNORED_TRIGGERS` lists what is silent on purpose (`catScratch`, practice refill, juggle cap, block push, win/lose,
move recovery and cancels). The coverage test asserts that every effect kind is voiced or ignored and that every
emitted id is a catalog id.

### 4.2 Family classifiers (`src/specialFamily.ts`)

There is no element field in the data, so each fighter's Team Special family and projectile family were classified
once in [special_families.json](special_families.json) (rules and per-fighter results; summary in SOUND_MAP.md).
`scripts/build-special-families.mjs` copies them into `specialFamily.ts` as compact tables, and
`tests/special-family.test.ts` keeps the two in sync.
- 12 special families: fire, electric, water, ice, wind, shadow, holy, cash, toxic, cosmic, mech, martial. The 27
  fighters in `FIGHTER_SPECIAL_FILES` keep their bespoke clip (`specialFamily` is null for them); the other 228 get a family.
- 6 projectile families: energy, spark, shard, coin, splat, thrown (all shapes covered).
- `fighterSoundIds(id)` returns the activate (or bespoke) id, the impact id when there is one, and the two projectile
  ids; `prepareFighters` requires their scopes.

### 4.3 Announcer (`src/announcer.ts`, pure, `AnnouncerTracker.collect(s)`)

| Snapshot edge | Lines |
|---|---|
| Countdown `'3'` | `ui_countdown_tick`, plus best-of-3 `vo_round_1` / `vo_round_2`, or `vo_final_round` when `round ≥ 3` or wins are 1–1 (in place of "three"); single round `vo_count_3` |
| Countdown `'2'`, `'1'` | `ui_countdown_tick` + `vo_count_2` / `vo_count_1` |
| Countdown `'FIGHT!'` | `vo_fight`, legacy `roundStart` (the old early `play('roundStart')` is gone) |
| `ko` edge, by time | `sfx_time_buzzer`, `vo_time` at +0.10 s, then `vo_draw` at +1.0 s on a draw |
| `ko` edge, by K.O. | `vo_double_ko` (draw) or `vo_ko`, at +0.45 s |
| `ko` edge, winner at full health | `vo_perfect` at +1.3 s |
| Phase → `result`, match decided, not transforming | `vo_you_win` / `vo_you_lose` from the listener's side; local versus `vo_player_1_wins` / `vo_player_2_wins`; a drawn match `vo_draw` (not twice after a time-out draw); +0.35 s. Online only after a confirmed KO |
| A boss appears (a guardian at its card, each story form once its fight starts, never while transforming) | `vo_boss_warning` at +0.6 s |

Practice modes (dummy, guard, tutorial) get the countdown only. There is no `vo_continue` and no `vo_ready`: the game
has no continue screen, and the countdown voice replaces "get ready".

### 4.4 Rollback rules

Hit feel (swings, impacts, blocks, throws, movement) comes from **predicted** state, with these guards:
- effect keys by kind, coarse place (`round(x/16)`, `round(y/16)`) and birth frame, so a rebuilt spark moved a few
  pixels by a correction is not voiced again;
- effects older than 3 frames when first seen are silent (`EFFECT_AGE_LIMIT`);
- a move, throw or projectile first seen 4 or more frames after it began is a rollback rebuild and silent
  (`MOVE_AGE_LIMIT`); a move with the same slot and id within ±2 birth frames counts as already voiced;
- movement cues are skipped when the observed frame jumped by more than 3 (`MOVEMENT_GAP_LIMIT`);
- a frame read twice is silent; a reload and re-simulation of the same inputs adds nothing.

Announcer, KO near-silence, stingers and results come from **confirmed** state online: `OnlineEvent` `ko` carries
`winner`, `hp` and `byTime` (`net/onlineMatch.ts`, client only; the hub bundle is unaffected). A predicted KO that is
corrected away makes no call and no duck. The countdown is local presentation, so it is safe.

### 4.5 Story bosses (`src/bossSounds.ts`, pure, `BossSoundTracker.collect(state, boss)`)

`storyBoss.ts` is not edited; the tracker diffs the `StoryBoss` record it already keeps. Story bosses are local only.

| Detection | Ids |
|---|---|
| A new form (start, or giant → mecha) | its entry sound at +0.25 s (`FORM_ENTRY_SOUND`): dragon `sfx_boss_dragon_roar`; giant and art `sfx_boss_giant_step`; mecha and juicy `sfx_boss_mecha_stomp`; vmu `sfx_boss_mecha_servo` |
| `warning` null → set (beat 24, 52 frames before the shot) | `sfx_boss_telegraph` at the form's rate (`TELEGRAPH_RATE`: dragon 0.85, giant 0.8, mecha and juicy 1.0, art 1.1, vmu 1.2), plus the form's flavour (§5, `TELEGRAPH_FLAVOUR`) |
| A boss shot released (`bossHazard`, owner 1) | `sfx_boss_volley_missile` (missile), `_roller` (roller), else `_energy`; later shots of one volley at 0.7 |
| `blasts` grows | `sfx_boss_explosion_small` |
| `impacts` grows (a player shot hit the form) | `sfx_boss_hit` |
| The player's `bossAutoShot` / `bossBeam` / `bossBall` | `sfx_boss_player_shot` (0.35) / `_beam` / `_ball` |
| `shieldReadyAt` jumps | `sfx_boss_shield` |
| Player dash / air jump | `atk_dash` / `sfx_jump` (ground jumps come from `collectEvents`) |
| Player hp drops | `sfx_impact_heavy` + `sfx_counter_hit` at 0.6 |

Owned elsewhere: the director plays `sfx_boss_intro_roar`, `sfx_boss_phase_riser`, `sfx_boss_transform_hit`,
`sfx_boss_defeat_explosion` and the stingers; the announcer plays `vo_boss_warning`; `main.ts` plays `sfx_boss_blackout`
where the VMU blackout starts.

### 4.6 UI cues (WP4, done: `src/uiSounds.ts` + menu files)

`uiSound(id)` dispatches `CustomEvent('sproto-ui-sound', {detail: {id, …}})`, so the menu files never import audio code
(`uiSounds.ts` imports nothing). `installUiSounds(audio, gate)` adds the one listener; `main.ts` calls it, and the gate
notes the cue so the generic focus or click cue of the same press stays quiet. That goes by the press, not the clock:
the generic cues are held until the code that played the cue has returned (and, for a click, until the click is over).
Code that goes on with the press after an `await` notes it again first (`beforeStory`, which opens the story map).

| Action | Id | Trigger |
|---|---|---|
| Focus move, slider (generic) | `ui_select` (legacy `menuMove`) | `main.ts` `focusin` / `change` |
| Button press / back (generic) | `ui_confirm` / `ui_back` (legacy `menuConfirm` / `menuBack`) | `main.ts` `click`, `sproto-menu-ui` |
| Roster or partner cursor | `ui_cursor` (legacy `menuMove`) | `selectionMenu.ts`, `partnerPicker.ts` |
| Pick fighter or rival, partner confirm / back | `ui_lock_in` / `ui_back` | `selectionMenu.ts`, `partnerPicker.ts` |
| Random fighter or stage | `ui_random_roll` | `selectionMenu.ts` |
| Pause open / resume | `ui_pause_open` / `ui_pause_close` (once each) | `main.ts` `pause`, `start` |
| Opponent found / connection lost or forfeit | `ui_match_found` / `ui_connection_lost` | `main.ts` online flow |
| Result tally (local, online, story) | `ui_result_tally` | `main.ts`, `storyMode.ts` |
| Hub reward toast, story rewards | `ui_reward_chime` | `main.ts`, `storyMode.ts` |
| Story map node | `ui_map_node_select` | `campaignMap.ts` |
| Chapter arrival | `mus_stinger_chapter_clear` + `ui_chapter_unlock` | `storyMode.ts` |
| Cutscene panel advance / text reveal | `ui_cutscene_swoosh` / `ui_dialog_blip` (at most one per 60 ms) | `storyCutscene.ts` |
| Versus card | `ui_versus_slam` (the director adds the stinger) | `versusScreen.ts` |

`UI_SOUND_IDS` is checked against the catalog (`ui` bus, or the listed exception `mus_stinger_chapter_clear`), and
every `uiSound('…')` literal in `src/` is a UI sound id (`tests/ui-sounds.test.ts`).

---

## 5. Boss tension plan

Layers: `Z` is `mus_layer_<zone>` and `B` is `mus_layer_boss`. "KO timeline" is §6. "Flavour" is the form sound added to
each telegraph (`TELEGRAPH_FLAVOUR`); "entry" is the form's own sound when it appears (`FORM_ENTRY_SOUND`).

| Boss (encounter) | Intro | Phases | Final blow / defeat |
|---|---|---|---|
| **Artdude → MEGA ARTCHICK** (246, Hatchery) | Versus of Artdude: `boss_intro` (−18 dB, boss sting, roar), `vo_boss_warning`, then Z from FIGHT!. | Artdude and Artchick bouts: Z (same bed, so the layer stays phase-locked). `art-fusion` / `mega-woman-growth`: riser, −18 dB, transform hit and release on the bar. MEGA ARTCHICK form: B. Entry: giant step. Flavour: paint splat (`sfx_proj_splat_impact`, telegraph rate 1.1; the art form loads `projectile:splat`). | KO near-silence → `sfx_boss_defeat_explosion` → `mus_stinger_boss_defeated`. |
| **Nick → NICK & DRAGON** (247 bout 1, Verse) | `boss_intro` at versus. | Nick fighter: Z. `nick-mount`: riser, −18 dB. Dragon form: B. Entry: dragon roar. Flavour: `sfx_boss_dragon_roar` on the Dragonfire and Wing-volley warnings. | Defeat explosion, boss-defeated stinger. |
| **Juicy → JUICY MECHA** (247 bout 2) | No second intro (one per chain id); `vo_boss_warning` when the form fight starts. | Juicy fighter: Z. `juicy-robot`: riser. Form: B. Entry: mecha stomp. Flavour: `sfx_boss_mecha_servo` on every warning; the cannons are its volleys. | Defeat explosion, stinger. |
| **Morelight → GIANT MORELIGHT** (248, Verse) | The `morelight` opening cutscene stops the carry, so the bed restarts. `boss_intro` at versus. | Fighter: Z. `morelight-smoke`: riser, −18 dB. Giant form: B. Entry: giant step. Flavour: `sfx_boss_giant_step` on the Ground-roll and Spit-missile-screen warnings. | No defeat yet: the giant's KO is a transform. |
| **MORELIGHT MECHA** (248) | — | `morelight-shrink` / `morelight-mecha`: second riser, −12 dB, B continues. Entry: mecha stomp. Flavour: servo, then stomp at +0.12 s. | Defeat explosion, `mus_stinger_boss_defeated`. |
| **VMU – FINAL BOSS** (248) | Blackout entry: `sfx_boss_blackout` (main.ts), bed −18 dB, ambience off, `mus_stinger_boss_intro` + `sfx_boss_intro_roar`, `vo_boss_warning`. Released on a bar when the form fight starts; no transform hit. | Straight to B. Low health below 25 % gives the 1.2 kHz low-pass and heartbeat; last-hit tension below 12 %. Entry: servo. Flavour: servo on every warning, `atk_charge` on the Laser burst (telegraph rate 1.2). | Near-silence held 300 ms (the longest), explosion at +0.30 s, `mus_stinger_boss_defeated`. |
| **Captain Green** (83, Yacht) | `boss_intro` at versus, `vo_boss_warning`. | Z from FIGHT!; below 40 % rival health: riser (−12 dB, `RISER_DUCK`), transform hit at +2.4 s, then B, released on the bar. | Normal KO timeline, `mus_stinger_victory_yacht`, then `sfx_crowd_cheer` 0.2 s after it. |
| **Sun God** (156, Castle) | Same. | Z, then B below 40 %. | KO, `mus_stinger_victory_castle`. |
| **Pissing Sproto** (192, Bar) | Same. | Z, then B below 40 %. | KO, `mus_stinger_victory_bar`, crowd cheer. |
| **Golden Sproto** (245, Hatchery) | Same. | Z, then B below 40 %. Its own `special_golden_sproto_crosscurrent_01` stays. | KO, `mus_stinger_victory_hatchery`. |

Chapter-end rivals (60 s clock, `storyRules.ts`) get no boss intro. Their layer starts when the timer goes below 15 s
or health goes below 35 %.

---

## 6. Ducking and the KO near-silence

All ducks are keyed and the deepest active one wins (§2.1). "Sustained" levels are the director's `sceneDuckDb` /
`ambienceDuckDb`, ramped linearly (0.1 s down, 0.9 s up; ambience 0.3 s down). `bar` means: held until the next bed
bar, then released over 0.3 s.

| Duck | Key (path) | Depth | Attack | Hold | Release |
|---|---|---|---|---|---|
| Announcer or character line (any voice-bus sound) | `voice` (beds and stingers) | −6 dB | 30 ms | line length | 300 ms |
| Heavy impact (`duck: 'impact'`: `sfx_ko_slowmo_boom`, `sfx_throw_slam`, `sfx_boss_phase_riser`, `sfx_boss_transform_hit`, `sfx_boss_defeat_explosion`) | `impact` (beds and stingers) | −4 dB | 10 ms | 250 ms | 300 ms, at most one per 400 ms |
| Stinger over a bed (`STINGER_DUCKS`; any music one-shot outside the director) | `scene` / `stinger` (beds) | −8 dB | 50 ms | stinger length | 500 ms |
| Boss intro stinger | sustained in `boss_intro`, then a `scene` one-shot | −18 dB | 80 ms | at least 2.4 s, until the fight starts | `bar` |
| Boss defeated stinger | sustained (KO outro) | −12 dB | — | the `boss_defeated` state | — |
| Guardian phase riser (`RISER_DUCK`) | `scene` | −12 dB | 80 ms | 2.4 s, until the transform hit | `bar` |
| Chain transform (`TRANSFORM_DUCK`) | sustained while transforming, then a `scene` one-shot | −18 dB first form and VMU entry, −12 dB second transform | 0.1 s ramp | while transforming | `bar` |
| KO near-silence (music and ambience) | `scene` + ambience `oneshot` | −30 dB | 10 ms | 220 ms (VMU 300 ms) | 300 ms |
| KO outro | sustained in `ko` / `boss_defeated` | −12 dB | 0.1 s ramp | the state | 0.9 s ramp |
| Between best-of-3 rounds | sustained in `round_end` | −8 dB | 0.1 s ramp | the state | 0.9 s ramp |
| Last-hit tension | sustained | −4 dB | 0.1 s ramp | while ≤ 12 % (exit 16 %) | 0.9 s ramp |
| Pause | sustained + low-pass 900 Hz; ambience sustained −10 dB | −8 dB | 0.1 s (ambience 0.3 s) | while paused | 0.9 s |
| Low health | low-pass 1.2 kHz | — | τ 0.15 s | below 25 %, until above 30 % | τ 0.3 s |
| KO crowd swell | ambience `oneshot` | +4 dB | 150 ms | 2 s | 1 s |

A stinger's duck is skipped when the sustained level is already at or below it, so a versus stinger over a boss intro
adds nothing, and a deeper duck is never lifted.

KO timeline. `t0` is the frame the KO is detected: locally the KO frame, online the confirmed event.

| t | What happens |
|---|---|
| 0 | `sfx_ko_impact` (the killing hit; the sfx bus is not ducked, §10 item 3). Music near-silence: `scene` −30 dB in 10 ms; ambience −30 dB the same way. The KO gate drops new sfx under priority 60 for 300 ms. Heartbeat, low-pass and last-hit tension end. Time-out instead: `sfx_time_buzzer` and `mus_stinger_time_up`. |
| 0.10 s | Time-out: `vo_time`. |
| 0.22 s | `sfx_ko_slowmo_boom` (impact duck), or `sfx_boss_defeat_explosion` on a boss defeat. The near-silence starts to release (VMU: both at 0.30 s). |
| 0.45 s | `vo_ko` / `vo_double_ko`. Its −6 dB voice duck is shallower than the −12 dB outro, so the bed stays at −12 dB. |
| 0.53 s | The near-silence has released to the outro level (−12 dB; ambience to 0). The crowd swell (+4 dB) starts on the ambience. |
| 0.9 s | `sfx_crowd_roar_ko` (not on a time-out). |
| 1.0 s | Time-out draw: `vo_draw`. |
| 1.2 s | Boss defeat: `mus_stinger_boss_defeated`. |
| 1.3 s | Perfect: `vo_perfect` and `mus_stinger_perfect`. Best-of-3 not complete: `round_end`, with `mus_stinger_round_win` for a won round (unless the perfect stinger played). |
| result (≥ 0.5 s; about 1.6 s locally) | The track goes null and the bed fades over 0.6 s as before; the zone victory or the defeat stinger plays at full level (queued after any stinger still playing), `vo_you_win` … at +0.35 s. Under carry the bed comes back from −8 dB for the stinger, then 0 dB. Ambience fades over 1 s. |

The body of a K.O.'d fighter landing plays `ko` (ko_01) when it hits the floor. Local KO slow-motion (20 frames at
0.4×) lasts about 0.83 s of real time, so the boom and the call land inside it. Online has no slow-motion.

---

## 7. Manifest and catalog

`docs/audio/sound_manifest.json` is the canonical record and is **not shipped**: it lives outside `public/`. It holds one
entry per id: `id`, `bus`, `group`, `files`, `variants`, `loop`, `priority`, `maxInstances`, `gainDb`, `pitchJitter`,
`scope`, `triggers`, `status`, `fallback`, `notes`, `source`, and where needed `duck`, `offset`, `legacy`,
`loopSeconds`, `qa`. `status` is `existing` (kept file, or a shared-pack file), `new` (made in the overhaul, delivered
or not) or `synth` (a code-only placeholder). 231 entries: 54 existing, 169 new, 8 synth.

`fallback` follows AUDIO_SPEC §9 (lead decision):
- `legacy:<SoundName>`: the old named sound through `play()`, its recorded clip or synth voice;
- `synth:<SoundName>`: that synthesised voice only, never its clip (the three swings);
- `synth:SONGS.<track>`: the synthesised song (the menu theme and the zone themes; the music engine owns it);
- a catalog id: play that id instead;
- `null` or no field: silence.
Seven entries still name a `synth_*` placeholder (`synth_win`, `synth_lose`, `synth_menu`, `synth_round_start`,
`synth_song_story`); the builder maps them to their legacy names (§11).

`src/soundCatalog.ts` is **generated** from the manifest by `scripts/build-sound-catalog.mjs` (`npm run audio:catalog`;
without `--write` it checks that the file is current, and `scripts/run-all.mjs` runs it that way):
- every manifest id except the `synth_*` placeholders becomes an entry; `SOUND_IDS` in `src/audioTypes.ts` is the same
  list, 223 ids;
- an entry whose file is missing under `public/` gets `planned: true` and always falls back (none today: the last 80 queued files landed on 2026-12-16);
- `mus_menu` and `mus_zone_*` get `engine: 'bed'` (the bed engine plays them, never as clips); a file left out of the
  build by `vite.config.ts` `DIST_EXCLUDE` (`ko_alt`) gets `engine: 'none'`;
- loops get `loop.seconds` from the bed specs, 8 bars for layers, 28 bars at 125 BPM for the story map, 28.5 s for
  ambience, crowd and weather, or `MEASURED_LOOPS` (`sfx_heartbeat_loop` 6.04 s); every file carries the 1105-sample priming;
- `IMPACT_DUCKS` adds `duck: 'impact'` to the heavy one-shots; a manifest `duck` wins.

Id groups (`SOUND_IDS`; full table in SOUND_MAP.md):

| Group | Ids |
|---|---|
| existing | `atk_{light,medium,heavy,grab,ranged,block,justdefend,tech,dash,charge,special}`, `ko`, `ko_alt`, 27 bespoke `special_*`, `ui_select`, `vo_retain`, `mus_menu`, `mus_zone_{trenches,city,yacht,castle,bar,verse,hatchery,ranch}`; shared pack `sfx_heartbeat_loop`, `sfx_boss_phase_riser`, `sfx_boss_transform_hit` |
| music | `mus_layer_{8 zones,boss}`, `mus_stinger_{victory,defeat,round_win,versus,chapter_clear,boss_intro,boss_defeated,perfect,time_up,final_round,story_encounter}`, `mus_stinger_victory_<zone>` (8), `mus_story_map` |
| ambience | `amb_<zone>` (8), `amb_crowd_<zone>` (8), `amb_weather_{rain,storm,snow_wind,night_insects}` |
| voice | `vo_{round_1,round_2,final_round,count_3,count_2,count_1,fight,ko,double_ko,perfect,time,draw,you_win,you_lose,player_1_wins,player_2_wins,boss_warning}` |
| movement and combat | `sfx_{footstep,jump,land,bodyfall,quick_rise,wakeup,launch_whoosh,wall_thud}`, `sfx_whoosh_{light,medium,heavy}`, `sfx_throw_{catch,slam}`, `sfx_impact_{light,medium,heavy}` (own files in `audio/sfx/fx/`, not cut from `atk_*`), `sfx_{counter_hit,chip,combo_tick,ko_slowmo_boom,ko_impact,meter_pip,meter_full,relay_ready,assist_enter,assist_exit}` |
| specials, projectiles | `sfx_special_<12 families>_{activate,impact}`, `sfx_proj_<6 families>_{fire,impact}`, `sfx_projectile_{clash,reflect}` |
| boss | `sfx_boss_{intro_roar,telegraph,volley_missile,volley_energy,volley_roller,explosion_small,phase_riser,transform_hit,defeat_explosion,mecha_stomp,mecha_servo,dragon_roar,giant_step,hit,player_shot,player_beam,player_ball,shield,blackout}` |
| crowd, hud | `sfx_crowd_{cheer,gasp,roar_ko}`, `sfx_{low_timer_tick,heartbeat_loop,time_buzzer}` |
| ui | `ui_{confirm,back,cursor,lock_in,random_roll,pause_open,pause_close,match_found,connection_lost,result_tally,map_node_select,chapter_unlock,cutscene_swoosh,dialog_blip,versus_slam,countdown_tick,reward_chime}` |

Paths: `audio/ambience/`, `audio/music/{layers,stingers,story}/`, `audio/voice/announcer/`, `audio/sfx/{move,fx,boss}/`
and `audio/ui/`.

Tests (the existing `combat-sfx`, `audio-events` and `fight-song` tests are not edited):
- `tests/sound-catalog.test.ts`: `SOUND_IDS` = catalog keys = manifest ids; the catalog is current and copies the
  manifest fields; every delivered file is real audio and every missing one is planned; fallback chains are loop-free
  and use catalog ids and SoundNames only; no missing swing, body fall or throw slam falls back to a whole `atk_*`
  clip; no orphan file in the new folders; layers are 8 bars and beds whole numbers of layers; size ceilings (ui
  < 20 KB, sfx < 60 KB, stinger < 160 KB, layer < 300 KB, ambience < 320 KB, story < 1.2 MB, new total ≤ 12 MB); `qa`
  blocks within the asset targets; the **trigger lint** (every sound-id literal in `src/` is a catalog id); the bar
  clock; and the engine with every new file planned (the game sounds as before) and with the delivered catalog.
  The **resume queue** block checks `docs/audio/resume_plan.json`: every queued file has a flow node and a catalog
  entry, is a `new` sound that replaces no kept file (music in the queue is stingers only), and every planned catalog
  id is queued; every queued id is reached from game code (a literal, or a family or zone id built by
  `fighterSoundIds`, `zoneCrowd` or `zoneVictory`); and, on the real catalog with every scope loaded, every queued
  sound that is still missing fetches nothing, throws nothing and plays its fallback chain or nothing (a missing
  stinger plays its fallback stinger once it decodes; a missing crowd loop leaves the crowd slot empty).
- `tests/audio-engine.test.ts` (fake Web Audio, `tests/audio-engine-fake.ts`): the graph reaches the destination only
  through the ceiling; deepest-wins ducks; voice, bus and global limits, stealing with a 15 ms fade and the KO gate;
  the repeat gap; variants and jitter; node pooling; unlock from `interrupted` and on context failure; the hidden-tab
  fades; failed files; the API guard; mute; scopes and the directive (same object, equal object, the story loop);
  the audio log; streamed beds.
- `tests/music-director.test.ts`: track and bed equal `fightMusicCue` over every input; the bar clock at 125 and
  128 BPM; weather keywords against the shipped locations; every state row of §3.2; the KO timeline; online
  confirmation; the boss chains (art, nick + juicy, morelight → giant → mecha → vmu) and a guardian's 40 % switch;
  low-health and last-hit hysteresis; pause; stinger and riser ducks; robustness; steady state.
- `tests/combat-events.test.ts`, `tests/special-family.test.ts`, `tests/announcer.test.ts`, `tests/boss-sounds.test.ts`,
  `tests/ui-sounds.test.ts`, `tests/audio-guard.test.ts` (the guard, the iOS notice, `updateAudio` behind the guard, the
  reused snapshot).
- `npm run audio:qa` (`scripts/audio-qa.mjs`) measures delivered files with `process-audio.mjs --check` and, with
  `--write`, stores each result as the entry's `qa` block. It needs ffmpeg and is not part of CI.
  Result on 2026-12-16: 169 ids, 2 with problems, both original music kept unchanged on purpose (`mus_stinger_versus`
  0.22 s lead-in, `mus_story_map` -13.4 LUFS). `ui_cursor` (-3.7 dBTP), `ui_lock_in` (-3.9 dBTP) and `amb_hatchery`
  (seam) were fixed that day from their shipped MP3s, with no credits spent (see their manifest notes).

---

## 8. Budget and runtime checks

New audio delivered so far (MP3, 48 kHz), measured:

| Kind | Ids | Size |
|---|---|---|
| Zone ambience beds | 8 | 2.29 MB |
| Weather overlays | 4 | 1.14 MB |
| Intensity layers (8 zones + boss) | 9 | 2.21 MB |
| Zone crowd loops | 8 | 2.29 MB |
| Stingers | 19 | 1.40 MB |
| Story-map loop | 1 | 0.86 MB |
| Announcer | 17 | 0.27 MB |
| SFX, UI and shared pack | 103 + 3 shared-pack (124 files) | 1.52 MB |
| **Total** | 169 + 3 shared-pack | **11.98 MB** (11.80 MB without the shared pack) |

Every catalog id now has its file: `docs/audio/resume_plan.json` is empty. The last 80 files (10 UI, 19 specials, 14
projectiles, 17 boss sounds, 8 crowd loops, 12 stingers) were generated on 2026-12-16 from their nodes on flow
`jBh2zK6XJbs4EWNnF0X5`, one take each, for 878 credits (estimated 906): SFX/UI 86, crowd loops 400 (50 each),
stingers 392 (37 for a 5 s jingle, 22 for 3 s, 30 for 4 s). They add 3.83 MB: UI 0.09 MB, SFX 0.69 MB, crowd loops
2.29 MB, stingers 0.77 MB. The new audio the test counts (`status: new`) is 11.80 MB, under the 12 MB ceiling in
`tests/sound-catalog.test.ts`, so the ceiling is unchanged. Processing followed the earlier deliveries: `process-audio.mjs`
(sfx and ui peak-normalised mono MP3 at 128 kbps, `ui_chapter_unlock` at 96 kbps to stay under 20 KB; crowd loops
seamed with the 1.5 s crossfade to 28.5 s, stereo MP3 at 80 kbps, -24 LUFS; stingers peak-normalised stereo MP3 at
128 kbps, new file names beside the 7 existing stingers, which are unchanged). `amb_crowd_verse` was rotated to start
on a quiet zero crossing after its first encode failed `audio:qa`'s decoded-seam check; no take was regenerated.
On 2026-12-16 `amb_hatchery` got the same rotation (to 17.916 s, after ramping its old wrap step out over 10 ms each
side), and `ui_cursor` and `ui_lock_in` went through a fast true-peak limiter to -3.7 and -3.9 dBTP; sizes are unchanged.

`DIST_BUDGET_MB` moved from 700 to **710** (`scripts/dist-content-check.mjs`):
- main measured 694.6 MB; the release dist measures **702.3 MB** with `npm run build:release`, under the new limit;
- with every catalog file delivered (2026-12-16) the release dist measures **706.7 MB** (240 catalog sound files);
- `dist-content-check` bundles `src/soundCatalog.ts` and requires every non-planned catalog file (catalog paths have no
  leading `/`, so the literal-path scan does not see them).

`scripts/audio-smoke.mjs` (headless Chromium). `clipMB` is the decoded catalog-clip cache only, not the
beds, the menu theme or the combat clips.

| Check | Limit |
|---|---|
| Before the first input | no context, nothing played; the first keydown alone unlocks |
| Beds | none at boot; a fight holds at most its own theme and one other |
| Clip PCM at boot | `clipMB ≤ 16` and no `zone:*` scope |
| Clip PCM in a Trenches fight | `clipMB ≤ 52`, `ambience === 'amb_trenches'`, scopes include `zone:trenches` |
| Clip PCM in a boss fight (a story guardian) | `clipMB ≤ 64`, scopes include `boss`, director in a `boss_*` state |
| Story map | `clipMB ≤ 40` (the map loop decodes only while it plays), `story` scope |
| After leaving a fight | within 2 s, `ambience === null` and `clipMB ≤ 16` |
| Director | in a classic fight, no layer at FIGHT!; `fightMusic` still follows the slider × trim |
| Pause | `ui_pause_open` once; the bed is low-passed and ducked; `ui_pause_close` once; both lifted on resume |
| Hidden tab | suspended when hidden, running when shown |
| Mute | a labelled checkbox; saved; survives a reload and a slider move; unmuting is saved |
| Errors | no page errors, nothing caught by the audio guard |

Peak decoded memory in a fight: a bed of 118–142 MB, plus the menu theme (22 MB, kept), plus clips up to 52 MB. The
guardian fight measured about 42 MB of clips once the story-map loop stopped decoding outside the map (62.78 MB before).
On devices with 4 GB or less the beds stream (§2.5), so the bed term disappears.
With every file delivered (2026-12-16) the smoke measured: boot 13.42 MB, Trenches fight 43.73 MB, after leaving
13.81 MB, story map 37.23 MB, guardian fight 57.93 MB, all under the limits above (79/79 checks).

---

## 9. Implementation plan (done)

All packages have landed on this branch (commits `577beddc` and `e35a5484`, then the architecture pass that added
`src/audioEngine{Ducks,Pool,Guard,Unlock}.ts`, `src/audioGuard.ts` and their tests). The plan is kept as the record of
who owns what.

### 9.1 WP0: interfaces (done)

`src/audioTypes.ts` holds `SOUND_IDS`, `SoundId`, `Bus`, `Weather`, `ZoneId`, `SpecialFamily`, `ProjectileFamily`,
`Scope`, `CatalogEntry`, `SoundEvent`, `DuckRequest`, `BedClock`, `AudioSnapshot`, `MusicState`, `MusicDirective` and
`AudioEngineV2`. Changes from the first draft:
- ids follow the manifest (`vo_retain`, `ui_cursor`, `sfx_bodyfall`, `sfx_special_<family>_activate`, …), not the
  draft's `fx_*` names; families are 12 and 6 (§4.2);
- scopes are `zone:<zone id>`, `weather`, `special:<family>`, `projectile:<family>` and `boss:<form>`;
- `CatalogEntry` gained `fallback` (a catalog id), and the generated `SoundCatalogEntry` adds `engine` and `synth`;
- `MusicDirective.ambience` gained `crowd`, and `ambienceDuckDb` was added; the director returns a
  `DirectorDirective` with `tension`.

### 9.2 Work packages

| WP | Files | Status |
|---|---|---|
| **WP1 Engine** | `src/audio.ts`, `src/audioEngine*.ts`, generated `src/soundCatalog.ts`, `scripts/build-sound-catalog.mjs`, `src/characterVoice.ts`, `scripts/dist-content-check.mjs`, `scripts/audio-qa.mjs`, `tests/sound-catalog.test.ts`, `tests/audio-engine.test.ts` | Done: §2. |
| **WP2 Director + integration** | `src/musicDirector.ts`, `tests/music-director.test.ts`; `src/main.ts` (snapshot, `direct`, trackers, `confirmedKoInfo`, `setHidden`, UI cues, `setRetainPlayer`, unlock and notices, mute), `src/audioGuard.ts`, `index.html` (mute), `scripts/audio-smoke.mjs` | Done: §3, §2.5, §8. |
| **WP3 Combat, announcer, bosses** | `src/audioEvents.ts` (`collectEvents`), `src/specialFamily.ts`, `src/announcer.ts`, `src/bossSounds.ts`, `src/fightCountdown.ts` (`word`), `src/net/onlineMatch.ts` (`ko` payload), their tests | Done: §4.1–§4.5. No `src/sim/**` diff; `storyBoss.ts` untouched. |
| **WP4 UI** | `src/uiSounds.ts`, `selectionMenu.ts`, `partnerPicker.ts`, `versusScreen.ts`, `storyMode.ts` (arrival and results only; `musicCarry` untouched), `campaignMap.ts`, `storyCutscene.ts`, `tests/ui-sounds.test.ts` | Done: §4.6. |

The asset sessions fill `public/audio/**` and the manifest independently. Until a file lands, its entry stays
`planned` and falls back, so CI stays green at every merge. After a file lands, run `npm run audio:catalog`.

### 9.3 Risks and how they ended

- **Pinned tests.** `collect()` output, `panFor` ±0.8, the `SoundName` set and the `combat/` folder are unchanged, through
  the frozen legacy stream, `PAN_SCALE` and catalog ids.
- **Impact cut from `atk_*` clips.** Not needed: `sfx_impact_*` are their own files in `audio/sfx/fx/`.
- **Telegraph length.** The telegraph window is 52 frames; `sfx_boss_telegraph` (delivered 2026-12-16) is a
  0.58 s two-pulse alarm, so it ends well inside the window.
- **Bar sync.** Depends on each layer's priming (1105 samples, same as the beds). Tested on the catalog values.
- **Online KO.** Confirmed-only, so the KO call lags by the input delay plus the ping, while the KO slow-motion is
  local only. The `OnlineEvent` change is client-only; no hub refresh is needed.
- **Budget.** Every file delivered: 11.80 MB of new audio under the 12 MB test ceiling; the release dist is in §8.

---

## 10. Deviations from AUDIO_SPEC §9

Each is deliberate and verified against the code. Items 9–11 were found while checking the code against §9.

1. **Master limiter.** Kept the calibrated mix instead of one limiter at −6 dB, knee 0, 8:1, 3 ms / 250 ms:
   `SFX_LIMIT` (−10 dB, 30 dB knee, 8:1, 3 ms / 150 ms) on sfx and UI, then `OUTPUT_LIMIT` (−1 dB, 2 dB knee, 20:1,
   2 ms / 50 ms) as the ceiling. `tests/audio-events.test.ts` pins both; changing them changes the shipped mix of the
   existing music and clips.
2. **Volume sliders stay linear** (no v² curve). A v² curve would change how every saved and default value sounds.
   Mute is separate from master, as §9 asks.
3. **Non-player sfx are not dipped −12 dB at the final blow.** In a 1v1 fighter every effect belongs to a player, and
   the KO impact and slow-motion boom must stay at full level. The KO gate instead drops new sfx under priority 60 for
   300 ms. Music and ambience do follow §9 (−30 dB, 10 ms, 220 ms, 300 ms).
4. **Final-blow hold is 300 ms for VMU** (220 ms otherwise), to cover its explosion at 0.30 s. The crowd swell starts
   only after the ambience near-silence has released (about KO + 0.53 s), since a swell cannot apply under a cut.
5. **HRTF: not applicable.** The game is 2D; pan is limited to ±0.6. The iOS silent switch is respected
   (`navigator.audioSession` is never set).
6. **Streamed beds** on low-memory devices loop by a frame-polled wrap at the musical length, not sample-exact.
   Decoded beds (every other device) loop sample-exact.
7. **Manifest field names.** The fallback names follow §9. `minGapMs` (the engine uses `REPEAT_GAP_SECONDS` = 25 ms for
   every id), `music: { bpm, beatsPerBar, bars, loopSeconds }` (loop metadata stays in the beds' JSON, the bed specs
   and the catalog builder), `spatial`, and `duck: { db, holdMs }` (the catalog's object form is `{ bedDb }`, and no
   manifest entry uses it yet) are not adopted.
8. **Boss p1 → p2** changes the percussion layer from the zone layer to the boss layer on the next bar, through the
   engine's bar clock. There is no 0.4 s crossfade of a separate p2 track: the existing arena tracks are not replaced.
9. **Bar lookahead.** Layers start on the first bar at least 0.05 s ahead (§9: 0.1 s), and `'bar'` releases use the
   very next bar. The beat fallback never applies: a bar is 1.875–1.92 s, under §9's 2.5 s.
10. **Track changes are fades, not bar-quantised crossfades.** Menu, fight and story keep the shipped linear fades
    (menu out 0.45 s, fight and the story loop in and out 0.6 s) and story carry; only the layers, ducks and
    stingers are bar-aware. Ambience crossfades linearly (1.5 s in, 1 s out), not equal-power.
11. **Legacy fallbacks keep ±0.8 pan.** A sound that falls back to `play(SoundName)` uses `panFor` unscaled, as the
    pinned legacy path always has; catalog clips are scaled to ±0.6.

Matching §9: gameplay never reads the audio clock; context creation in a gesture inside `try/catch`; the four
gesture listeners, never removed, resume from any non-running state, plus the pad poll and hint; everything through
the master and the ceiling; `admit()` picks victims first, global cap 32, lowest-priority-oldest stealing; keyed
deepest-wins ducks; stinger duck; pause; low health (25 % / 30 %, 1.2 kHz, heartbeat at −8 dB); 15 ms steal fade;
25 ms repeat gap; hidden-tab 50 ms / 150 ms; `?audiolog=1`; the shared heartbeat, riser and phase hit.

---

## 11. Spec items not built yet

| Spec | Item | Reason or next step |
|---|---|---|
| §3 | No voice slider: voice follows Effects × 0.9. | No new slider was a ground rule (the saved format stays). Next: a Voice slider if players ask, with a new `Volume` field and `AUDIO_MIX_VERSION` bump. |
| §3 | Impact duck attack is 10 ms, not 30 ms. | So the dip lands with the hit. Keep unless it pumps audibly. |
| §5 | Boss intro "deep impact": the shared pack's `sfx_boss_intro_impact` is not adopted (`sfx_boss_intro_roar` was delivered on 2026-12-16 and covers the arrival). | Copy it in as `status: existing`, the same way as the riser and phase hit, as the roar's fallback or a hit under `mus_stinger_boss_intro`. |
| §5, §9 | Bar-quantised track transitions and the p2 crossfade. | See §10 items 8 and 10. |
| §6, §8 | Asset QA results: no manifest entry has a `qa` block (0 of 231), so the QA test in `sound-catalog.test.ts` checks nothing yet. Its leading-silence limit is 20 ms, not §6's 5 ms. | Run `npm run audio:qa -- --write` on a machine with ffmpeg after each delivery; tighten the limit to 5 ms or record why not. |
| §9 loudness | Sproto-Fighter is not in `ledger/loudness-scan.tsv`; stingers are not checked against −16 LUFS ± 3 LU, and the existing beds are levelled by `FIGHT_BED_SPECS` trims, not manifest `gainDb`. | Run `scripts/loudness-scan.mjs` on this repo; set stinger `gainDb` from it. |
| §7, §9 | Manifest field names (`music`, `minGapMs`, `spatial`, `duck: { db, holdMs }`). | §10 item 7. Next: rename in the manifest, `build-sound-catalog.mjs` and `CatalogEntry` together. |
| §7, §9 | Seven fallbacks name `synth_*` placeholder ids instead of `legacy:<name>`; 92 entries have no `fallback` field (read as null). The manifest's top-level `notes` still describes `synth-only:`. | Rewrite them as `legacy:win`, `legacy:lose`, `legacy:menuConfirm`, `legacy:roundStart`, `synth:SONGS.story`, write explicit `null`s, update `notes`, and drop the builder's mapping. |
| §7 | The three shared-pack entries use `source.tool` / `source.flow`; §7 names them `generator` / `flow_id`. | Rename the two keys. |
| §8 | Browser playtest: `audio-smoke` reaches a story guardian's first phase only. It does not drive a chain boss, a phase change or a boss defeat, and does not read the `?audiolog=1` director log (the state sequences are covered by unit tests only). | Add a god-mode run of encounter 246 to the smoke and assert the logged state sequence (`boss_intro → boss_p1 → boss_p2 → boss_defeated`). |
| §8 | Budget: the new audio is 11.80 MB of the 12 MB ceiling in `sound-catalog.test.ts`, so there is 0.2 MB of headroom. | Any further new sound needs a measured raise of the ceiling, or a lower bitrate for the crowd loops. |

No catalog id is planned any more: the 105 ids that were planned after the architecture pass were delivered on
2026-12-14 (40 files, 27 ids) and 2026-12-16 (80 files, 78 ids); `docs/audio/resume_plan.json` is empty.
