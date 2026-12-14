# Sound map — Sproto Fighter (Sproto Arena)

Step B of the audio overhaul. Source of truth: [sound_manifest.json](sound_manifest.json) (one entry per sound id, AUDIO_SPEC §7).
Generation prompts: [prompts.json](prompts.json). Fighter → Team Special family table: [special_families.json](special_families.json).
Audit this builds on: [SOUND_QA.md](SOUND_QA.md). Binding decisions: folders, bitrates, director states and the fix list from the lead.

## Summary

- **231 sound ids, 241 files** (2026-12-14): 54 existing (40 combat MP3s, ui_select, retain.wav, menu theme, 8 zone beds — files never changed — plus 3 from the shared pack: `sfx_heartbeat_loop`, `sfx_boss_phase_riser`, `sfx_boss_transform_hit`), 8 synth placeholders, 169 new.
- New and delivered: 64 ids (8 zone ambience beds, 4 weather overlays, 9 percussion layers, 7 stingers, the story-map loop, 17 announcer lines, 18 combat and meter SFX). With the shared pack, 7.79 MB.
- New and still `planned` (no file yet; the catalog falls back): **105 ids, 120 files**, listed in priority order in [resume_plan.json](resume_plan.json) (about 209 credits; groups movement 25, crowd_warnings 6, ui 19, specials 19, projectiles 14, boss 17, zone_crowd 8, zone_stinger 12). Generation is paused at the ElevenLabs limit. Run `npm run audio:catalog` after each batch.
- Status column: `existing`, `existing (shared pack)`, `synth` (a code-only placeholder, not a catalog id), `new · delivered`, `new · planned`.
- Paths are relative to `public/`. Variants are `_01.._0N` files, round-robin without immediate repeats. Fallback (AUDIO_SPEC §9 names): `legacy:<SoundName>` plays the old named sound through `play()` (its clip, else its synth voice); `synth:<SoundName>` plays only that synth voice (the swings); `synth:SONGS.<track>` is the synthesised song; a catalog id plays that id; none is silence. Seven entries still name a `synth_*` placeholder, which the catalog builder maps to its legacy name. Nothing throws.
- Triggers are render-side (`collectEvents`, the announcer, the director, the boss tracker, main.ts, `uiSound`). The trigger names in the first column are descriptive, not code identifiers. The simulation emits nothing and is never touched. Online, the announcer, KO near-silence, stingers and results come from the confirmed `ko` event; hit feel stays on the predicted state with age guards (a move first seen 4+ frames late, or an effect 3+ frames old, is silent).
- One trigger can map to several ids only where scope picks one: `fight.special.start` / `fight.special.contact` by the fighter (bespoke clip, else its family), `fight.projectile.fire` / `fight.projectile.hit` by projectile family, and the victory stinger by zone.
- Design and engine detail: [SOUND_ARCHITECTURE.md](SOUND_ARCHITECTURE.md).

### Buses and mixing

| Bus | Carries | Slider | Ducking |
|---|---|---|---|
| music | menu theme, zone beds, percussion layers, story loop, synth songs (beds, through a low-pass); stingers (own path) | music | Keyed ducks, the deepest wins. Beds: −6 dB under voice lines (30 ms / line / 300 ms); −4 dB impact duck (10 ms / 250 ms / 300 ms, at most one per 400 ms) under the KO boom, throw slam and boss riser, transform hit and defeat explosion; −8 dB under a stinger; −18 dB boss intro; −12 dB riser; KO near-silence −30 dB, then −12 dB; −8 dB between rounds; −4 dB last-hit tension; −8 dB + 900 Hz low-pass while paused; 1.2 kHz low-pass at low health. Stingers: only the voice and impact ducks |
| ambience | zone beds, zone crowd loops, weather overlays | sfx × 0.55 | Own ducks: KO near-silence −30 dB, then a +4 dB crowd swell; −10 dB while paused; off through the VMU blackout |
| sfx | combat, movement, specials, projectiles, boss, crowd, warnings, heartbeat (existing compressor stays) | sfx | not ducked; a 300 ms KO gate drops new sfx under priority 60 |
| ui | menus, HUD ticks, versus slam | sfx | never ducked |
| voice | announcer, `vo_retain` | sfx × 0.9 | — |

Limits: 24 sfx, 6 ui, 2 voice, 3 ambience, 2 music voices, 32 in all; a full bus gives up its lowest-priority, oldest voice with a 15 ms fade. Priority (0–100, higher wins a voice when a bus is full): announcer 100, music 90–100, KO and boss events 90–100, specials 80–85, hits 75–80, throws/blocks 65–75, projectiles 60–65, swings 55–60, UI 30–70, movement 25–55, crowd 30–35, ambience 10–20. Pitch jitter ±6% footsteps/impacts, ±5% swings/projectiles, ±2–3% UI, 0 for music, voice and one-off stings. Mute is a separate checkbox; the sliders are linear.

## UI

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `ui.move` | `ui_select`<br><sub>fallback legacy:menuMove</sub> | ui | 1 | - | 40 | boot | existing | Soft bassy click; stays for focus moves and slider drags. Today it also plays for confirm/back; those move to ui_confirm / ui_back. Pinned < 20 KB by tests/combat-sfx.test.ts. |
| (fallback only) | `synth_menu` | ui | 0 | - | 50 | boot | synth | Square blips menuMove / menuConfirm / menuBack. Fallback of ui_select, ui_confirm, ui_back. |
| `ui.confirm` | `ui_confirm`<br><sub>fallback synth_menu</sub> | ui | 1 | - | 50 | boot | new · planned | Button click / Enter. Never ducked. |
| `ui.back` | `ui_back`<br><sub>fallback synth_menu</sub> | ui | 1 | - | 50 | boot | new · planned | sproto-menu-ui cancel, Escape, P1/P2 side switch back. |
| `ui.select.cursor` | `ui_cursor`<br><sub>fallback ui_select</sub> | ui | 1 | - | 40 | boot | new · planned | Roster grid / zone rail navigation (selectionMenu navigate). Generic focus keeps ui_select. |
| `ui.select.lockIn`<br>`ui.partner.confirm` | `ui_lock_in`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 60 | boot | new · planned | Fighter / rival / partner chosen (selectionMenu choose, partnerPicker). |
| `ui.select.random` | `ui_random_roll`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 55 | boot | new · planned | Random fighter or random stage. |
| `ui.pause.open` | `ui_pause_open`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 60 | boot | new · planned | showOverlay (pause), once. Music −8 dB under a 900 Hz low-pass, ambience −10 dB while paused. |
| `ui.pause.close` | `ui_pause_close`<br><sub>fallback ui_back</sub> | ui | 1 | - | 60 | boot | new · planned | Resume, once. |
| `ui.online.matchFound` | `ui_match_found`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 70 | boot | new · planned | beginOnline: "Opponent found!". Audible when alt-tabbed only if the context is running. |
| `ui.online.connectionLost`<br>`ui.online.desync`<br>`ui.online.failed` | `ui_connection_lost`<br><sub>fallback ui_back</sub> | ui | 1 | - | 70 | boot | new · planned | Connection lost / failed / desync / forfeit overlays. |
| `ui.result.tally` | `ui_result_tally` | ui | 1 | - | 55 | boot | new · planned | Online result Ticket delta and story result counters. |
| `story.map.nodeSelect` | `ui_map_node_select`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 50 | story | new · planned | Campaign map location / encounter pick. |
| `story.chapter.unlock` | `ui_chapter_unlock`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 65 | story | new · planned | New chapter / region opened; mus_stinger_chapter_clear plays first. |
| `story.cutscene.panel` | `ui_cutscene_swoosh` | ui | 1 | - | 45 | story | new · planned | Each cutscene panel / chapter slate advance. |
| `story.dialog.blip` | `ui_dialog_blip` | ui | 3 | - | 30 | story | new · planned | Round-robin, one blip every 2-3 characters while text types; stops when the line completes. |
| `ui.versus.slam` | `ui_versus_slam` | ui | 1 | - | 70 | boot | new · planned | Versus card panels meet; layered under mus_stinger_versus. |
| `fight.countdown.tick` | `ui_countdown_tick` | ui | 1 | - | 70 | boot | new · planned | 3 / 2 / 1 of createFightCountdown (60 f apart). FIGHT! is vo_fight. |
| `hub.toast.reward` | `ui_reward_chime`<br><sub>fallback atk_charge</sub> | ui | 1 | - | 55 | boot | new · planned | hubToast ticket / relic reward. |

## Announcer and voice

Voice "Don - deep epic trailer" (`JJCR1UICgHnHljtvu5uF`), generated by the lead; all 17 lines are delivered. `src/announcer.ts` reads the snapshot (countdown word, confirmed KO, result phase, boss). Practice modes (dummy, guard, tutorial) get the countdown only. `continue` and `ready` are left out: the game has no continue screen (story offers Retry buttons), and the countdown voice replaces "get ready".

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `voice.michael.retain` | `vo_retain` | voice | 1 | - | 85 | fighter:michael | existing | Michael's callout, through `setRetainPlayer(() => audio.playId('vo_retain'))` on the voice bus (follows the sliders and mute; loaded on demand if Michael's scope did not load it). The HTMLAudioElement path is gone. |
| `announcer.round.1` | `vo_round_1` | voice | 1 | - | 100 | boot | new · delivered | "Round one!". Countdown word 3 of round 1 in a best-of-3. Music ducks −6 dB under the line. |
| `announcer.round.2` | `vo_round_2` | voice | 1 | - | 100 | boot | new · delivered | "Round two!". Countdown word 3 of round 2 in a best-of-3. Music ducks −6 dB under the line. |
| `announcer.round.final` | `vo_final_round` | voice | 1 | - | 100 | boot | new · delivered | "Final round!". Music ducks −6 dB under the line. Countdown word 3 of a best-of-3 at round 3 or at 1–1, in place of "three". |
| `announcer.count.3` | `vo_count_3` | voice | 1 | - | 100 | boot | new · delivered | "Three!". Countdown word 3 of a single-round fight; in a best-of-3 the round call replaces it. |
| `announcer.count.2` | `vo_count_2` | voice | 1 | - | 100 | boot | new · delivered | "Two!". Countdown word 2, with ui_countdown_tick. |
| `announcer.count.1` | `vo_count_1` | voice | 1 | - | 100 | boot | new · delivered | "One!". Countdown word 1, with ui_countdown_tick. |
| `announcer.fight` | `vo_fight`<br><sub>fallback synth_round_start</sub> | voice | 1 | - | 100 | boot | new · delivered | "Fight!". Music ducks -6 dB under the line. On the FIGHT! frame of the countdown (frame 180); legacy roundStart. |
| `announcer.ko` | `vo_ko` | voice | 1 | - | 100 | boot | new · delivered | "K.O.!". KO + 0.45 s. Online: confirmed KO only. |
| `announcer.doubleKo` | `vo_double_ko` | voice | 1 | - | 100 | boot | new · delivered | "Double K.O.!". KO + 0.45 s on a draw by K.O. Online: confirmed KO only. |
| `announcer.perfect` | `vo_perfect` | voice | 1 | - | 100 | boot | new · delivered | "Perfect!". KO + 1.3 s when the winner is at full health. Online: confirmed KO only. |
| `announcer.time` | `vo_time` | voice | 1 | - | 100 | boot | new · delivered | "Time!". KO by time + 0.1 s, after sfx_time_buzzer. |
| `announcer.draw` | `vo_draw` | voice | 1 | - | 100 | boot | new · delivered | "Draw!". KO by time + 1.0 s on equal health, or a drawn match at the result (never twice). |
| `announcer.result.youWin` | `vo_you_win` | voice | 1 | - | 100 | boot | new · delivered | "You win!". Result phase + 0.35 s, from the listener's side (CPU, story, online). Online: after a confirmed KO. |
| `announcer.result.youLose` | `vo_you_lose` | voice | 1 | - | 100 | boot | new · delivered | "You lose!". Result phase + 0.35 s, from the listener's side. |
| `announcer.result.p1Wins` | `vo_player_1_wins` | voice | 1 | - | 100 | boot | new · delivered | "Player one wins!". Result phase + 0.35 s in local versus. |
| `announcer.result.p2Wins` | `vo_player_2_wins` | voice | 1 | - | 100 | boot | new · delivered | "Player two wins!". Result phase + 0.35 s in local versus. |
| `announcer.boss.warning` | `vo_boss_warning` | voice | 1 | - | 100 | boot | new · delivered | "Warning! Boss approaching!". + 0.6 s at a guardian's card, and once per story form when its fight starts (not while transforming). |

Round flow: versus card (`mus_stinger_versus`, or `mus_stinger_story_encounter`, + `ui_versus_slam`) → countdown 3 / 2 / 1, each with `ui_countdown_tick`: word 3 is `vo_count_3` in a single round, `vo_round_1` / `vo_round_2` in a best-of-3, or `vo_final_round` at round 3 or 1–1; words 2 and 1 are `vo_count_2` / `vo_count_1` → FIGHT! frame 180 (`vo_fight`; the old `roundStart` synth fired ~2.1 s early). Every voice line ducks the music −6 dB (30 ms attack, held for the line, 300 ms release).

## Movement and body

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `move.dash` | `atk_dash`<br><sub>fallback legacy:dash</sub> | sfx | 1 | - | 45 | boot | existing |  |
| `move.footstep` | `sfx_footstep` | sfx | 4 | - | 25 | boot | new · planned | One per 56 px walked while grounded and not moving or reacting, at 0.45 (0.57 running). |
| `move.jump` | `sfx_jump` | sfx | 2 | - | 40 | boot | new · planned | Grounded -> airborne with vy < 0, no reaction. |
| `move.land` | `sfx_land` | sfx | 2 | - | 40 | boot | new · planned | Airborne -> grounded without a knockdown. |
| `fight.knockdown.bodyfall` | `sfx_bodyfall` | sfx | 2 | - | 70 | boot | new · planned | reaction.phase flight -> down (the hit effect at FLOOR-8). Replaces the medium-punch clip. A K.O.'d body plays ko instead (online: sfx_bodyfall; the K.O. comes from the confirmed event). No fallback. |
| `fight.wakeup.quick` | `sfx_quick_rise` | sfx | 1 | - | 55 | boot | new · planned | riseDelay 6 (quick rise). |
| `fight.wakeup` | `sfx_wakeup` | sfx | 1 | - | 40 | boot | new · planned | reaction.phase down -> rise with the normal delay. |
| `fight.swing.light` | `sfx_whoosh_light`<br><sub>fallback synth:whooshLight</sub> | sfx | 3 | - | 55 | boot | new · planned | Move start of light, low, airLight. Swing only: identical for whiff, block and hit. |
| `fight.swing.medium` | `sfx_whoosh_medium`<br><sub>fallback synth:whooshMedium</sub> | sfx | 3 | - | 55 | boot | new · planned | Move start of medium, airMedium, launcher. |
| `fight.swing.heavy` | `sfx_whoosh_heavy`<br><sub>fallback synth:whooshHeavy</sub> | sfx | 3 | - | 60 | boot | new · planned | Move start of heavy, sweep, airHeavy. |
| `fight.launch` | `sfx_launch_whoosh` | sfx | 1 | - | 50 | boot | new · planned | reaction.kind launch (vy set negative on hit). |
| `fight.wall.thud` | `sfx_wall_thud` | sfx | 1 | - | 50 | boot | new · planned | Knockdown flight clamped at the arena wall. |

**Throw sequence** (was 4 clips: light punch, grab, light punch, medium punch): grab whiff → `sfx_whoosh_light`; catch → `sfx_throw_catch`; release → `sfx_throw_slam`; the release damage hit and the landing are covered by the slam and not voiced again.

## Combat feedback

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| (fallback only) | `atk_light`<br><sub>fallback legacy:hitLight</sub> | sfx | 1 | - | 75 | boot | existing | Whole-attack clip (swing + impact). Played today for whooshLight and hitLight. After the split it is the load-failure fallback of sfx_impact_light / sfx_whoosh_light. |
| (fallback only) | `atk_medium`<br><sub>fallback legacy:hitMedium</sub> | sfx | 1 | - | 75 | boot | existing | Whole-attack clip. Fallback of sfx_impact_medium / sfx_whoosh_medium. No longer used for knockdown body-falls. |
| (fallback only) | `atk_heavy`<br><sub>fallback legacy:hitHeavy</sub> | sfx | 1 | - | 75 | boot | existing | Whole-attack clip. Fallback of sfx_impact_heavy / sfx_whoosh_heavy. |
| (fallback only) | `atk_grab`<br><sub>fallback legacy:throw</sub> | sfx | 1 | - | 70 | boot | existing | Catch + slam in one clip. Fallback of sfx_throw_catch / sfx_throw_slam (a throw now plays catch then slam only). |
| `fight.block` | `atk_block`<br><sub>fallback legacy:block</sub> | sfx | 1 | - | 65 | boot | existing | A blocked hit plays only this (no attack clip). |
| `fight.block.just` | `atk_justdefend`<br><sub>fallback legacy:justDefend</sub> | sfx | 1 | - | 70 | boot | existing |  |
| `fight.throw.break` | `atk_tech`<br><sub>fallback legacy:tech</sub> | sfx | 1 | - | 70 | boot | existing |  |
| `fight.meter.cleanFinish`<br>`tutorial.lessonCleared` | `atk_charge`<br><sub>fallback legacy:charge</sub> | sfx | 1 | - | 55 | boot | existing |  |
| `fight.ko.land` | `ko`<br><sub>fallback legacy:ko</sub> | sfx | 1 | - | 95 | boot | existing | K.O. body crash + bass drop. Moves from the KO frame to the moment the K.O.'d body lands (after sfx_ko_impact and sfx_ko_slowmo_boom). |
| (fallback only) | `ko_alt`<br><sub>fallback legacy:ko</sub> | sfx | 1 | - | 0 | boot | existing | Shipped in the repo, never played, excluded from dist (KO_ALTERNATE_FILE). |
| (fallback only) | `synth_round_start` | sfx | 0 | - | 50 | boot | synth | Two square blips (roundStart). Replaced by ui_countdown_tick + vo_fight on the FIGHT! frame; kept as the fallback of vo_fight. |
| (fallback only) | `synth_win` | sfx | 0 | - | 50 | boot | synth | Triangle arpeggio C5 E5 G5 C6 (win). Replaced by mus_stinger_round_win / mus_stinger_victory; kept as their fallback. |
| (fallback only) | `synth_lose` | sfx | 0 | - | 50 | boot | synth | Triangle descending G4 E4 C4 A3 (lose). Replaced by mus_stinger_defeat; kept as its fallback. |
| (fallback only) | `synth_combat_voices` | sfx | 0 | - | 50 | boot | synth | SOUND_VOICES: one synth voice per SoundName, played when a recorded clip has not decoded. |
| `fight.throw.catch` | `sfx_throw_catch`<br><sub>fallback atk_grab</sub> | sfx | 1 | - | 70 | boot | new · planned | throwState null -> set. The grab whiff plays sfx_whoosh_light only if nothing is caught. |
| `fight.throw.slam` | `sfx_throw_slam`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 75 | boot | new · planned | throwState hold -> release. The release damage hit and the landing body-fall are not voiced again (one sequence). |
| `fight.hit.light` | `sfx_impact_light`<br><sub>fallback atk_light</sub> | sfx | 2 | - | 75 | boot | new · delivered | hit effect, freeze 4. |
| `fight.hit.medium` | `sfx_impact_medium`<br><sub>fallback atk_medium</sub> | sfx | 2 | - | 75 | boot | new · delivered | hit effect, freeze 6. |
| `fight.hit.heavy` | `sfx_impact_heavy`<br><sub>fallback atk_heavy</sub> | sfx | 2 | - | 78 | boot | new · delivered | hit effect, freeze 9. |
| `fight.hit.counter` | `sfx_counter_hit` | sfx | 1 | - | 80 | boot | new · delivered | Layered on the impact when the hit effect colour is #ff8844 (match depth). |
| `fight.block.chip` | `sfx_chip` | sfx | 1 | - | 55 | boot | new · delivered | HP drop while in blockstun; layered after atk_block. |
| `fight.combo.tick` | `sfx_combo_tick` | sfx | 1 | - | 50 | boot | new · delivered | f.combo rises from 2 up; playbackRate steps +1 semitone per hit (cap +12). |
| `fight.ko.boom` | `sfx_ko_slowmo_boom` | sfx | 1 | - | 95 | boot | new · delivered | KO + 0.22 s (VMU 0.30 s), as the near-silence releases. Impact duck (−4 dB). Not on a time-out. |
| `fight.ko.hit` | `sfx_ko_impact`<br><sub>fallback ko</sub> | sfx | 1 | - | 95 | boot | new · delivered | The final hit on the KO frame; starts the 300 ms KO gate. Online: from the confirmed ko event (main.ts). |
| `fight.meter.pip` | `sfx_meter_pip` | sfx | 1 | - | 45 | boot | new · delivered | f.pips rises by any path other than a clean finish (which plays atk_charge). |
| `fight.meter.full` | `sfx_meter_full`<br><sub>fallback atk_charge</sub> | sfx | 1 | - | 65 | boot | new · delivered | f.pips reaches 3 from damage / guard (TEAM SPECIAL READY). |
| `fight.relay.ready` | `sfx_relay_ready`<br><sub>fallback sfx_meter_full</sub> | sfx | 1 | - | 65 | boot | new · delivered | Notice RELAY READY (clean finish fills the third pip). Plays instead of sfx_meter_full, after atk_charge. |

**Swing / hit split.** Move start plays the swing-only whoosh for light, medium and heavy (identical for whiff, block and hit). A landed hit adds `sfx_impact_*` by hit stop (4 / 6 / 9 frames); a blocked hit adds only `atk_block` (+ `sfx_chip` on chip damage); a whiff stays a whoosh. Counter-hit layers `sfx_counter_hit` (+ `sfx_crowd_gasp`).

**KO sequence** (times from the KO frame; online from the confirmed `ko` event): 0 `sfx_ko_impact`, music and ambience −30 dB in 10 ms, held 220 ms (VMU 300 ms), released over 300 ms to the −12 dB outro; new sfx under priority 60 are dropped for 300 ms → 0.22 s `sfx_ko_slowmo_boom` (boss defeat: `sfx_boss_defeat_explosion`) → 0.45 s `vo_ko` / `vo_double_ko` → about 0.53 s the crowd swells +4 dB → the K.O.'d body lands: `ko` (ko_01) → 0.9 s `sfx_crowd_roar_ko` → 1.2 s `mus_stinger_boss_defeated` (boss) → 1.3 s `vo_perfect` + `mus_stinger_perfect`, or `mus_stinger_round_win` when a best-of-3 continues → result: `mus_stinger_victory_<zone>` / `mus_stinger_defeat` (none on a draw), `vo_you_win` … at + 0.35 s. Time-up: `sfx_time_buzzer` + `mus_stinger_time_up` instead of the boom and roar, `vo_time` at 0.1 s, `vo_draw` at 1.0 s on equal health.

## Team Specials

The 27 fighters in `FIGHTER_SPECIAL_FILES` keep their bespoke whole-special clip. The other **228** get a family: `sfx_special_<family>_activate` at the special start and `sfx_special_<family>_impact` on each of the 2–6 contacts (`COMBAT_STYLES[id].specialFrames`; last contact at gain 1.25, about +2 dB). A bespoke clip covers its own contacts. Planned activate files fall back to `atk_special`, planned impacts to `sfx_impact_heavy`. Delivered so far: fire and electric (both sounds) and water activate; the other 19 are planned. `prepareFighters` loads each fighter's `special:<family>` and `projectile:<family>` scopes through `fighterSoundIds`.

### Family classification (228 fighters)

There is no element field in the data, so the family is derived (rules and output in `special_families.json`). First match wins:

1. **Hand override** (15 fighters) where the identity is obvious but the name and shape are not: sproto2616→fire, sproto3152→water, vaudream→mech, sprotosales→mech, pirate→shadow, loadthebags→wind, sisma→wind, sproto2322→ice, sproto865→shadow, sproto943→fire, sproto3181→toxic, stonedalabamahuman→toxic, sproto2531→toxic, sproto651→toxic, michael→cash.
2. **Special-name keyword**, in order: fire (SUN, SOLAR, FLARE, SUNSET, SCARLET, CRIMSON, REDLINE, RED EYE…), ice (FROST, SNOW…), water (REEF, RAIN, STREAM, DIP…), electric (LASER, FLASH, SHOCK, SIGNAL, CIPHER, AGENT, NEUTRON, VIBE…), shadow (NIGHT, SHADOW, GHOST, LUNAR, MOON, SLEEPWALK, MIDNIGHT…), cash (COIN, CAI, GIFT, LUCKY, MARKET, STONK, ETHER, BITCOIN, FUD, ENS, STANDARD, CEO, EXECUTIVE, GENESIS, TRIFECTA…), holy (GOLD, GOLDEN, GILDED, BRIGHT, SERVICE, CROWN, ROYAL, RESOLVE, PILGRIM, SALUTE, THANK, EMERALD, PRISM…), wind (TEMPEST, SWEEP, SPIN, SWERVE, SPIRAL, MIC, SCREAM, ROLL…), toxic (SMOKE, ACID, HIPPO, CAT, FROG, GLUTTONY, TACOS, WAFFLE, SPIKE…), cosmic (MIND, REALITY, DREAM, INFINITY, MEME, PRIMETIME, QUAD, FLOATING, EYE…), mech (GEAR, ROBOT, MACHINE, WAGON, TANKEROUS, CRUMPLE, PRESS).
3. **COMBAT_STYLES power**: slow→ice, drain→shadow, pull→cosmic, slam→martial, launch→wind.
4. **Signature object** (74 fighters throw one): sun/flare/torch→fire, snow/crystal→ice, bat/skull/mask/crescent/shield→shadow, briefcase/envelope/buckle/necktie→cash, gear/robot/cartridge/satellite/spinner/domino→mech, fan/feather/pinwheel/ribbon/dart/lasso/horn/trumpet/mic/staff→wind, beetle/fish/brain/stomach→toxic, crown/medal/scepter/crest/heart/star→holy, eye/planet/marble/totem/disc/glyph→cosmic; any other object→martial.
5. **Projectile shape** (the generic `<NAME> SURGE` / `RELAY` / `SPROTO BURST` names carry no element): spark→electric, pixel→mech, prism→holy, needle→ice, arrow→wind, ring/orb→cosmic, drop→water, coin→cash, darkRing→shadow …
6. Default: martial (physical fist flurry).

Rule hits: name 81, signature 39, override 15, signature-default 9, shape 84.

| Family | Fighters | Examples |
|---|---|---|
| holy | 40 | BIMBA (GOLDEN ENTRANCE); GPM (BRIGHT BURST); thxObama (THANK YOU); FreshPrinceOfBellend (ROYAL REBOUND) |
| cosmic | 35 | Lifeisameme (MEME MOMENT); Frog and Tonic (TWIN FUSION 832); 999 (SPROTO BURST 999); Chiller (SPROTO BURST 1414) |
| cash | 31 | Erik Stevens (EXECUTIVE FINISH); rlarsson.eth (ENS ENCORE); Michael D. Sproto - Chad Dev (RETAIN RALLY); The Villain (SPROTO BURST 831) |
| electric | 28 | cyberviber (QUAD VIBE); CloBrwn (CLOBRWN RELAY); HermioneMichelleAmyRose (HERMIONEMICHELLEAMYROSE RELAY); Cipher Sproto (CIPHER SURGE) |
| wind | 22 | Blorfo (BLORFO BREAK); Sproto #834 (SPROTO BURST 834); Sir Sproto (STAFF TEMPEST 1011); GodsSon (SPROTO BURST 1093) |
| mech | 15 | Dancing Partners (TWIN FUSION 1499); Sprite (SPROTO BURST 2884); ᐯᕬᑌᗞᖇᕮᗋᕬ (DREAM SURGE); Sproto Sales (SPROTO BURST sprotosales) |
| toxic | 12 | Muzzle (SPROTO BURST 215); Sproto Picasso (SPROTO BURST 651); Bitcoin Robin Williams (SPROTO BURST 837); Sproto Gremlin (SPROTO BURST 2531) |
| fire | 11 | Artchick (SPROTO BURST 943); 𝒮𝗉𝗋𝗈𝗋𝖺𝖾𝗆𝗈𝗇 (SPROTO BURST 2381); sun god (STAFF TEMPEST 2616); Xalt (SCARLET SURGE) |
| shadow | 10 | duality (SPROTO BURST 313); Artdude (SPROTO BURST 865); Captain Howdy (SPROTO BURST captainhowdy); Aaron (SPROTO BURST aaron) |
| water | 10 | Pissing Sproto (GOLDEN STREAM); H.E. ZEPUMP (DOUBLE DIP); Rainman_four20 (RAIN CHECK); Mr. Horse Meat (MR. SURGE) |
| martial | 9 | Collector (SPROTO BURST 102); hly3 (TWIN FUSION 282); Snarf (SPROTO BURST 763); lab experiment (SPROTO BURST 818) |
| ice | 5 | Whitey (SPROTO BURST 2322); Azkarah (AZKARAH SURGE); samiXsproto (SAMIXSPROTO SURGE); HDIZZY ~ 197 IQ (HDIZZY SURGE) |
| **total** | **228** | |

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| (fallback only) | `atk_special`<br><sub>fallback legacy:teamSpecial</sub> | sfx | 1 | - | 80 | boot | existing | Generic Team Special. Played today for 228 fighters; becomes the fallback of the sfx_special_* families and plays while a bespoke clip loads. |
| `fight.special.assistEnter` | `sfx_assist_enter` | sfx | 1 | - | 60 | boot | new · delivered | Team Special partner assist enters (teamSpecial.ts plan). |
| `fight.special.assistExit` | `sfx_assist_exit` | sfx | 1 | - | 50 | boot | new · delivered | Partner assist retreats. |
| `fight.special.start` | `sfx_special_fire_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:fire | new · delivered | Team Special start for the fire family (special_families.json). |
| `fight.special.contact` | `sfx_special_fire_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:fire | new · delivered | Each Team Special contact (specialFrames) for the fire family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_electric_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:electric | new · delivered | Team Special start for the electric family (special_families.json). |
| `fight.special.contact` | `sfx_special_electric_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:electric | new · delivered | Each Team Special contact (specialFrames) for the electric family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_water_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:water | new · delivered | Team Special start for the water family (special_families.json). |
| `fight.special.contact` | `sfx_special_water_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:water | new · planned | Each Team Special contact (specialFrames) for the water family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_ice_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:ice | new · planned | Team Special start for the ice family (special_families.json). |
| `fight.special.contact` | `sfx_special_ice_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:ice | new · planned | Each Team Special contact (specialFrames) for the ice family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_wind_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:wind | new · planned | Team Special start for the wind family (special_families.json). |
| `fight.special.contact` | `sfx_special_wind_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:wind | new · planned | Each Team Special contact (specialFrames) for the wind family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_shadow_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:shadow | new · planned | Team Special start for the shadow family (special_families.json). |
| `fight.special.contact` | `sfx_special_shadow_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:shadow | new · planned | Each Team Special contact (specialFrames) for the shadow family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_holy_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:holy | new · planned | Team Special start for the holy family (special_families.json). |
| `fight.special.contact` | `sfx_special_holy_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:holy | new · planned | Each Team Special contact (specialFrames) for the holy family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_cash_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:cash | new · planned | Team Special start for the cash family (special_families.json). |
| `fight.special.contact` | `sfx_special_cash_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:cash | new · planned | Each Team Special contact (specialFrames) for the cash family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_toxic_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:toxic | new · planned | Team Special start for the toxic family (special_families.json). |
| `fight.special.contact` | `sfx_special_toxic_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:toxic | new · planned | Each Team Special contact (specialFrames) for the toxic family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_cosmic_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:cosmic | new · planned | Team Special start for the cosmic family (special_families.json). |
| `fight.special.contact` | `sfx_special_cosmic_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:cosmic | new · planned | Each Team Special contact (specialFrames) for the cosmic family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_mech_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:mech | new · planned | Team Special start for the mech family (special_families.json). |
| `fight.special.contact` | `sfx_special_mech_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:mech | new · planned | Each Team Special contact (specialFrames) for the mech family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_martial_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:martial | new · planned | Team Special start for the martial family (special_families.json). |
| `fight.special.contact` | `sfx_special_martial_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:martial | new · planned | Each Team Special contact (specialFrames) for the martial family; the last contact +2 dB. |

### Bespoke specials (existing, kept)

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `fight.special.start` | `special_golden_sproto_crosscurrent`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:rivet | existing | Golden Sproto — CROSSCURRENT. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_morelight_prism_break`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:vela | existing | Morelight — PRISM BREAK. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_fat_head_dave_fault_line`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:bront | existing | Fat Head Dave — FAULT LINE. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_halloween_2008_harvest_moon`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:zephyr | existing | Halloween 2008 — HARVEST MOON. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_yannix_echo_drive`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:mox | existing | Yannix — ECHO DRIVE. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_bongraker_night_burst`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:rune | existing | Bongraker — NIGHT BURST. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_juicy_citrus_rush`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest07 | existing | Juicy — CITRUS RUSH. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_yoyo_round_trip`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest08 | existing | Yoyo — ROUND TRIP. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_red_kev_redline`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest09 | existing | Red Kev — REDLINE. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_sprotel_bitcoin_gift_storm`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest10 | existing | Sprotel Bitcoin — GIFT STORM. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_chode_adoration_heartbreak`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest11 | existing | Chode Adoration — HEARTBREAK. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_bitcoin_obama_coin_address`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest12 | existing | $Bitcoin Obama — COIN ADDRESS. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_jahon_serpent_coil`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest13 | existing | Jahon — SERPENT COIL. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_virtuagram_phase_shift`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:guest14 | existing | Virtuagram — PHASE SHIFT. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_dumpstar_cleanup_crew`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:dumpstar | existing | Dumpstar — CLEANUP CREW. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_crapto_acid_test`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:crapto | existing | Crapto — ACID TEST. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_vamp_black_parade`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:vamp | existing | VAMP — BLACK PARADE. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. VAMP_SPECIAL_GAIN +10 dB. |
| `fight.special.start` | `special_alpha_777_lucky_sevens`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:alpha777 | existing | Alpha 777 — LUCKY SEVENS. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_bitcoin_mandela_freedom_chain`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:mandela | existing | Bitcoin Mandela — FREEDOM CHAIN. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_big_swole_atlas_crash`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:bigswole | existing | Big Swole — ATLAS CRASH. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_little_foot_nate_small_steps`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:nate | existing | Little Foot Nate — SMALL STEPS. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_candles_double_take`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:duo | existing | candles — DOUBLE TAKE. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_nick_bare_knuckle_rush`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:nick | existing | Nick — BARE KNUCKLE RUSH. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_high_sproto_smoke_signal`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:highsproto | existing | High Sproto — SMOKE SIGNAL. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_yelnacio_globulous_solar_salvo`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:captain | existing | Yelnacio Globulous — SOLAR SALVO. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_theo_twin_flash`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:theo | existing | Theo — TWIN FLASH. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |
| `fight.special.start` | `special_bitcoinium_leviosa_leviosa_lift`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 80 | fighter:leviosa | existing | Bitcoinium Leviosa — LEVIOSA LIFT. Bespoke whole-special clip (start + all contacts); no family impacts play for this fighter. |

## Projectiles

Every fighter fires a projectile; the legacy stream plays `atk_ranged_01` for all of them, and the family files (all planned) fall back to it. Six families by `COMBAT_STYLES[id].projectile.shape` (all 40 shapes covered): thrown 82, splat 13, spark 41, coin 16, energy 61, shard 42 fighters. Motion (arc, bounce, return, wave, beam) only changes pan/timing in code; no extra files.

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| (fallback only) | `atk_ranged`<br><sub>fallback legacy:shot</sub> | sfx | 1 | - | 60 | boot | existing | Fire + impact in one clip. Fallback of the six sfx_proj_* families. |
| `fight.projectile.fire` | `sfx_proj_energy_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:energy | new · planned | bolt startup for shapes: orb, ring, darkRing, sun, twin, retain, heart, brokenHeart. |
| `fight.projectile.hit` | `sfx_proj_energy_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:energy | new · planned | Projectile hit (hit effect with no melee striker) for the energy family. |
| `fight.projectile.fire` | `sfx_proj_spark_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:spark | new · planned | bolt startup for shapes: spark, pixel, eyeLaser, mindBeam, lowerTorsoBolt. |
| `fight.projectile.hit` | `sfx_proj_spark_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:spark | new · planned | Projectile hit (hit effect with no melee striker) for the spark family. |
| `fight.projectile.fire` | `sfx_proj_shard_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:shard | new · planned | bolt startup for shapes: prism, needle, arrow. |
| `fight.projectile.hit` | `sfx_proj_shard_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:shard | new · planned | Projectile hit (hit effect with no melee striker) for the shard family. |
| `fight.projectile.fire` | `sfx_proj_coin_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:coin | new · planned | bolt startup for shapes: coin, chadCoin, ethereum, referenceB, yellowEight, seven, scrap, chain, gift. |
| `fight.projectile.hit` | `sfx_proj_coin_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:coin | new · planned | Projectile hit (hit effect with no melee striker) for the coin family. |
| `fight.projectile.fire` | `sfx_proj_splat_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:splat | new · planned | bolt startup for shapes: drop, acid, pelvicStream, egg, painting, serpent. |
| `fight.projectile.hit` | `sfx_proj_splat_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:splat | new · planned | Projectile hit (hit effect with no melee striker) for the splat family. |
| `fight.projectile.fire` | `sfx_proj_thrown_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:thrown | new · planned | bolt startup for shapes: signature:*, boulder, rock, pumpkin, skullBones, catToss, paw, miniSproto, joint. |
| `fight.projectile.hit` | `sfx_proj_thrown_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:thrown | new · planned | Projectile hit (hit effect with no melee striker) for the thrown family. |
| `fight.projectile.clash` | `sfx_projectile_clash` | sfx | 1 | - | 65 | boot | new · planned | Projectile count drops with no hit (geometry.ts clash). |
| `fight.projectile.reflect` | `sfx_projectile_reflect` | sfx | 1 | - | 60 | boot | new · planned | Projectile owner flips (reflect modifier, chapter 5 boss rule). |

## Story bosses

Forms giant, mecha, dragon, juicy, art, vmu (`src/storyBoss.ts`): every form, volley and weapon was silent. `src/bossSounds.ts` diffs the boss record (story only, never online). The director loads scope `boss` while a boss is set (known at the versus card), plus the form scopes: mecha, juicy and vmu add `boss:mecha`; giant and art add `boss:giant` (art also `projectile:splat` for its paint-splat telegraph); dragon adds `boss:dragon`. Hub guardians Captain Green (83), Sun God (156), Pissing Sproto (192) and Golden Sproto (245) are normal fights: `mus_stinger_boss_intro` + `sfx_boss_intro_roar` + `vo_boss_warning` at the versus card, the zone layer, then below **40 %** rival health the riser, the transform hit 2.4 s later and the boss layer. The director plays the intro roar, riser, transform hit and defeat explosion; `main.ts` plays the blackout. Only the riser and transform hit (shared pack) are delivered; the other 17 boss sounds are planned, with no fallback except the dragon roar.

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `boss.intro` | `sfx_boss_intro_roar` | sfx | 1 | - | 95 | boss | new · planned | boss_intro (guardian card, first bout of a chain) and the VMU blackout entry, with mus_stinger_boss_intro; vo_boss_warning at +0.6 s. No fallback: silent until delivered. |
| `boss.telegraph` | `sfx_boss_telegraph` | sfx | 1 | - | 90 | boss | new · planned | warning set (beat 24, 52 frames before the shot), at the form's rate (dragon 0.85, giant 0.8, mecha / juicy 1.0, art 1.1, vmu 1.2), plus the form's flavour. |
| `boss.volley.missile` | `sfx_boss_volley_missile` | sfx | 1 | - | 85 | boss | new · planned | Attack art missile. |
| `boss.volley.energy` | `sfx_boss_volley_energy` | sfx | 1 | - | 85 | boss | new · planned | Attack art laser, bolt, diamond, orb, seed. |
| `boss.volley.roller` | `sfx_boss_volley_roller` | sfx | 1 | - | 85 | boss | new · planned | Attack art roller (floor pattern). |
| `boss.projectile.explode` | `sfx_boss_explosion_small` | sfx | 1 | - | 80 | boss | new · planned | Shot with explodes, bomb pattern, hazard blast. |
| `boss.phase.change` | `sfx_boss_phase_riser` | sfx | 1 | - | 95 | boss | existing (shared pack) | Chain transform start, or a guardian below 40 % health. Bed −12 dB (guardian) or −18 / −12 dB (chain) until the transform hit, released on the bar. Impact duck. Shared pack sfx_boss_riser. |
| `boss.transform` | `sfx_boss_transform_hit` | sfx | 1 | - | 95 | boss | existing (shared pack) | End of a chain transform; guardian riser + 2.4 s. Impact duck (−4 dB). Shared pack sfx_boss_phase_hit. |
| `boss.defeated` | `sfx_boss_defeat_explosion` | sfx | 1 | - | 100 | boss | new · planned | KO + 0.22 s (VMU 0.30 s) when the listener beats a last form; then mus_stinger_boss_defeated at + 1.2 s. |
| `boss.mecha.step` | `sfx_boss_mecha_stomp` | sfx | 1 | - | 80 | boss:mecha | new · planned | Entry of the mecha and juicy forms; mecha telegraph flavour at +0.12 s. |
| `boss.mecha.move` | `sfx_boss_mecha_servo` | sfx | 1 | - | 60 | boss:mecha | new · planned | Telegraph flavour of mecha, juicy and vmu; entry of the vmu form. |
| `boss.dragon.roar` | `sfx_boss_dragon_roar`<br><sub>fallback sfx_boss_intro_roar</sub> | sfx | 1 | - | 90 | boss:dragon | new · planned | Entry of the dragon form; flavour of the Dragonfire and Wing-volley telegraphs. |
| `boss.giant.step` | `sfx_boss_giant_step` | sfx | 1 | - | 80 | boss:giant | new · planned | Entry of the giant and art forms; flavour of the Ground-roll and Spit-missile-screen telegraphs. |
| `boss.hit` | `sfx_boss_hit` | sfx | 1 | - | 70 | boss | new · planned | A player weapon hits the form. |
| `boss.player.shot` | `sfx_boss_player_shot` | sfx | 1 | - | 40 | boss | new · planned | The player's bossAutoShot, at 0.35. |
| `boss.player.beam` | `sfx_boss_player_beam` | sfx | 1 | - | 70 | boss | new · planned | Beam weapon (every 90 frames). |
| `boss.player.ball` | `sfx_boss_player_ball` | sfx | 1 | - | 70 | boss | new · planned | Ball weapon (every 120 frames). |
| `boss.player.shield` | `sfx_boss_shield` | sfx | 1 | - | 65 | boss | new · planned | Shield raised / a shot deflected. |
| `boss.vmu.blackout` | `sfx_boss_blackout` | sfx | 1 | - | 95 | boss | new · planned | VMU blackout entry (main.ts). |

## Crowd and warnings

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `crowd.cheer` | `sfx_crowd_cheer` | sfx | 2 | - | 30 | boot | new · planned | Combo reaching 5+ (240-frame cooldown); 0.2 s after the victory stinger for a guardian in the yacht or bar. |
| `crowd.gasp` | `sfx_crowd_gasp` | sfx | 1 | - | 30 | boot | new · planned | Counter-hit, 0.1 s after sfx_counter_hit. |
| `crowd.roar.ko` | `sfx_crowd_roar_ko` | sfx | 1 | - | 35 | boot | new · planned | KO + 0.9 s in a fight with a zone; not on a time-out. |
| `hud.timer.low` | `sfx_low_timer_tick` | sfx | 1 | - | 60 | boot | new · planned | Once per second for the last 10 s of matchDepth.remaining. |
| `hud.health.low` | `sfx_heartbeat_loop` | sfx | 1 | yes | 60 | boot | existing (shared pack) | Loop at −8 dB while the listener is below 25 % health (exit above 30 %; rate 1–1.25 with the 1.2 kHz low-pass), and at 1.25 under last-hit tension. Shared pack. |
| `fight.time.up` | `sfx_time_buzzer` | sfx | 1 | - | 85 | boot | new · planned | KO by time; vo_time at +0.1 s, vo_draw at +1.0 s on equal health. |

## Ambience

The zone bed (`amb_<bed>`) plays from the versus card to the result, crossfading in over 1.5 s and out over 1 s; the zone crowd loop (`amb_crowd_<bed>`, planned) plays from FIGHT! to the result. A weather overlay is added when the **active story location title** (story fights; `currentStage` is always the chapter's base stage there) or else the stage name matches; weather beds decode only while they play. Ambience runs at the Effects slider × 0.55 and has its own ducks: −30 dB under the KO near-silence then a +4 dB crowd swell, −10 dB while paused, and off through the VMU blackout.

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `ambience.zone.trenches` | `amb_trenches` | ambience | 1 | yes | 10 | zone:trenches | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.city` | `amb_city` | ambience | 1 | yes | 10 | zone:circuit | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.yacht` | `amb_yacht` | ambience | 1 | yes | 10 | zone:yacht | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.castle` | `amb_castle` | ambience | 1 | yes | 10 | zone:throne | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.bar` | `amb_bar` | ambience | 1 | yes | 10 | zone:bar | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.verse` | `amb_verse` | ambience | 1 | yes | 10 | zone:verse | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.hatchery` | `amb_hatchery` | ambience | 1 | yes | 10 | zone:hatchery | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.ranch` | `amb_ranch` | ambience | 1 | yes | 10 | zone:ranch | new · delivered | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.crowd.trenches` | `amb_crowd_trenches` | ambience | 1 | yes | 20 | zone:trenches | new · planned | Arena crowd loop under amb_trenches, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.city` | `amb_crowd_city` | ambience | 1 | yes | 20 | zone:circuit | new · planned | Arena crowd loop under amb_city, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.yacht` | `amb_crowd_yacht` | ambience | 1 | yes | 20 | zone:yacht | new · planned | Arena crowd loop under amb_yacht, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.castle` | `amb_crowd_castle` | ambience | 1 | yes | 20 | zone:throne | new · planned | Arena crowd loop under amb_castle, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.bar` | `amb_crowd_bar` | ambience | 1 | yes | 20 | zone:bar | new · planned | Arena crowd loop under amb_bar, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.verse` | `amb_crowd_verse` | ambience | 1 | yes | 20 | zone:verse | new · planned | Arena crowd loop under amb_verse, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.hatchery` | `amb_crowd_hatchery` | ambience | 1 | yes | 20 | zone:hatchery | new · planned | Arena crowd loop under amb_hatchery, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.crowd.ranch` | `amb_crowd_ranch` | ambience | 1 | yes | 20 | zone:ranch | new · planned | Arena crowd loop under amb_ranch, from FIGHT! to the result (28.5 s). Swells +4 dB after the KO near-silence. No fallback: silent until delivered. |
| `ambience.weather.rain` | `amb_weather_rain` | ambience | 1 | yes | 10 | weather | new · delivered | Overlay on the zone bed. /\brain\b\|monsoon\|spillway/. Keyed on the active story location when present, else the stage name. |
| `ambience.weather.storm` | `amb_weather_storm` | ambience | 1 | yes | 10 | weather | new · delivered | Overlay on the zone bed. /storm\|squall/. Keyed on the active story location when present, else the stage name. |
| `ambience.weather.snow_wind` | `amb_weather_snow_wind` | ambience | 1 | yes | 10 | weather | new · delivered | Overlay on the zone bed. /snow\|frost\|winter/ outside the Hatchery and Verse. Keyed on the active story location when present, else the stage name. |
| `ambience.weather.night_insects` | `amb_weather_night_insects` | ambience | 1 | yes | 10 | weather | new · delivered | Overlay on the zone bed. /moonlit\|moon\|lantern\|starlit\|moonflower/ in Ranch, Yacht, Bar. Keyed on the active story location when present, else the stage name. |

### Weather keyword matches (story locations and stages, deduplicated)

| Overlay | Rule | Matches |
|---|---|---|
| `amb_weather_storm` | /storm\|squall/ | Upper deck in a storm; Stormlit Arcade; Stormwind Mill; Sapphire Squall |
| `amb_weather_snow_wind` | /snow\|frost\|winter/ outside the Hatchery and Verse | Snow-swept battlements; Frostglass Bastion; Winter Floodwall; Frostblue Homestead; Azure Snow Court |
| `amb_weather_night_insects` | /moonlit\|moon\|lantern\|starlit\|moonflower/ in Ranch, Yacht, Bar | Lantern-lit barn; Moonlit Dry Dock; Moonlit Creek Crossing; Silver Moon Berth; Moonflower Stable; Indigo Lantern Balcony |
| `amb_weather_rain` | /\brain\b\|monsoon\|spillway/ | Rainworks Spillway; Violet Monsoon; Jade Rain District; Emerald Rain Paddock |

## Music director and stingers

Existing beds and the menu theme are never replaced or re-encoded; the story music carry between fights is unchanged. The director (`src/musicDirector.ts`) copies the track and bed from `fightMusicCue` and adds layers, stingers, ducks and ambience. Stingers never overlap: each waits for the one playing. Full transition table: SOUND_ARCHITECTURE.md §3.2.

| State | Music | Entered when |
|---|---|---|
| menu | `mus_menu` | selection / partner picker open |
| story_map | `mus_story_map` (the synth `SONGS.story` is its fallback) | story route, slates, cutscenes, results when no fight is carried |
| versus | `mus_stinger_versus` (or `mus_stinger_story_encounter` for a story card from the menu or map); zone ambience starts | versus card, once per card |
| boss_intro | bed held at −18 dB, `mus_stinger_boss_intro` + `sfx_boss_intro_roar`, released on the next bar | a guardian's card, or the first bout of a chain |
| fight | `mus_zone_<bed>` + `amb_<bed>` + weather; `amb_crowd_<bed>` from FIGHT! | countdown starts |
| final_round | `mus_stinger_final_round`, then `mus_layer_<bed>` from the next bar, bar-synced | best-of-3 at 1–1; elsewhere either fighter below 35 % health or under 15 s left |
| low health (modifier) | 1.2 kHz low-pass + `sfx_heartbeat_loop` (rate 1–1.25) | listener below 25 % health, until above 30 % |
| last-hit tension (modifier) | bed −4 dB, heartbeat at 1.25 | a K.O. would decide the match and the deciding side is at or below 12 % (exit 16 %); not in practice modes |
| pause (modifier) | bed −8 dB + 900 Hz low-pass, ambience −10 dB | paused |
| boss_p1 | zone bed + zone layer | a chain's fighter bout, or a guardian before 40 % |
| boss_p2 | zone bed + `mus_layer_boss`, after `sfx_boss_phase_riser` → `sfx_boss_transform_hit` | a chain transform, a guardian below 40 % health, the VMU blackout entry |
| ko | near-silence −30 dB (220 ms), then −12 dB; KO boom or `mus_stinger_time_up` | KO edge (online: confirmed) |
| boss_defeated | `sfx_boss_defeat_explosion` → `mus_stinger_boss_defeated` | the listener beats a last form (vmu, mecha, art, dragon, juicy) |
| round_end | bed −8 dB; `mus_stinger_round_win` for a won round | best-of-3 continues, KO + 1.3 s |
| victory / defeat / draw_end | `mus_stinger_victory_<zone>` / `mus_stinger_defeat` / none | result phase |
| carry | the bed continues, no layer | story carry after a result |
| chapter arrival (not a state) | `mus_stinger_chapter_clear` + `ui_chapter_unlock`, from `storyMode` | next chapter's arrival scene |

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `music.menu` | `mus_menu`<br><sub>fallback synth:SONGS.menu</sub> | music | 1 | yes | 100 | boot | existing | 125 BPM, 30 bars, loop 57.6 s (music_manifest.json). Never re-encoded. |
| `music.fight.trenches` | `mus_zone_trenches`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:trenches | existing | 128 BPM, 192 bars, 360 s. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.city` | `mus_zone_city`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:circuit | existing | 125 BPM, 192 bars, 368.64 s. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.yacht` | `mus_zone_yacht`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:yacht | existing | 125 BPM, 192 bars, gain 1.047. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.castle` | `mus_zone_castle`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:throne | existing | 125 BPM, 192 bars. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.bar` | `mus_zone_bar`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:bar | existing | 125 BPM, 160 bars, 307.2 s. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.verse` | `mus_zone_verse`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:verse | existing | 125 BPM, 192 bars. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.hatchery` | `mus_zone_hatchery`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:hatchery | existing | 125 BPM, 192 bars, gain 0.944. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| `music.fight.ranch` | `mus_zone_ranch`<br><sub>fallback synth:SONGS.fight</sub> | music | 1 | yes | 100 | zone:ranch | existing | 125 BPM, 192 bars. Loop region from FIGHT_BED_SPECS (src/audio.ts). Story music carry unchanged. Never re-encoded. |
| (fallback only) | `synth_song_menu` | music | 0 | yes | 100 | boot | synth | SONGS.menu (92 BPM). Fallback of mus_menu. |
| (fallback only) | `synth_song_fight` | music | 0 | yes | 100 | boot | synth | SONGS.fight (138 BPM). Fallback when a zone bed fails to decode. |
| (fallback only) | `synth_song_story` | music | 0 | yes | 100 | boot | synth | SONGS.story (104 BPM). Played today on the story map; replaced by mus_story_map, kept as its fallback. |
| `music.layer.trenches` | `mus_layer_trenches` | music | 1 | yes | 100 | zone:trenches | new · delivered | Percussion-only intensity layer, 8 bars at 128 BPM, bar-synced over mus_zone_trenches. Director states final_round and boss_p1. |
| `music.layer.city` | `mus_layer_city` | music | 1 | yes | 100 | zone:circuit | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_city. Director states final_round and boss_p1. |
| `music.layer.yacht` | `mus_layer_yacht` | music | 1 | yes | 100 | zone:yacht | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_yacht. Director states final_round and boss_p1. |
| `music.layer.castle` | `mus_layer_castle` | music | 1 | yes | 100 | zone:throne | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_castle. Director states final_round and boss_p1. |
| `music.layer.bar` | `mus_layer_bar` | music | 1 | yes | 100 | zone:bar | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_bar. Director states final_round and boss_p1. |
| `music.layer.verse` | `mus_layer_verse` | music | 1 | yes | 100 | zone:verse | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_verse. Director states final_round and boss_p1. |
| `music.layer.hatchery` | `mus_layer_hatchery` | music | 1 | yes | 100 | zone:hatchery | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_hatchery. Director states final_round and boss_p1. |
| `music.layer.ranch` | `mus_layer_ranch` | music | 1 | yes | 100 | zone:ranch | new · delivered | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_ranch. Director states final_round and boss_p1. |
| `music.stinger.victory` | `mus_stinger_victory`<br><sub>fallback synth_win</sub> | music | 1 | - | 100 | boot | new · delivered | Match won with no zone (the zone victory stingers fall back to it). Played at full level as the bed fades. |
| `music.stinger.defeat` | `mus_stinger_defeat`<br><sub>fallback synth_lose</sub> | music | 1 | - | 100 | boot | new · delivered | Match lost. Ducks the current track. |
| `music.stinger.roundWin` | `mus_stinger_round_win`<br><sub>fallback synth_win</sub> | music | 1 | - | 100 | boot | new · delivered | KO + 1.3 s, round won (listener, or any win in local versus) in a best-of-3 that continues, unless the perfect stinger played. −8 dB bed duck. |
| `music.stinger.versus` | `mus_stinger_versus` | music | 1 | - | 100 | boot | new · delivered | Versus card (once per card, no boss to introduce); ui_versus_slam layers under it. −8 dB bed duck. |
| `music.stinger.chapterClear` | `mus_stinger_chapter_clear` | music | 1 | - | 100 | boot | new · delivered | Story chapter arrival (storyMode), with ui_chapter_unlock. Played outside the director: the engine's −8 dB stinger duck. |
| `music.stinger.victory.trenches` | `mus_stinger_victory_trenches`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:trenches | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.city` | `mus_stinger_victory_city`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:circuit | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.yacht` | `mus_stinger_victory_yacht`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:yacht | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.castle` | `mus_stinger_victory_castle`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:throne | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.bar` | `mus_stinger_victory_bar`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:bar | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.verse` | `mus_stinger_victory_verse`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:verse | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.hatchery` | `mus_stinger_victory_hatchery`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:hatchery | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.victory.ranch` | `mus_stinger_victory_ranch`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 90 | zone:ranch | new · planned | Match won in this zone (the result phase, 0.5 s or more after the KO). Falls back to mus_stinger_victory. |
| `music.stinger.perfect` | `mus_stinger_perfect` | music | 1 | - | 90 | boot | new · planned | KO + 1.3 s when the winner is untouched (listener, or anyone in local versus; not chain bosses). Replaces the round-win stinger. |
| `music.stinger.timeUp` | `mus_stinger_time_up` | music | 1 | - | 90 | boot | new · planned | KO by time: plays instead of sfx_ko_slowmo_boom, with sfx_time_buzzer. |
| `music.stinger.finalRound` | `mus_stinger_final_round` | music | 1 | - | 90 | boot | new · planned | Entering final_round: best-of-3 at 1–1, or below 35 % health or 15 s left elsewhere. The zone layer starts on the next bar. |
| `music.stinger.storyEncounter` | `mus_stinger_story_encounter` | music | 1 | - | 90 | boot | new · planned | A story versus card opened from the menu or map, instead of mus_stinger_versus. |
| `music.story` | `mus_story_map`<br><sub>fallback synth_song_story</sub> | music | 1 | yes | 100 | story | new · delivered | Story route / map / slate / cutscene / result screens when no fight is carried. 125 BPM, D major, 28 bars (53.76 s). Decoded only while it plays. |
| `music.layer.boss` | `mus_layer_boss` | music | 1 | yes | 100 | boss | new · delivered | boss_p2 and the last forms, bar-synced over the zone bed. Written at 125 BPM; on a Trenches bed it plays at 128/125. |
| `music.stinger.bossIntro` | `mus_stinger_boss_intro` | music | 1 | - | 100 | boss | new · delivered | boss_intro: bed held at −18 dB for at least 2.4 s, released on the next bar once the fight starts; with sfx_boss_intro_roar. |
| `music.stinger.bossDefeated` | `mus_stinger_boss_defeated`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 100 | boss | new · delivered | KO + 1.2 s after sfx_boss_defeat_explosion; bed held at −12 dB. |

## Generation budget and size

- Delivered: 67 new files plus 3 shared-pack files, 7.79 MB in all (ambience 2.29 MB, weather 1.14 MB, layers 2.21 MB, stingers 0.64 MB, story loop 0.86 MB, announcer 0.27 MB, SFX 0.38 MB).
- Planned: 105 ids, 120 files, about 209 credits, in priority order and batches of 5 in [resume_plan.json](resume_plan.json). At the current sizes that is roughly 5 MB more, which would pass the 12 MB new-audio ceiling in `tests/sound-catalog.test.ts` (crowd loops are the largest part); see SOUND_ARCHITECTURE.md §11.
- Per-file ceilings (`tests/sound-catalog.test.ts`): ui 20 KB, sfx 60 KB, stinger 160 KB, layer 300 KB, ambience 320 KB, story 1.2 MB.
- Dist: the release build measures 702.3 MB against `DIST_BUDGET_MB` 710.

## Appendix: Team Special family by fighter (228)

Full per-fighter rows (name, special, shape, signature object, rule, projectile family) are in [special_families.json](special_families.json).

- **holy** (40): bimba, gpm, thxobama, freshprince, mlk, sproto704, sproto1187, sproto1668, sproto2075, sproto2177, sproto2344, sproto3215, uncmasterflex, gryph, godmod3d, reverend, maxbiggums, anni, mrgoldrobe, sproteth, thesprotowholivedeth, pongohpos10i, stoto, aktree, melo, bs9090eth, pr0lificeth, sprotomichaelsaylor, pilgrim, berserk, mikemike, godsson, homosproto, pars, cryptobartender, contresens, sprotosurvivor, sprotolg, sidelinereferee, bgbadger
- **cosmic** (35): lifeisameme, sproto832, sproto999, sproto1414, sproto1477, sproto1870, sprog, greatcharly, prim, wifebeater, aleksander, realityarchitect, danocrypto, nomis, saburdo, fplgremlin, tdeth, giavannykitchens, renzo, wireitwell, bidnehhh, infinitysplitter, cryptoviking420, zippy, onememeaday, drzmoody, croy, johnson, isaac, obamasega420, cryptorizzler, sprotopia, yusuf, jameskaminski, corn
- **cash** (31): erik, rlarsson, michael, sproto831, sproto1601, sproto2101, sproto3106, vitaliketh, urmometh, jasper, satoshi, potocaicai, benjamin, fiatfudder, godether, sirbitcoin, julian, ceo, bitcoind1rk, stonkyleg69, veryseriousinvestor, marfrog, tradertimmy, dollarbitcoin, cryptomonger, accidentallyrich, razz, kerrieanne, slakesly, 86gwei, zebracorn
- **electric** (28): cyberviber, clobrwn, hermionemichelleamyrose, ciphersproto, sprotocius, chrisfowler, seph0x, twinnyneutron, micsash, jayquant, lilgoldied, indiapolice, agentsproto, tingsmol, loqi, feistyboi, lowernipple, bigal, np, slabcorn, lestrange, laserbach, freedfrida, mildtacos, d86, autistophrenicsprotagonist, bobdobbs, zakarum
- **wind** (22): blorfo, sproto834, sproto1011, sproto1093, sproto1335, sproto1345, sproto1815, sproto2010, sproto2569, sproto2789, sproto3235, loadthebags, sisma, nosmileclown, olnoname, peterpan, rmacpdx, spruto, rektina, davidcd, janitor, otorps
- **mech** (15): sproto1499, sproto2884, vaudream, sprotosales, herbpowell, sirdidit, wyrmblvnt, chonky, degenpress, osho, spunow, forchaneth, familywagon, crumpleii, cantankerous
- **toxic** (12): sproto215, sproto651, sproto837, sproto2531, sproto3181, brainsprot, sprotopotamus, pinewaffle, crippledlover, cam, gluttony, stonedalabamahuman
- **fire** (11): sproto943, sproto2381, sproto2616, xalt, willuminati, emix, solanadelray, frej, usedtowels, glow, durlan
- **shadow** (10): sproto313, sproto865, captainhowdy, aaron, pirate, xav, moonshiller, buddhashadow, ghostsprotocol, sprotomidnightfx
- **water** (10): sproto3152, zepump, rainman, mrhorsemeat, vicoo, kern, cryptoboy, sweatpantstrust, zudi, teahupoo
- **martial** (9): sproto102, sproto282, sproto763, sproto818, sproto1625, sproto2210, sproto3224, chaton, sober
- **ice** (5): sproto2322, azkarah, samixsproto, hdizzy, felixsprotoarc
