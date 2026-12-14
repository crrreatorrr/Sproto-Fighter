# Sound architecture (2026-12-14)

Step B of the audio overhaul. Inputs: the audit [SOUND_QA.md](SOUND_QA.md), the lead's decisions, and
`~/games/audio-overhaul/AUDIO_SPEC.md` §3–§8. The repo's `AGENTS.md` wins over the spec. Line numbers are
as of `3ec67bce`.

Ground rules used throughout:
- `createAudio` is extended, not replaced. Every existing export, the saved `sproto-arena-audio` format,
  `fightMusicCue`, story music carry, loop regions and synth fallbacks keep working as they do today.
- `public/audio/music/*`, `music_manifest.json` and the 41 files in `public/audio/sfx/combat/` are not touched.
- Nothing in `src/sim/**` changes. Audio stays render-side and never feeds back.
- New audio ships as MP3 at 48 kHz. The new budget is 9 MB or less.

---

## 1. Current state and problems

| Area | Today | Problem |
|---|---|---|
| Graph | `sfx → sfxLimiter → master → ceiling` (`audio.ts:528-540`). The menu loop connects straight to `master` (`:685`), and so does the fight loop (`:636`). `musicBus` carries only the synth songs (`:539`). | No single music node exists, so music cannot be ducked or filtered. There is no ui, voice or ambience bus. |
| Volume | `{master,sfx,music,mix:2}` under `sproto-arena-audio` (`:65`, `:750-753`). Each music source has its own gain at `volume.music × trim` (`:359-370`). | Fine. `status().fightMusic` (`:769`) is asserted by `audio-smoke`, so `fightLevel` has to keep its meaning. |
| Loading | Boot loads the menu, the click and 12 shared clips (`:371-391`). `prepareBed` (`:738`) and `prepareFighters` (`:747`) load lazily. Only one long bed is kept decoded (`releaseIdleLongBeds` `:437`). | The loader covers only these three kinds of file. There are no scopes for new files. |
| Playback | `play(name)` (`:565-597`): UI clicks retrigger, combat sounds have a 30 ms dedupe per name, and a missing clip falls back to its synth voice. | No instance limits, priority, stealing, round-robin or jitter. Pan is ±0.8 (`audioEvents.ts:23`). |
| Events | `SoundTracker.collect` (`audioEvents.ts:81-147`) diffs the state. Its output is pinned by `tests/audio-events.test.ts:56-109`. | Whiffs sound like hits, and blocked hits play the hit clip. A throw plays 4 clips. A body fall plays `hitMedium`. Move cues have no age guard. KO and win fire on predicted state. |
| Music logic | `fightMusicCue` (`audio.ts:231`) is called from `updateAudio` (`main.ts:180-200`). `roundStart` plays at the intro→fight switch (`main.ts:195`), 2.1 s before FIGHT!. | No director, layers, stingers, low-health handling, ducking or bar quantisation. Story music is always the synth loop (`SONGS.story`). |
| Voice | `retain.wav` plays through an `HTMLAudioElement` (`characterVoice.ts:12-16`). | It ignores the sliders and the unlock. |
| Hidden tab | `visibilitychange` (`main.ts:917-921`) only pauses the game. | Music keeps playing in a hidden tab. |
| Bosses | `stepStoryBoss` (`storyBoss.ts:250-382`) pushes no effects. | Boss fights are silent apart from K.O. and win. |

Correction to the audit: a boss volley's telegraph opens at `beat===24` and fires at `beat===76` (`storyBoss.ts:303-311`).
The warning therefore lasts **52 frames (0.87 s)**. "24" is the offset inside the period, not the telegraph length.

---

## 2. Target engine (WP1: `src/audio.ts`, new `src/soundCatalog.ts`)

### 2.1 Bus graph

```
 bed path (ducked + filtered)                                       stinger path
 menuSrc→menuGain(vol.music) ─────────┐                             stingerSrc→stingerGain(vol.music×gainDb)─┐
 fightSrc→fightFade→fightLevel ───────┤                                                                       │
 storySrc→storyFade→storyLevel ───────┼→ bedSum → duckScene → bedLowpass ──────────────────────→ musicMix ←──┘
 layerSrc→layerFade→layerLevel ───────┤                                                                        │
 synth songs → musicBus(vol.music×.5) ┘                                         musicMix → duckVoice → duckImpact → master
 ambSrc→ambFade→ambLevel ─→ ambienceBus(vol.sfx×AMB_TRIM) → ambDuck ───────────────────────────────────────→ master
 sfx voices→[gain]→[panner]→ sfx(vol.sfx) → sfxLimiter (SFX_LIMIT) ────────────────────────────────────────→ master
 ui voices →[gain]→ uiBus(vol.sfx) ─────────────→ sfxLimiter input (same calibration as today; never ducked)
 announcer / retain →[gain]→ voiceBus(vol.sfx×VOICE_TRIM) ──────────────────────────────────────────────────→ master
 master(vol.master) → ceiling (OUTPUT_LIMIT) → destination
```

Changes to existing nodes:
- `menuGain`, `fightLevel` and `musicBus` connect to `bedSum`, not `master`. Their gains do not change, so
  `status().fightMusic === volume.music × trim` still holds, and the smoke check at `audio-smoke.mjs:134` still passes.
- The ducks are three separate unity `GainNode`s in series: `duckScene`, `duckVoice` and `duckImpact`. Each kind of duck
  automates its own node, so overlapping ducks multiply. No interval bookkeeping is needed.
- `bedLowpass` is a `BiquadFilterNode` (lowpass, Q 0.7) that sits at 20 kHz when idle. Only the beds pass through it.
  Stingers bypass both `duckScene` and the filter: a victory stinger must not be muffled or ducked by the scene it ends.
- UI keeps going through `sfxLimiter`, so `UI_SELECT_GAIN = 3.2` keeps its calibration. "Never ducked" means it skips the duck nodes.
- Slider mapping. There is no new slider, and `Volume`, `readVolume`, `DEFAULT_VOLUME` and `AUDIO_MIX_VERSION` stay the same.
  - music: unchanged.
  - ambience: `volume.sfx × AMB_TRIM`, with `AMB_TRIM = 0.55` (−5.2 dB). The beds are mastered at −24 LUFS.
  - ui: `volume.sfx`.
  - voice: `volume.sfx × VOICE_TRIM`, with `VOICE_TRIM = 0.9`.
  - `applyVolume()` also sets `uiBus`, `voiceBus`, `ambienceBus`, `storyLevel`, `layerLevel` and `stingerGain`.

### 2.2 Clip loader with scopes

- Each `SOUND_CATALOG` entry has a `scope`.
- A new `clipCache: Map<path, {bytes, buffer, failed, scope}>` is separate from the bed slots. It has its own decode queue
  with at most 2 decodes at once, so a 140 MB bed decode never holds up an announcer line. Decode happens once per file, and the result is cached.
- `requireScopes(scopes)` is idempotent and safe to call every frame. It fetches entries whose scope is in the set.
  Every `fight:*`, `weather:*`, `boss` and `story` entry outside the set (and not prepared) is evicted the same way
  `releaseIdleLongBeds` does it: bytes and PCM are dropped, the file is fetched again from the browser cache, and a
  playing buffer is never dropped.

| Scope | Contents | When required |
|---|---|---|
| `boot` | all `ui_*`, all `vo_*`, `sfx_*` movement and throw, `fx_*` core (counter, chip, combo, meter, relay, KO boom, timer tick, heartbeat, clash) | From `createAudio` in a browser, next to `sharedClipPaths()` |
| `fight:<bed>` | `amb_<bed>`, `mus_layer_<bed>` | `prepareBed(bed)` (internal), plus the directive's `scopes` |
| `weather:<kind>` | `amb_weather_<kind>` | The directive, when a stage or location keyword matches |
| `fighter:<id>` | `fx_special_<family>_*` and `fx_proj_<family>_*` from `fighterSoundIds(id)` | `prepareFighters(ids)` (internal) |
| `boss` | `sfx_boss_*`, `mus_layer_boss`, `mus_stinger_boss_*` | The directive, when `snapshot.boss !== null` (known at versus) |
| `story` | `mus_story_map`, `mus_stinger_chapter_clear` | The directive, while `storyOpen` or `story.isActive` |
| `fight` | `mus_stinger_{versus,round_win,victory,defeat}` | With every `fight:<bed>` scope |

### 2.3 Playback, voice management and variation

- `playId(id, options)` resolves the entry and picks a variant by round-robin: index `n % variants`, with no immediate repeat
  after a reshuffle.
- Rate is `1 + (rng()*2-1) × pitchJitter`:
  - default jitter 0.03;
  - 0.06 for footsteps, impacts and body falls;
  - 0 for music, voice and UI.
  - `options.rate` multiplies on top. Combo ticks use it to step up in pitch.
- Gain is `gainDb + U(−1.5, +1.5) dB`. The jitter is 0 for music and voice.
- Pan is `options.pan × PAN_SCALE` with `PAN_SCALE = 0.75`, so `panFor`'s ±0.8 becomes ±0.6.
  `panFor` itself stays as it is, because `audio-events.test.ts:38` pins it.
- Instances:
  - Each active voice is recorded as `{id, bus, priority, startedAt, source, gain}`. `onended` removes it.
  - Limits per id: `maxInstances`, default 4.
  - Limits per bus: sfx 24, ui 6, voice 2 (one announcer and one character line), ambience 3 (bed, weather, fade-out tail), stingers 2.
  - When a limit is full, the oldest voice of equal or lower priority is stolen with a 20 ms fade. If no such voice exists, the new sound is dropped.
  - Priority: boss 90, announcer 85, player 70, enemy 60, world 40, ui 30.
- The 30 ms dedupe per id is kept, the same as `play()` does for names.
- KO gate: for 300 ms after a KO, new sfx with priority below 60 are dropped. This replaces "duck everything but the hit"
  and lets the killing blow ring.
- Fallback order:
  1. the decoded catalog buffer;
  2. `legacy` through the existing `play(legacy)`, which uses the old clip or the synth voice;
  3. silence, logged once in dev.
- Legacy names keep working. `play('menuMove'|'menuConfirm'|'menuBack')` resolves to `ui_move` / `ui_confirm` / `ui_back` when
  decoded, else to `ui_select.mp3`, else to the synth voice. `lastSound` stays the `SoundName`, so `audio-smoke.mjs:33` holds.
  `playId` also sets `lastSound = entry.legacy` when the entry has one.
- `retain.wav` becomes the catalog id `vo_michael_retain`, with its file unchanged (`michael-smoke` checks it).
  `characterVoice.ts` gains a `setRetainPlayer(fn)` hook. When the context is not running it falls back to the current `HTMLAudioElement`.
- Hidden tab: `setHidden(true)` calls `ctx.suspend()`. `setHidden(false)` calls `ctx.resume()` only if the context was
  running before it was hidden, so it never unlocks early.
- `status()` gains these fields. `toMatchObject` in `audio-events.test.ts:176` tolerates extra fields:
  - `scopes`, `clipsDecoded`, `clipMB`
  - `layer`, `ambience`, `weather`
  - `duckDb: {scene, voice, impact}`, `lowpassHz`, `voices`, `lastId`

### 2.4 Applying a directive

`direct(d: MusicDirective)` runs once per frame and does the following:
1. Calls `fightBed(d.bed)` and `music(d.track)`. These are the existing functions, so their behaviour is unchanged.
2. Story track: when `track === 'story'` and `mus_story_map` has decoded, a recorded loop plays on `storyLevel`.
   `SONGS.story` stays as the fallback, and the `SONGS` test is unaffected.
3. Ambience: the bed and weather crossfade (1.5 s in, 1.0 s out) when `d.ambience` changes.
4. Layer:
   - `d.layer` set and not playing: schedule `nextLayerStart(bedClock(), ctx.currentTime)` (§3.3).
   - Layer swap: the old layer ends at that same bar boundary with a 0.25 s ramp. `d.layer` null: the layer ends at the next bar.
   - `fightBedSet` to a new bed stops the layer, which restarts aligned to the new bed.
5. Filter and ducks:
   - `bedLowpass.frequency.setTargetAtTime(d.lowpassHz ?? 20000, now, 0.15)`.
   - `duckScene` follows `d.sceneDuckDb`. The time constant is 0.03 s going down and 0.3 s coming back up.
   - A `release: 'bar'` duck holds until `nextBar(bedClock())`.
6. Heartbeat: `d.heartbeat > 0` loops `fx_heartbeat` on sfx at −12 dB, with `playbackRate = d.heartbeat`.
7. One-shots: `d.cues` are played with `playId`, and each `d.ducks` request is applied to its node.
8. Scopes: `requireScopes(d.scopes)`.

Engine-side ducks:
- Any `voice`-bus play automates `duckVoice` to −6 dB with a 30 ms attack, holds for the clip length, then releases over 300 ms.
- An entry with `duck: 'impact'` automates `duckImpact` to −4 dB, holds 250 ms, and releases over 300 ms. It is rate-limited to one every 400 ms.

---

## 3. Music director (WP2: new `src/musicDirector.ts`, pure)

There is no Web Audio inside it and no DOM. Its only imports are `fightMusicCue` and types. `now` is passed in, so tests use a fake clock.

### 3.1 Input: `AudioSnapshot`, built in `main.ts`

`main.ts` builds the snapshot every frame inside `updateAudio`. The field-by-field source is in the interfaces in §9.1. In short:
- `cue`: today's `fightMusicCue` input, unchanged (`main.ts:185-191`).
- Screen state:
  - `versusOpen` = `versus.isOpen`;
  - `countdown` = the new `countdown.word` getter;
  - `phase` = `presentation.phase`, or null when `!started`;
  - `paused` = `started && !running && !resultShowing()`.
- `listener`:
  - 0 for cpu, story, dummy, guard and tutorial;
  - the seat online;
  - null in local versus.
- `match` comes from `state.matchDepth`. Drawn rounds so far are
  `draws = (roundRecorded ? round : round − 1) − wins[0] − wins[1]` (`matchRules.ts:51`). `remaining` is in seconds
  (`remaining / 60`), or null.
- Health: `hp` = `state.fighters[i].hp`, and `maxHp` = `matchDepth.startHp` or 1000.
- `ko`:
  - local: from `state.winner`, with `byTime = state.notice === 'TIME'`;
  - online: only from the confirmed `ko` event (§4.4), never from `state.winner`.
- `boss`:
  - `kind: 'chain'` when `storyAnimation.bossForm` is set or `storyBoss` exists;
  - `kind: 'guardian'` when `story.isActive` and the opponent is in `STORY_BOSSES` (`src/hub/config.ts:17`) but not part of a chain;
  - `form` = `storyBoss?.form`, `formStartedAt` = `storyBoss?.startFrame`;
  - `transforming` = `storyAnimation.blackingOut || storyAnimation.active === 'boss' || storyAnimation.active === 'mecha'`.
- `zone` = `fightBedForZone(stageZone(currentStage))` when the result is recorded.
- `weather` = `weatherFor(story location title ?? stage name)`.

### 3.2 States and transitions

`MusicState`: `silent | menu | story_map | versus | fight | final_round | boss_intro | boss_p1 | boss_p2 | ko | round_end | victory | defeat | draw_end | boss_defeated | carry`.
Modifiers: `lowHealth` and `paused`.

`track` and `bed` are **always copied from `fightMusicCue(s.cue)`**. The director never changes them. Story carry and every
`fight-song.test.ts` and `audio-events.test.ts` case therefore hold by construction. A test asserts that
`director.update(s).track/bed` equals `fightMusicCue(s.cue)` over the whole truth table.

| From | To | Condition | On entry (cues / directive) |
|---|---|---|---|
| any | `silent` | `cue.feedbackHold` | everything off |
| any | `menu` | `cue.selectionOpen` | layer, ambience and heartbeat off |
| any | `story_map` | `fightMusicCue → 'story'` | `scopes += story` |
| menu, story_map, round_end | `versus` | `started && versusOpen` | `mus_stinger_versus` + `ui_versus_slam`, `sceneDuck −8` for the stinger length, ambience fades in. For a boss encounter, go to `boss_intro` instead. |
| versus | `boss_intro` | `boss !== null` (guardian, or the first bout of a chain) | `mus_stinger_boss_intro` + `sfx_boss_intro_roar`, `sceneDuck −18` with `release: 'bar'` after the sting (2.4 s) |
| versus, boss_intro | `fight` | `phase === 'fight'` or `countdown !== null`, and `!versusOpen` | — |
| fight | `final_round` | `intense(s)` (below). Latched until the round ends. | `layer = mus_layer_<zone>` (bar-synced) |
| boss_intro | `boss_p1` | the sting has ended and `phase` is fight or intro | `layer = mus_layer_<zone>` |
| boss_p1 | `boss_p2` | (a) chain: `boss.transforming` became true; (b) guardian: rival `hp/maxHp < 0.40` (`GUARDIAN_P2_AT`, proposed) | `sfx_boss_phase_riser`, then `sfx_boss_transform_hit` on the next bar; `layer = mus_layer_boss`. In (a), `sceneDuck −18` holds while transforming. |
| boss_p2 | `boss_p2` | a second transform (giant → mecha) | riser + transform hit, `sceneDuck −12` while transforming, the layer stays `boss` |
| `silent` / blackout | `boss_p2` | VMU: `transforming` with no fighter bout | `mus_stinger_boss_intro`, `sceneDuck −18` through the 1.5 s blackout, release on the bar when the form fight starts |
| fight, final_round, boss_p1 | `ko` | `ko` went null → set (and `confirmed` online) | KO timeline (§6) |
| boss_p2 | `boss_defeated` | `ko.winner === listener` on the last form (`vmu`, `mecha`, `art`, `dragon`, `juicy`) | KO timeline + `sfx_boss_defeat_explosion` + `mus_stinger_boss_defeated` at +1.2 s; the layer ends |
| boss_p2 | `ko` | the player loses against a form | normal KO, then `defeat` |
| ko | `round_end` | `match.rounds && !match.complete` | at KO + 1.3 s: `mus_stinger_round_win` if the listener won the round, or always in local versus. Nothing on a lost round. |
| round_end | versus / fight | the next round's versus or countdown | layer off; `intense` is re-evaluated for the new round |
| ko | `victory` / `defeat` / `draw_end` | `phase === 'result'` (or the online result), with no `transforming` | `mus_stinger_victory` or `_defeat`; draw has no stinger. `sceneDuck −8` while it plays if `cue.carryFight`. |
| victory, defeat | `carry` | `cue.carryFight` | the bed continues, no layer, ambience continues |
| any fight state | `+lowHealth` | `listener !== null && hp[listener]/maxHp[listener] < 0.25`, in fight / final_round / boss_* | `lowpassHz = 1200`, `heartbeat = 1 + 0.25 × (1 − hp/(0.25 × max))` |
| any fight state | `+paused` | `paused` | `lowpassHz = 1800` (the min with lowHealth), `sceneDuck −6`, ambience −10 dB |

`intense(s)`:
- Best-of-3 (`match.rounds`): the round is the final round, meaning `round ≥ 3` or `wins = [1,1]`, or it is match point,
  meaning `wins[0] === 1 || wins[1] === 1 || draws === 1`.
- Otherwise (story, online, classic, chapter clock): `min(hp/maxHp) < 0.35`, or `match.remaining !== null && match.remaining < 15`.

Hysteresis: once the layer is on it stays on until `ko`, so a health bar hovering at 35% never toggles it.
Ambience runs from `versus` until the stinger at the end of the result, and keeps going under `carry`.

### 3.3 Bar clock (pure; also used by the engine)

```ts
export interface BedClock { startedAt: number; loopStart: number; loopEnd: number; bpm: number; beatsPerBar: 4 }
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

`startFightSample` records `startedAt = now` and the region; the bed starts at buffer offset `loopStart`.
`bedClock()` returns null when no recorded bed is playing; with no clock, layers are not started.

Why the layer stays in phase:
- Every bed is a whole number of 8-bar phrases: 192, 192 and 160 bars.
- At 48 kHz, 368.64 s is 24 × 737,280 samples (the 125 BPM layer), 360 s is 24 × 720,000 (the 128 BPM layer), and 307.2 s is 20 × 737,280.
- So a sample-exact loop that starts at bed bar `n` with offset `(n mod 8)` bars stays in phase across the bed's wrap.

Layer files:
- Their region comes from `sampleLoopRegion(len, rate, 8 × bar, encoderDelaySamples, 48000)`.
- The QA test checks that `catalog.loop.seconds === 8 × 240/bpm` and that `bedLoopSeconds / layerSeconds` is a whole number.
- With a context that is not 48 kHz (the fallback at `audio.ts:527`), each start is re-aligned; drift is at most 1 sample per loop.

`mus_layer_boss` is written at 125 BPM. On a Trenches bed (128 BPM) the engine plays it at `playbackRate = 128/125`.
The layer is unpitched drums, so the 2.4% speed-up is inaudible. `barPosition` uses the bed's BPM.

### 3.4 Coexisting with `fightMusicCue` and carry

- `fightMusicCue`, `MusicCueInput` and `carryFight` stay exported and unchanged. `updateAudio` replaces its two calls
  (`audio.fightBed`, `audio.music`) with `audio.direct(director.update(snapshot))`. The directive carries the identical `track` and `bed`.
- Under carry, the result screen keeps `track = 'fight'`. The director goes to `carry`: no layer, and the stinger plays ducked over the bed.
- Opening the story map still switches to `story`. That is now the recorded `mus_story_map`, with the synth as fallback.
  Cutscenes between fights that keep `carryStage` still carry the fight bed, the same as today (`SOUND_QA` Part 3 §2).

---

## 4. Event mapping (WP3)

### 4.1 `SoundTracker` gets a second output, and its legacy output is frozen

`collect()` keeps returning exactly today's `SoundCue[]`. `audio-events.test.ts:56-109` pins it, and those tests stay
untouched. A shared private `step(s, listener)` computes both lists in **one** diff pass:
`collect()` returns `.legacy` and `collectEvents()` returns `.events: SoundEvent[]`. Calling both on one frame returns
the same cached result. `main.ts` switches to `collectEvents()`.

No new `SoundName` is added and no file is added to `sfx/combat/`, so `combat-sfx.test.ts` stays as it is. New sounds
are catalog `SoundId`s, and each event carries `legacy` for the fallback.

| Event (detection in `collectEvents`) | Ids | Legacy |
|---|---|---|
| Move start: light, low, airLight / medium, airMedium, launcher / heavy, sweep, airHeavy | `sfx_whoosh_{light,medium,heavy}` (swing only) | `whooshLight`… |
| Melee hit (`hit` effect with a striker, freeze 4/6/9) | `sfx_impact_{light,medium,heavy}`, now always played, with no `attackCovered` suppression | `hitLight`… |
| Counter-hit (`hit` with colour `#ff8844`, `combat.ts:161`) | adds `fx_counter_hit` | — |
| Block / just-defend | `block` / `justDefend` clips only, with no impact | same |
| Chip (defender hp drops on a frame with a `block` effect at the defender) | adds `fx_chip` | — |
| Grab start, with no catch yet | `sfx_whoosh_light` at volume 0.5 | `whooshLight` |
| Throw catch (`throwState` null → set) | `sfx_throw_catch` | `throw` |
| Throw release (`phase` hold → release) | `sfx_throw_slam` (duck: impact). Suppresses the release `hit` effect and the thrown fighter's body fall for 40 frames. | `hitLight` |
| Knockdown floor hit (`hit` at `y ≥ FLOOR−20`) | `sfx_body_fall` | `hitMedium` |
| Jump (grounded → airborne, `vy < 0`, `reaction === null`) | `sfx_jump` (launcher chase-jump `vy ≤ −17`: volume 1.2) | — |
| Land (airborne → grounded, no reaction) | `sfx_land` | — |
| Footsteps: grounded, no move, no reaction, `!dash`, `\|dx\| > 0.5`; each `stepDistance(id)` px of accumulated `\|dx\|` (default 56 = half of the 112 walk cycle) | `sfx_footstep` (4 variants), volume 0.45, run ×1.15 | — |
| Wake-up (`reaction.phase` down → rise) | `sfx_wakeup_quick` if `riseDelay ≤ 6`, else `sfx_wakeup` | — |
| Combo tick (`f.combo` rises to 2 or more) | `fx_combo_tick`, `rate = 1 + 0.03 × min(combo−1, 10)` | — |
| Meter full (`pips` < 3 → 3) | `fx_meter_full` (opponent: volume 0.5) | — |
| Relay ready (notice starts with `RELAY READY`, or `[P1 ]RELAY READY`) | `fx_relay_ready` | — |
| Clean finish (`charge` effect) | `atk_charge` (existing) | `charge` |
| Dash / tech | existing clips | `dash` / `tech` |
| Low timer (`matchDepth.remaining` crosses each whole second ≤ 10) | `fx_timer_tick` (pan 0) | — |
| Bolt reaches startup | `fx_proj_<family>_fire`, with `family = projectileFamily(fighterId)` | `shot` |
| Projectile hit (`ranged`) | `fx_proj_<family>_impact` | `shotImpact` |
| Projectile clash (count drops by 2 with no new `hit` effect) | `fx_proj_clash` | — |
| Team Special start, fighter with own file | own `special_*` clip, covered (no per-contact sound) | `teamSpecial` |
| Team Special start, the 228 others | `fx_special_<family>_start` | `teamSpecial` |
| Team Special contact (`special` effect) | `fx_special_<family>_impact` (max 2 instances; the last contact volume 1.25) | `hitSpecial` |
| KO, win/lose | **not** emitted here. The director and announcer own them (§3.2, §4.3). | — |
| `catScratch` | ignored (explicit) | — |

`IGNORED_TRIGGERS = ['catScratch', 'pumpkin(never emitted)', 'practice refill', 'juggle cap', 'wall stop', 'block push']`.
The coverage test asserts that every effect kind and every detection above maps to a `SoundId` or to this list.

### 4.2 Family classifiers (`src/specialFamily.ts`, pure, tested over all 255 fighters)

```ts
export type SpecialFamily = 'fire'|'electric'|'water_ice'|'dark'|'holy_gold'|'cash'|'toxic'|'earth'|'martial';
export type ProjectileFamily = 'energy'|'electric'|'sharp'|'liquid'|'coin'|'heavy'|'flare'|'beam';
```

`specialFamily(id)` takes the first rule that matches:
1. A `FIGHTER_SPECIAL_FILES` entry returns null (the fighter has its own clip).
2. `SPECIAL_FAMILY_OVERRIDES[id]`, a hand-authored table that starts empty.
3. Keywords in `COMBAT_STYLES[id].specialName`:
   - fire: SUN, SOLAR, FLARE, FLAME, EMBER, BLAZE, HEAT
   - electric: LASER, FLASH, SHOCK, SIGNAL, VOLT, PULSE, CIRCUIT
   - water_ice: REEF, RAIN, STREAM, TIDE, FROST, ICE, SNOW
   - dark: NIGHT, SHADOW, GHOST, LUNAR, ECLIPSE, VOID
   - holy_gold: GOLD, HOLY, HALO, CROWN, PRISM
   - cash: COIN, BITCOIN, SEVENS, MARKET, CASH, PUMP
   - toxic: SMOKE, ACID, TOXIC, SPORE
   - earth: FAULT, ATLAS, CRASH, SLAB, QUAKE, ROCK
4. `power`: slow → water_ice, drain → dark, slam and launch → earth, pull → dark.
5. `projectileFamily` → special family: flare → fire, electric and beam → electric, liquid → water_ice, coin → cash,
   heavy → earth, sharp → holy_gold, energy → by `ROSTER[id].color` hue (red/orange → fire, cyan/blue → electric,
   purple → dark, green → toxic, yellow → holy_gold).
6. The default is `martial`.

`projectileFamily(id)` maps `COMBAT_STYLES[id].projectile.shape`:

| Family | Shapes |
|---|---|
| energy | orb, ring, darkRing |
| electric | spark, pixel, lowerTorsoBolt |
| beam | eyeLaser, mindBeam, or any shape with `beamLength` |
| sharp | prism, needle, arrow, twin |
| liquid | drop, acid, pelvicStream |
| coin | coin, chadCoin, seven, yellowEight, ethereum, gift |
| heavy | boulder, rock, scrap, egg, pumpkin, painting, referenceB, skullBones |
| flare | sun, heart, brokenHeart |
| default (energy) | serpent, chain, paw, catToss, miniSproto, retain, joint |

`signature:N` shapes go by `SIGNATURE_OBJECTS[N].icon` (`powerArt.ts:215`):
- sun, torch → flare;
- bottle, bubble → liquid;
- gear, cartridge, satellite, camera, mic, brain → electric;
- fist, mitten, claw, axe, nunchuk, fang, case → heavy;
- medal, crown, button, pendant, marble → coin;
- snow, feather, star → sharp;
- anything else → energy.

If importing `powerArt.ts` pulls DOM or image imports into node tests, the icon table is copied into `specialFamily.ts`
and a test keeps it in sync. `fighterSoundIds(id)` returns the 2 special ids plus the 2 projectile ids for that fighter,
and the engine's `prepareFighters` loads them.
Tests:
- all 255 fighters resolve;
- the 27 bespoke fighters return null;
- no family holds more than 45% of the 228;
- the result is deterministic.

### 4.3 Announcer (`src/announcer.ts`, pure, `AnnouncerTracker.collect(s: AudioSnapshot): SoundEvent[]`)

| Moment (snapshot edge) | Line |
|---|---|
| Countdown shows `'3'` | best-of-3: `vo_final_round` when `round ≥ 3` or `wins = [1,1]`, else `vo_round_<n>`; single round: `vo_ready` |
| Countdown `'2'` and `'1'` | `fx_timer_tick` at −6 dB (`'3'` is under the round call) |
| Countdown `'FIGHT!'` (age 180, `fightCountdown.ts:19`) | `vo_fight`, legacy `roundStart`. **`main.ts:195`'s `play('roundStart')` is removed.** |
| `ko` edge, `byTime` | `vo_time` at +0.10 s, then `vo_draw` at +1.0 s if `winner === 2` |
| `ko` edge, by KO | `vo_double_ko` (`winner === 2`) or `vo_ko`, at +0.45 s |
| `ko` edge, the winner at full health (`hp[w] === maxHp[w]`) | `vo_perfect` at +1.3 s |
| Result (phase → `result`, match complete or single round, not `transforming`) | `listener !== null`: `vo_you_win` / `vo_you_lose`; local versus: `vo_player_1_wins` / `vo_player_2_wins`; drawn match: `vo_draw` (unless `byTime` already said it). Fires at +0.35 s after the result stinger. |
| Boss form fight starts (chain), or guardian versus | `vo_boss_warning` at +0.6 s after the boss sting |
| Story loss result view | `vo_continue` (WP4 dispatches it, §4.6) |
| Online `time_up` outcome | `vo_time` (in `showOnlineResult`) |

### 4.4 Rollback rules

Hit feel (whooshes, impacts, blocks, throws, movement) comes from **predicted** state, with today's guards:
- effect birth keys;
- the ≤ 3-frame effect age limit;
- edge detection;
- the 30 ms dedupe.

New guards, used only by `collectEvents`:
- Move age guard: a move is voiced only if `move.t ≤ 3` when it is first seen. It is keyed
  `(slot, id, birth = frame − t)`, and a move with the same slot and id within ±2 birth frames counts as already voiced.
  This stops late whooshes and the replay after a start-shifting correction. It does not mute a misprediction.
- Effect events also use a coarse key, `kind|round(x/16)|round(y/16)|birth`. A rebuilt spark that a correction moved a
  few pixels is then not voiced again.
- Movement cues (jump, land, footsteps) are skipped when the observed frame jumped by more than 3 frames (a rollback catch-up).

Announcer, KO near-silence, stingers and result come from **confirmed** state online:
- `OnlineEvent` `{kind:'ko'}` (`net/onlineMatch.ts:15`) becomes `{kind:'ko'; winner: 0|1|2; hp: [number, number]}`, filled in `observer.after` from `s`.
- `main.ts` stores it as `confirmedKoInfo`. The snapshot's `ko` online comes only from it.
- Latency is the remote input delay plus the ping (about 50–150 ms), which falls inside the KO near-silence.
- A predicted KO that is later corrected away makes no announcer call and no duck.
- The countdown is local presentation, so it is safe.

### 4.5 Story bosses (`src/bossSounds.ts`, pure, `BossSoundTracker.collect(state, boss): SoundEvent[]`)

`storyBoss.ts` itself is not edited. `StoryBoss` already exposes `warning`, `pending`, `releasedAt`, `blasts`,
`impacts`, `shieldReadyAt` and `startFrame`. Story bosses are local only, so there is no rollback concern.

| Detection | Id |
|---|---|
| `warning` null → set (beat 24) | `sfx_boss_telegraph` (pitch by form: dragon 0.85, giant 0.8, mecha and juicy 1.0, art 1.1, vmu 1.2), plus a form flavour sound (§5) |
| A new `owner: 1` projectile (each pending shot at `age === at`) | `sfx_boss_volley_<kind>`. `art`: missile → missile; laser → laser; orb, diamond → cannon; roller → roller; seed, bolt → spit. Max 3 instances, steal oldest; each shot after the first in a volley at volume 0.7. |
| `blasts` grows | `sfx_boss_blast` (duck: impact) |
| `impacts` grows (a player shot hit the boss) | `sfx_boss_hit_metal` (mecha, juicy, vmu) or `sfx_boss_hit_flesh` (giant, dragon, art) |
| A player `bossAutoShot` spawns | `sfx_boss_autoshot`, volume 0.35, max 1 |
| `bossBeam` / `bossBall` spawns | `fx_proj_beam_fire` / `fx_proj_heavy_fire` |
| Player hp drops | `sfx_impact_heavy`, plus `fx_counter_hit` at volume 0.6 |
| `shieldReadyAt` jumps | `justDefend` clip; player dash → `dash`; jump → `sfx_jump` |
| Form defeat (`target.hp` → 0) | the director handles `boss_defeated` |

### 4.6 UI cues (WP4: `src/uiSounds.ts` + menu files)

`uiSound(id)` dispatches `CustomEvent('sproto-ui-sound', {detail: {id}})`, following the `sproto-menu-ui` pattern
(`selectionMenu.ts:105`), so the menu files never import `audio.ts`. `installUiSounds(audio, gate)` adds the one
listener; `main.ts` calls it. A specific cue dispatched inside a button's `onclick` runs before the document `click`
listener, so the generic click is skipped by `chainedUi()` (`main.ts:157`).

| Action | Id | Trigger file |
|---|---|---|
| Focus move (generic) | `ui_move` (= `ui_select.mp3`) | `main.ts:160` (kept) |
| Roster portrait cursor | `ui_cursor_tick` (legacy `menuMove`) | `selectionMenu.ts:110-125` `navigate` |
| Button press (generic) / back | `ui_confirm` / `ui_back` | `main.ts:165,178` (kept, through the legacy names) |
| Pick fighter or rival, partner confirm | `ui_lock_in` | `selectionMenu.ts:96` `choose`, `partnerPicker.ts:63` |
| Random fighter / random stage | `ui_random_roll` | `selectionMenu.ts:36`, `:103` |
| Pause open / resume | `ui_pause_open` / `ui_pause_close` | `main.ts:622-628` (`pause`), `start()` |
| Opponent found | `ui_match_found` | `main.ts:1177` |
| Connection lost / match unavailable | `ui_connection_lost` | `main.ts:1125-1127` |
| Result overlay (local and online) | `ui_result_tally` | `main.ts:1330,1339`, `showOnlineResult` `:1241` |
| Story map node select | `ui_map_node` | `campaignMap.ts` (node click or focus) |
| Chapter arrival (`scene(next, true)`) | `ui_chapter_unlock` + `mus_stinger_chapter_clear` | `storyMode.ts` arrival path |
| Cutscene panel advance | `ui_panel_swoosh` | `storyCutscene.ts` panel change |
| Cutscene text reveal tick | `ui_text_blip` (at most 1 per 60 ms) | `storyCutscene.ts:96` timer |
| Versus card shown | `ui_versus_slam` (the director pairs it with the stinger) | `versusScreen.ts:32` |
| Story loss result | `vo_continue` | `storyMode.ts` result view, `winner !== 0` |

`main.ts` edits belong to the integration step (§9).

---

## 5. Boss tension plan

Layers: `Z` is `mus_layer_<zone>` and `B` is `mus_layer_boss`. "KO timeline" is §6. "Flavour" is the form sound added to each telegraph.

| Boss (encounter) | Intro | Phases | Final blow / defeat |
|---|---|---|---|
| **Artdude → MEGA ARTCHICK** (246, Hatchery) | Versus of Artdude: `boss_intro` (−18 dB dip, boss sting, `vo_boss_warning`), then Z from FIGHT!. | Artdude bout: Z. Artchick bout: Z continues (same bed, so the layer stays phase-locked). `art-fusion` / `mega-woman-growth`: riser, dip −18, transform hit on the bar. MEGA ARTCHICK form: B. Flavour: paint-burst splat (telegraph pitch 1.1). | KO near-silence → `sfx_boss_defeat_explosion` → `mus_stinger_boss_defeated`. |
| **Nick → NICK & DRAGON** (247 bout 1, Verse) | The `nick-juicy` intro clip runs under the bed; `boss_intro` at versus. | Nick fighter: Z. `nick-mount`: riser, dip. Dragon form: B. Flavour: `sfx_boss_dragon_roar` on the Dragonfire and Wing-volley warnings. | Defeat explosion; `nick-flight` outro under the boss_defeated stinger. |
| **Juicy → JUICY MECHA** (247 bout 2) | No new intro (same gauntlet); `vo_boss_warning` when the form fight starts. | Juicy fighter: Z. `juicy-robot`: riser. Form: B. Flavour: `sfx_boss_mecha_servo` on every warning, cannon thumps. | Defeat explosion, stinger. |
| **Morelight → GIANT MORELIGHT** (248, Verse) | The `morelight` opening cutscene stops the carry (`SOUND_QA` Part 3 §2), so the bed restarts. `boss_intro` at versus. | Fighter: Z. `morelight-smoke`: riser, dip −18. Giant form: B. Flavour: `sfx_boss_giant_step` on the Ground-roll and Spit-screen warnings. | No defeat yet: the giant's KO is a transform. |
| **MORELIGHT MECHA** (248) | — | `morelight-shrink` / `morelight-mecha`: second riser, dip −12, B continues (§3.2 row "second transform"). Flavour: `sfx_boss_mecha_stomp` + servo. | Defeat explosion, `mus_stinger_boss_defeated`; ejection/wizard outro. |
| **VMU – FINAL BOSS** (248) | Blackout entry (1.5 s, `main.ts:1280`): bed dipped −18 dB, near-silence, `mus_stinger_boss_intro` + `sfx_boss_intro_roar`, `vo_boss_warning`. The release lands on a bar when the form fight starts. | Straight to B (it is the final phase). Low health below 25% gives the 1.2 kHz low-pass plus heartbeat. Flavour: telegraph at pitch 1.2 and a laser charge. | `vmu-shield` / `vmu-black-hole`: KO near-silence held 300 ms (the longest), explosion, `mus_stinger_boss_defeated`, then the bed fades into the "White Step" ending. |
| **Captain Green** (83, Yacht) | `boss_intro` at versus. | Z from FIGHT!; below 40% rival health: riser, then B (guardian p2). | Normal KO timeline, `mus_stinger_victory`, plus `fx_crowd_cheer` (yacht crowd). |
| **Sun God** (156, Castle) | Same. | Z, then B below 40%. | KO, victory. |
| **Pissing Sproto** (192, Bar) | Same. | Z, then B below 40%. | KO, victory, crowd cheer. |
| **Golden Sproto** (245, Hatchery) | Same. | Z, then B below 40%. Its own `special_golden_sproto_crosscurrent_01` stays. | KO, victory. |

Chapter-end rivals (60 s clock, `storyRules.ts`) get no boss intro. Their layer starts when the timer goes below 15 s
or health goes below 35%.

---

## 6. Ducking and the KO near-silence

| Duck | Node | Depth | Attack | Hold | Release |
|---|---|---|---|---|---|
| Announcer or character line | `duckVoice` | −6 dB | 30 ms | clip length | 300 ms |
| Heavy impact (`fx_ko_boom`, `sfx_boss_blast`, `sfx_boss_transform_hit`, `sfx_throw_slam`, `sfx_boss_defeat_explosion`) | `duckImpact` | −4 dB | 10 ms | 250 ms | 300 ms (at most 1 per 400 ms) |
| Stinger over a playing bed (versus, carry victory) | `duckScene` | −8 dB | 50 ms | stinger length | 500 ms |
| Boss intro / transform | `duckScene` | −18 dB (−12 for the 2nd transform) | 80 ms | until the sting ends and a fight phase starts | on the next bar, 300 ms |
| Pause | `duckScene` + low-pass 1.8 kHz | −6 dB | 100 ms | while paused | 300 ms |
| Low health | low-pass 1.2 kHz | — | τ 0.15 s | while hp < 25% | τ 0.3 s |

KO timeline. `t0` is the frame the KO is detected: locally the KO frame, online the confirmed event.

| t | What happens |
|---|---|
| 0 | The killing hit plays as normal (the sfx bus is not ducked). `duckScene` goes to **−30 dB in 25 ms** and `ambDuck` to −20 dB. The KO gate drops new sfx with priority below 60 for 300 ms. Heartbeat and low-pass are released. |
| 0.22 s | `fx_ko_boom` (legacy `ko` → `ko_01.mp3`) triggers the impact duck. Boss defeat uses `sfx_boss_defeat_explosion`, and VMU waits until 0.30 s. |
| 0.30 s | `duckScene` releases to **−12 dB over 0.4 s**. The bed is audible under the outro; the layer stops at the next bar. |
| 0.45 s | `vo_ko` / `vo_double_ko` (the −6 dB voice duck stacks, so the bed sits around −18 dB under the call). |
| 1.3 s | `vo_perfect` if it applies. Best-of-3 round not complete: `mus_stinger_round_win`. |
| result (outro end, about 1.6 s locally) | Track goes null and the bed fades over 0.6 s as today. `mus_stinger_victory` / `_defeat` plays at full level, followed by `vo_you_win` at +0.35 s. Under carry the bed comes back to −8 dB for the stinger, then 0 dB. Ambience fades over 1 s. |

Local KO slow-motion (20 frames at 0.4×, `main.ts:1410`) lasts about 0.83 s of real time, so the boom and the call
land inside it. Online has no slow-motion.

---

## 7. Manifest and catalog

`docs/audio/sound_manifest.json` is the canonical record and is **not shipped**: it lives outside `public/`.
It holds one entry per id with the §7 fields of AUDIO_SPEC plus `offset`, `loop`, `legacy`, `duck` and
`qa: {lufs, truePeakDb, leadingSilenceMs, seamClick}`. `status` is `existing`, `new`, `synth` or `planned`.
The asset sessions write `source` and `qa`.

`src/soundCatalog.ts` is the runtime table:

```ts
export const SOUND_CATALOG = { /* id → CatalogEntry */ } as const satisfies Record<SoundId, CatalogEntry>;
```

Id list (`SOUND_IDS`, fixed in WP0):

| Group | Ids |
|---|---|
| music | `mus_layer_{trenches,city,yacht,castle,bar,verse,hatchery,ranch,boss}`, `mus_stinger_{victory,defeat,round_win,versus,chapter_clear,boss_intro,boss_defeated}`, `mus_story_map` |
| ambience | `amb_{trenches,city,yacht,castle,bar,verse,hatchery,ranch}`, `amb_weather_{rain,storm,snow_wind,night_insects}` |
| voice | `vo_{round_1,round_2,round_3,final_round,fight,ko,double_ko,perfect,time,draw,you_win,you_lose,player_1_wins,player_2_wins,ready,boss_warning,continue}`; `vo_michael_retain` (existing `fighters/voices/retain.wav`) |
| sfx/move | `sfx_whoosh_{light,medium,heavy}` (3 variants each), `sfx_footstep` (4), `sfx_jump` (2), `sfx_land` (2), `sfx_body_fall` (2), `sfx_wakeup`, `sfx_wakeup_quick`, `sfx_throw_catch`, `sfx_throw_slam` |
| impacts | `sfx_impact_{light,medium,heavy}`: **existing** `combat/atk_{light,medium,heavy}_01.mp3` played from `offset` = the measured impact onset (WP1 measures it; the default starting points are 0.10, 0.12 and 0.16 s). No new file goes into `combat/`. |
| sfx/fx | `fx_{counter_hit,chip,combo_tick,meter_full,relay_ready,ko_boom,timer_tick,heartbeat,crowd_cheer,crowd_gasp,proj_clash}`, `fx_proj_<energy\|electric\|sharp\|liquid\|coin\|heavy\|flare\|beam>_{fire,impact}`, `fx_special_<fire\|electric\|water_ice\|dark\|holy_gold\|cash\|toxic\|earth\|martial>_{start,impact}` |
| sfx/boss | `sfx_boss_{intro_roar,telegraph,volley_missile,volley_laser,volley_cannon,volley_roller,volley_spit,phase_riser,transform_hit,blast,hit_metal,hit_flesh,defeat_explosion,mecha_stomp,mecha_servo,dragon_roar,giant_step,autoshot}` |
| ui | `ui_move` (existing `audio/sfx/ui_select.mp3`), `ui_{confirm,back,lock_in,random_roll,cursor_tick,pause_open,pause_close,match_found,connection_lost,result_tally,map_node,chapter_unlock,panel_swoosh,text_blip,versus_slam}` |

Paths follow the decisions: `audio/ambience/`, `audio/music/{layers,stingers,story}/`, `audio/voice/announcer/`,
`audio/sfx/{move,fx,boss}/` and `audio/ui/`.

Tests to add (the existing `combat-sfx`, `audio-events` and `fight-song` tests are not edited):
- **`tests/sound-catalog.test.ts`** (WP1):
  - `SOUND_IDS` equals the catalog keys, which equal the manifest ids.
  - The manifest fields equal the catalog fields (bus, group, files, variants = files.length, loop, priority, maxInstances, gainDb, pitchJitter, scope).
  - Every file exists and starts with `ID3`/`RIFF`, unless the manifest says `planned`. A `planned` entry must have `legacy` or a `ui`/`music` bus, so it can fall back.
  - Every `.mp3` under the new folders is referenced (no orphan ships). The `sfx/combat` folder is not listed by the catalog except through `offset` entries.
  - Each layer's `loop.seconds` is 8 × 240/bpm, and every bed loop is a whole number of layers.
  - Size ceilings: ui < 20 KB, sfx < 60 KB, stinger < 160 KB, layer < 300 KB, ambience < 320 KB, story < 1.2 MB, new total ≤ 9 MB.
  - Asset QA hook: each `qa` block is within the targets (sfx peak ≤ −1 dBFS and lead silence < 5 ms; ambience −24 ± 2 LUFS; music −16 to −12 LUFS and TP ≤ −1 dBTP; loops have `seamClick === false`).
    `npm run audio:qa` (a new script) runs `~/games/audio-overhaul/scripts/process-audio.mjs --check` and rewrites `qa`. It is not part of CI, because it needs ffmpeg.
- **`tests/music-director.test.ts`** (WP2):
  - `track` and `bed` equal `fightMusicCue` over every combination of the 6 inputs.
  - `barPosition` and `nextLayerStart` with a fake clock: 125 and 128 BPM, mid-bar, a lookahead roll-over, past the loop wrap, offset `(n mod 8) × bar`.
  - Every transition row in §3.2.
  - The KO timeline offsets.
  - Online without confirmation stays silent.
  - The boss chain sequences: art, nick+juicy, morelight→giant→mecha→vmu, and a guardian's 40% switch.
  - The low-health hysteresis.
  - `weatherFor` keywords.
- **`tests/combat-events.test.ts`** (WP3): the real sim, as in `audio-events.test.ts`.
  - A whiff gives only `sfx_whoosh_*`. A landed heavy gives whoosh and `sfx_impact_heavy`. A blocked heavy gives whoosh and block, with no impact.
  - A throw gives catch and slam, with no `sfx_body_fall` or `sfx_impact_*` within 40 frames.
  - A knockdown gives `sfx_body_fall`. Jump and land fire. 120 px of walking gives 2 footsteps.
  - Counter-hit and meter full fire.
  - `collect()` output is identical before and after (a golden run of 600 CPU frames).
  - Rollback: a move first seen at t = 5 is silent; a same-frame re-read gives `[]`; a load and re-simulate of the same inputs adds no duplicates.
  - Coverage: every emitted id is in `SOUND_IDS`, and every effect kind is handled or in `IGNORED_TRIGGERS`.
  - Plus `tests/special-family.test.ts`, `tests/announcer.test.ts`, and `tests/boss-sounds.test.ts` (two periods of `stepStoryBoss` with no input: a telegraph at beat 24, a volley per shot from beat 76, then defeat).
- **`tests/ui-sounds.test.ts`** (WP4):
  - Every `UI_SOUND_IDS` id is a catalog id on bus `ui`, or the music or voice exceptions listed in §4.6.
  - Each trigger file in the §4.6 table contains `uiSound('<id>')`.
  - The other way: every `uiSound('…')` literal in `src/` is a catalog id.
- **Trigger lint** (WP1): every string literal matching `/^(sfx|fx|ui|vo|mus|amb)_[a-z0-9_]+$/` in `src/` is a `SoundId`, which catches typos.

---

## 8. Budget

Estimate of new audio (MP3, 48 kHz):

| Kind | Files | Size |
|---|---|---|
| Ambience beds (done) | 8 × 285,644 B | 2.29 MB |
| Weather overlays | 4 × 28.5 s @ 80 k | 1.14 MB |
| Layers | 9 × 15.36 s @ 128 k | 2.21 MB |
| Stingers | 7 × 2–5 s @ 128 k | 0.45 MB |
| Story loop | 32 bars, 61.44 s @ 128 k | 0.98 MB |
| Announcer | 17 × about 1.2 s @ 96 k mono | 0.25 MB |
| Movement, fx, families, boss, ui | about 110 files @ 96 k mono, 0.2–1.5 s | about 1.1 MB |
| **Total** | | **about 8.4 MB** (target 9 MB or less) |

`DIST_BUDGET_MB` moves from 700 to **710** (`scripts/dist-content-check.mjs:122`):
- main measures 694.6 MB, so the new audio makes it about 703.0 MB, which is over 700;
- 710 leaves about 7 MB of headroom, about what the art had before;
- record the old and new numbers in the PR and the CI log.

Also in `dist-content-check`: bundle `src/soundCatalog.ts` and `need()` every non-`planned` catalog file. Catalog paths
have no leading `/`, so the literal-path scan at `:113` does not see them.

`scripts/audio-smoke.mjs` (`clipMB` = decoded clip cache only, not beds or the menu):

| Check | Today | New |
|---|---|---|
| Beds at boot | `bedsHeld === 0` | unchanged |
| Beds in a fight | `bedsHeld <= 2` | unchanged (beds only) |
| Clip PCM at boot | — | `clipMB <= 8` (ui about 0.5, announcer about 4, move and fx about 2.5) and no `fight:*` scope |
| Clip PCM in a Trenches fight | — | `clipMB <= 40`: boot 8, ambience 10.9, a weather overlay 10.9, the layer 5.9, families about 2. `ambience === 'amb_trenches'`, and `scopes` includes `fight:trenches`. |
| Clip PCM in a boss fight | — | `clipMB <= 52` (adds `mus_layer_boss` 5.9 and boss sfx about 3) |
| Story map | — | `clipMB <= 34` (adds `mus_story_map` 23.6 decoded) |
| After leaving the fight | `fightLoop === null` | as well, within 2 s: `clipMB <= 8` and `ambience === null` |
| Hidden tab | — | a forced `document.hidden` plus a `visibilitychange` event gives `context === 'suspended'`; visible again gives `running` |
| Director | — | in a classic fight, `layer === null` at FIGHT!; `status().fightMusic` still follows the slider × trim (the duck nodes are separate) |

Peak decoded memory during a fight: a bed of 118–142 MB, plus the menu theme (22 MB, kept), plus clips up to 40 MB,
gives about 205 MB. Today's worst case is two beds, about 284 MB, so the peak does not grow.

---

## 9. Implementation plan

### 9.1 WP0: interfaces (the lead, one small commit before the fan-out)

New files: `src/audioTypes.ts` (types and `SOUND_IDS` only) and `src/specialFamily.ts` (signatures with stubs that WP3 fills in).

```ts
// src/audioTypes.ts
import type { SoundName } from './audioEvents';
import type { FightBed, MusicCueInput, MusicTrack, RecordedBed } from './audio';
import type { BossForm } from './storyBoss';

export const SOUND_IDS = [ /* every id in §7, in table order */ ] as const;
export type SoundId = typeof SOUND_IDS[number];
export type Bus = 'music' | 'ambience' | 'sfx' | 'ui' | 'voice';
export type Weather = 'rain' | 'storm' | 'snow_wind' | 'night_insects';
export type Scope = 'boot' | 'fight' | 'story' | 'boss' | `fight:${RecordedBed}` | `weather:${Weather}` | `fighter:${string}`;
export type LayerId = Extract<SoundId, `mus_layer_${string}`>;
export type AmbienceId = Extract<SoundId, `amb_${RecordedBed}`>;

export interface CatalogEntry {
    files: readonly string[];            // public-relative; variants = files.length
    bus: Bus;
    group: 'player' | 'enemy' | 'boss' | 'world' | 'ui' | 'announcer' | 'character' | 'music' | 'ambience';
    priority: number;                    // 0–100
    maxInstances: number;                // default 4
    gainDb: number;
    pitchJitter: number;                 // 0 | .03 | .06
    gainJitterDb?: number;               // default 1.5; 0 for music/voice/ui
    scope: Scope;
    offset?: number;                     // start offset (s), impacts cut from atk_* clips
    loop?: { seconds: number; encoderDelaySamples: number; bpm?: number; bars?: number };
    legacy?: SoundName;                  // fallback through the existing play()
    duck?: 'impact' | { bedDb: number }; // voice-bus entries always duck −6 dB
    planned?: boolean;                   // file not delivered yet: fall back
}

export interface SoundEvent {
    id: SoundId;
    pan?: number;                        // −1..1 before PAN_SCALE
    volume?: number;                     // linear, ≤ 1.5
    delay?: number;                      // seconds
    rate?: number;                       // multiplies the jittered rate
    fighterId?: string;
    legacy?: SoundName;                  // overrides entry.legacy
}

export interface DuckRequest { node: 'scene' | 'voice' | 'impact' | 'ambience'; db: number; attack: number; hold: number; release: number | 'bar' }
export interface BedClock { startedAt: number; loopStart: number; loopEnd: number; bpm: number; beatsPerBar: 4 }

export interface AudioSnapshot {
    now: number;                                      // seconds; fake in tests
    cue: MusicCueInput;                               // passed to fightMusicCue unchanged
    started: boolean; paused: boolean; versusOpen: boolean;
    countdown: '3' | '2' | '1' | 'FIGHT!' | null;
    phase: 'intro' | 'fight' | 'outro' | 'result' | null;
    mode: 'cpu' | 'versus' | 'dummy' | 'guard' | 'online' | 'story' | 'tutorial';
    listener: 0 | 1 | null;
    zone: RecordedBed | null;
    weather: Weather | null;
    match: { rounds: boolean; round: number; wins: [number, number]; draws: number; complete: boolean; remaining: number | null } | null;
    hp: [number, number]; maxHp: [number, number];
    ko: { winner: 0 | 1 | 2; byTime: boolean; confirmed: boolean } | null;
    boss: { id: string; kind: 'guardian' | 'chain'; form: BossForm | null; formStartedAt: number | null; transforming: boolean } | null;
}

export type MusicState = 'silent' | 'menu' | 'story_map' | 'versus' | 'fight' | 'final_round' | 'boss_intro' | 'boss_p1' | 'boss_p2'
    | 'ko' | 'round_end' | 'victory' | 'defeat' | 'draw_end' | 'boss_defeated' | 'carry';

export interface MusicDirective {
    state: MusicState;
    track: MusicTrack | null;            // === fightMusicCue(s.cue).track
    bed: FightBed;                       // === fightMusicCue(s.cue).bed
    layer: LayerId | null;
    ambience: { bed: AmbienceId; weather: Weather | null } | null;
    lowpassHz: number | null;
    heartbeat: number;                   // 0 = off, else playbackRate 1–1.25
    sceneDuckDb: number;                 // sustained bed duck (0, −6, −8, −12, −18)
    cues: SoundEvent[];                  // one-shots fired this update (stingers, riser, boom)
    ducks: DuckRequest[];                // one-shot ducks (KO near-silence, …)
    scopes: Scope[];
}

/** Engine surface added by WP1 (createAudio's return value gains these). */
export interface AudioEngineV2 {
    playId(id: SoundId, options?: Omit<SoundEvent, 'id'>): void;
    playEvents(events: readonly SoundEvent[]): void;
    direct(d: MusicDirective): void;
    requireScopes(scopes: readonly Scope[]): void;
    bedClock(): BedClock | null;
    setHidden(hidden: boolean): void;
}
```

```ts
// src/specialFamily.ts (WP0 stub, WP3 implements)
export type SpecialFamily = 'fire' | 'electric' | 'water_ice' | 'dark' | 'holy_gold' | 'cash' | 'toxic' | 'earth' | 'martial';
export type ProjectileFamily = 'energy' | 'electric' | 'sharp' | 'liquid' | 'coin' | 'heavy' | 'flare' | 'beam';
export function specialFamily(fighterId: string): SpecialFamily | null { return 'martial'; }
export function projectileFamily(fighterId: string): ProjectileFamily { return 'energy'; }
export function fighterSoundIds(fighterId: string): SoundId[] { return []; }
```

Module signatures the packages provide:
- `musicDirector.ts`:
  - `class MusicDirector { update(s: AudioSnapshot): MusicDirective; reset(): void }`
  - `barPosition`, `nextLayerStart`, `BED_BPM`, `weatherFor(title: string, zone: RecordedBed | null): Weather | null`
- `audioEvents.ts`: `SoundTracker.collectEvents(s, listener): SoundEvent[]`.
- `announcer.ts`: `class AnnouncerTracker { collect(s: AudioSnapshot): SoundEvent[]; reset(): void }`.
- `bossSounds.ts`: `class BossSoundTracker { collect(state: CombatState, boss: StoryBoss | null): SoundEvent[] }`.
- `uiSounds.ts`:
  - `UI_SOUND_EVENT`, `uiSound(id)`
  - `installUiSounds(audio: Pick<AudioEngineV2, 'playId'>, gate: () => boolean): () => void`
- `fightCountdown.ts`: a `get word(): '3' | '2' | '1' | 'FIGHT!' | null` getter.

### 9.2 Work packages (parallel; no file is edited by two packages at once)

| WP | Files (exclusive) | Adds | Depends on | Acceptance |
|---|---|---|---|---|
| **WP1 Engine** | `src/audio.ts`, new `src/soundCatalog.ts`, `src/characterVoice.ts`, `scripts/dist-content-check.mjs` (budget 710 plus catalog `need()`), new `scripts/audio-qa.mjs` + `package.json` script, `docs/audio/sound_manifest.json` schema and cross-check, `tests/sound-catalog.test.ts`, trigger lint | the bus graph of §2.1 with the 3 duck nodes and the low-pass; `clipCache`, `requireScopes` and eviction; `playId`/`playEvents` with variants, jitter, limits, priority, steal, PAN_SCALE and the KO gate; `direct()`; `bedClock()` (records `startedAt` in `startFightSample`); the recorded story loop; `setHidden`; `setRetainPlayer` hook; `status()` fields | WP0 (types); `fighterSoundIds` stub | `npm run check`, `test:fast` and `build` pass; existing audio tests unchanged and green; `status().fightMusic` still equals slider × trim; with every new file missing, the game sounds exactly as today (fallback test with `planned`) |
| **WP2 Director** | new `src/musicDirector.ts`, `tests/music-director.test.ts`; then the **integration step**: `src/main.ts` (`updateAudio` snapshot builder, `audio.direct`, `collectEvents` / announcer / boss trackers → `playEvents`, removing `play('roundStart')` at `:195`, `setHidden` at `:917`, `installUiSounds`, the §4.6 `main.ts` call sites, `confirmedKoInfo` from `onEvent`, `setRetainPlayer`), `scripts/audio-smoke.mjs` (§8 checks) | the §3 states and transitions, bar clock, `weatherFor`, KO timeline, guardian p2 | Module work: WP0 only. Integration: after WP1, WP3 and WP4 merge (it can be written against the interfaces earlier). | Director tests pass; `fight-song.test.ts` and `audio-events.test.ts` unchanged and green; browser playtest: menu → Trenches classic → best-of-3 to 1–1 (layer on the bar) → story map (recorded loop) → story 246 (boss chain); director state log clean; no console errors; `audio-smoke` passes with the new limits |
| **WP3 Combat, announcer, bosses** | `src/audioEvents.ts` (adds `collectEvents`; `collect` frozen), `src/specialFamily.ts` (implementation), new `src/announcer.ts`, new `src/bossSounds.ts`, `src/fightCountdown.ts` (`word` getter), `src/net/onlineMatch.ts` (`ko` payload), `tests/combat-events.test.ts`, `tests/special-family.test.ts`, `tests/announcer.test.ts`, `tests/boss-sounds.test.ts` | §4.1–§4.5 | WP0 | the new tests pass; `audio-events.test.ts` and `combat-sfx.test.ts` untouched and green; online tests (`tests/*online*`, rollback) green; no `src/sim/**` diff; `storyBoss.ts` untouched |
| **WP4 UI** | new `src/uiSounds.ts`, `src/selectionMenu.ts`, `src/partnerPicker.ts`, `src/versusScreen.ts`, `src/storyMode.ts` (only the chapter arrival and the loss result; `musicCarry` untouched), `src/campaignMap.ts`, `src/storyCutscene.ts`, `tests/ui-sounds.test.ts` | the §4.6 dispatches; `UI_SOUND_IDS` | WP0 | `tests/ui-sounds.test.ts`; `campaign-map-smoke` and story tests green; `audio-smoke` still sees `lastSound === 'menuMove'` (cursor tick carries `legacy: 'menuMove'`) |

Merge order:
1. WP0.
2. WP1, the WP2 module, WP3 and WP4 in parallel.
3. The WP2 integration in `main.ts` and `audio-smoke`.

The asset sessions fill `public/audio/**` and the manifest independently. Until a file lands, its entry stays `planned`
and falls back, so CI stays green at every merge.

Priority inside each package:
1. Fix-list items: swing/impact split, block only, throw sequence, body fall, FIGHT! timing, KO/time/draw, confirmed-state announcer, the age guard, tab suspend, retain on Web Audio, instance limits and jitter.
2. Director layers, low health and the KO near-silence.
3. Bosses.
4. Ambience and weather.
5. UI polish.

### 9.3 Risks

- **Pinned tests.**
  - `collect()` output, `panFor` ±0.8, the `SoundName` set and the `combat/` folder contents are all pinned.
  - The design keeps them through a frozen legacy stream, `PAN_SCALE`, catalog ids instead of new names, and offset-cut impacts.
  - If the owner prefers to update `audio-events.test.ts` instead, `collect()` could simply return the new behaviour. Their call.
- **Impact cut from `atk_*` clips.** If the swing and the impact overlap too much in a file, `sfx_impact_*` needs new
  files in `audio/sfx/move/` (about 30 KB more). Decide after WP1 measures the onsets.
- **Telegraph length.** The telegraph is 52 frames, not 24 (§1). `sfx_boss_telegraph` should be a 0.8 s rising alarm, or a 0.3 s sting plus silence.
- **Bar sync.** It depends on each layer MP3's priming being known and trimmed (`loop.encoderDelaySamples` per file).
  A wrong value shifts the layer by up to 23 ms. The asset QA should measure it with the same method as the beds' JSONs.
- **Online KO.** It is now confirmed-only, so the KO call lags by the input delay plus the ping, while the KO slow-motion is local only.
  The `OnlineEvent` shape change is client-only (`src/net/onlineMatch.ts`). The hub sim bundle is not affected, and no hub refresh is needed.
- **Main.ts is the only shared file.** Serialising it through the WP2 integration step is the price of parallel work.
  WP3 and WP4 should list their exact `main.ts` hunks in their PR descriptions.
- **Budget.** 703 MB leaves about 7 MB under the new 710 MB budget. Any art growth needs its own raise.
