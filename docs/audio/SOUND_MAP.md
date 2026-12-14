# Sound map — Sproto Fighter (Sproto Arena)

Step B of the audio overhaul. Source of truth: [sound_manifest.json](sound_manifest.json) (one entry per sound id, AUDIO_SPEC §7).
Generation prompts: [prompts.json](prompts.json). Fighter → Team Special family table: [special_families.json](special_families.json).
Audit this builds on: [SOUND_QA.md](SOUND_QA.md). Binding decisions: folders, bitrates, director states and the fix list from the lead.

## Summary

- **210 sound ids, 220 files**: 51 existing (40 combat MP3s, ui_select, retain.wav, menu theme, 8 zone beds — files never changed), 8 synth-only fallbacks, 151 new.
- New and already generated: 21 ids (8 zone ambience beds, 8 percussion layers, 5 stingers; 1615 credits spent).
- New and still to generate: 130 ids. Of these, the SFX/UI set is **124 files, about 265 credits** (ui 19, movement 25, combat 16, specials 24, projectiles 14, boss 19, crowd_warnings 7); the lead owns 24 items (4 weather beds, story-map loop, boss layer, 2 boss stingers, 16 announcer lines; about 1504 credits).
- Paths are relative to `public/`. Variants are `_01.._0N` files, round-robin without immediate repeats. Fallback: the id (or `synth:<SoundName>`) played when a file is missing or not decoded; nothing throws.
- Triggers are render-side event names (SoundTracker / a sibling AnimationSoundTracker / main.ts / UI). The simulation emits nothing and is never touched. Online, announcer, KO, round, time and meter-full cues come from the confirmed-event channel (RollbackSession onConfirmed); hit feel stays on the predicted state with a move age guard (`t <= 3` when first seen).
- One trigger can map to several ids only where scope picks one: `fight.special.start` / `fight.special.contact` by the fighter (bespoke clip, else its family), `fight.projectile.fire` / `fight.projectile.hit` by projectile family.

### Buses and mixing

| Bus | Carries | Slider | Ducking |
|---|---|---|---|
| music | menu theme, zone beds, percussion layers, stingers, story loop, synth songs | music | −6 dB under announcer lines; −4 dB for ~250 ms under KO, heavy impacts and boss slams (30 ms attack, 300 ms release); −18 dB dip for boss_intro; −10 dB + low-pass while paused |
| ambience | zone beds + weather overlays | sfx | follows music ducks at half depth |
| sfx | combat, movement, specials, projectiles, boss, crowd, warnings (existing compressor stays) | sfx | — |
| ui | menus, HUD ticks, versus slam | sfx | never ducked |
| voice | announcer, retain.wav | sfx | — |

Priority (0–100, higher wins a voice when a bus is full): announcer/music 100, KO and boss events 90–100, specials 80–85, hits 75–80, throws/blocks 65–75, projectiles 60–65, swings 55–60, UI 30–70, movement 25–55, crowd 30–35, ambience 10. Pitch jitter ±6% footsteps/impacts, ±5% swings/projectiles, ±2–3% UI, 0 for music, voice and one-off stings.

## UI

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `ui.move` | `ui_select`<br><sub>fallback synth:menuMove</sub> | ui | 1 | - | 40 | boot | existing | Soft bassy click; stays for focus moves and slider drags. Today it also plays for confirm/back; those move to ui_confirm / ui_back. Pinned < 20 KB by tests/combat-sfx.test.ts. |
| (fallback only) | `synth_menu` | ui | 0 | - | 50 | boot | synth | Square blips menuMove / menuConfirm / menuBack. Fallback of ui_select, ui_confirm, ui_back. |
| `ui.confirm` | `ui_confirm`<br><sub>fallback synth_menu</sub> | ui | 1 | - | 50 | boot | new | Button click / Enter. Never ducked. |
| `ui.back` | `ui_back`<br><sub>fallback synth_menu</sub> | ui | 1 | - | 50 | boot | new | sproto-menu-ui cancel, Escape, P1/P2 side switch back. |
| `ui.select.cursor` | `ui_cursor`<br><sub>fallback ui_select</sub> | ui | 1 | - | 40 | boot | new | Roster grid / zone rail navigation (selectionMenu navigate). Generic focus keeps ui_select. |
| `ui.select.lockIn`<br>`ui.partner.confirm` | `ui_lock_in`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 60 | boot | new | Fighter / rival / partner chosen (selectionMenu choose, partnerPicker). |
| `ui.select.random` | `ui_random_roll`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 55 | boot | new | Random fighter or random stage. |
| `ui.pause.open` | `ui_pause_open`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 60 | boot | new | showOverlay (pause). Music ducks -10 dB + low-pass while paused. |
| `ui.pause.close` | `ui_pause_close`<br><sub>fallback ui_back</sub> | ui | 1 | - | 60 | boot | new | Resume. |
| `ui.online.matchFound` | `ui_match_found`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 70 | boot | new | beginOnline: "Opponent found!". Audible when alt-tabbed only if the context is running. |
| `ui.online.connectionLost`<br>`ui.online.desync`<br>`ui.online.failed` | `ui_connection_lost`<br><sub>fallback ui_back</sub> | ui | 1 | - | 70 | boot | new | Connection lost / failed / desync / forfeit overlays. |
| `ui.result.tally` | `ui_result_tally` | ui | 1 | - | 55 | boot | new | Online result Ticket delta and story result counters. |
| `story.map.nodeSelect` | `ui_map_node_select`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 50 | story | new | Campaign map location / encounter pick. |
| `story.chapter.unlock` | `ui_chapter_unlock`<br><sub>fallback ui_confirm</sub> | ui | 1 | - | 65 | story | new | New chapter / region opened; mus_stinger_chapter_clear plays first. |
| `story.cutscene.panel` | `ui_cutscene_swoosh` | ui | 1 | - | 45 | story | new | Each cutscene panel / chapter slate advance. |
| `story.dialog.blip` | `ui_dialog_blip` | ui | 3 | - | 30 | story | new | Round-robin, one blip every 2-3 characters while text types; stops when the line completes. |
| `ui.versus.slam` | `ui_versus_slam` | ui | 1 | - | 70 | boot | new | Versus card panels meet; layered under mus_stinger_versus. |
| `fight.countdown.tick` | `ui_countdown_tick`<br><sub>fallback synth_round_start</sub> | ui | 1 | - | 70 | boot | new | 3 / 2 / 1 of createFightCountdown (60 f apart). FIGHT! is vo_fight. |
| `hub.toast.reward` | `ui_reward_chime`<br><sub>fallback atk_charge</sub> | ui | 1 | - | 55 | boot | new | hubToast ticket / relic reward. |

## Announcer and voice

Voice "Don - deep epic trailer" (`JJCR1UICgHnHljtvu5uF`), generated by the lead. `continue` is left out: the game has no continue screen (story offers Retry buttons). `perfect` needs a render-side check (winner at full health on the KO frame).

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `voice.michael.retain` | `vo_retain` | voice | 1 | - | 85 | fighter:michael | existing | Michael's callout. Moves from HTMLAudioElement onto the Web Audio voice bus (follows the sliders). Online: from confirmed rollback events only. |
| `announcer.round.1` | `vo_round_1` | voice | 1 | - | 100 | boot | new | "Round one!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.round.2` | `vo_round_2` | voice | 1 | - | 100 | boot | new | "Round two!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.round.3` | `vo_round_3` | voice | 1 | - | 100 | boot | new | "Round three!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.round.final` | `vo_final_round` | voice | 1 | - | 100 | boot | new | "Final round!". Music ducks -6 dB under the line. Online: confirmed events only. Best-of-3 at 1-1 / match point. |
| `announcer.fight` | `vo_fight`<br><sub>fallback synth_round_start</sub> | voice | 1 | - | 100 | boot | new | "Fight!". Music ducks -6 dB under the line. Online: confirmed events only. on the FIGHT! frame of the countdown (frame 180). |
| `announcer.ko` | `vo_ko` | voice | 1 | - | 100 | boot | new | "K.O.!". Music ducks -6 dB under the line. Online: confirmed events only. if the model spells it out, retry the text as "Kay-oh!". |
| `announcer.doubleKo` | `vo_double_ko` | voice | 1 | - | 100 | boot | new | "Double K.O.!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.perfect` | `vo_perfect` | voice | 1 | - | 100 | boot | new | "Perfect!". Music ducks -6 dB under the line. Online: confirmed events only. render-side check: winner at full health on the KO frame. |
| `announcer.time` | `vo_time` | voice | 1 | - | 100 | boot | new | "Time!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.draw` | `vo_draw` | voice | 1 | - | 100 | boot | new | "Draw!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.result.youWin` | `vo_you_win` | voice | 1 | - | 100 | boot | new | "You win!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.result.youLose` | `vo_you_lose` | voice | 1 | - | 100 | boot | new | "You lose!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.result.p1Wins` | `vo_player_1_wins` | voice | 1 | - | 100 | boot | new | "Player one wins!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.result.p2Wins` | `vo_player_2_wins` | voice | 1 | - | 100 | boot | new | "Player two wins!". Music ducks -6 dB under the line. Online: confirmed events only. |
| `announcer.ready` | `vo_ready` | voice | 1 | - | 100 | boot | new | "Get ready!". Music ducks -6 dB under the line. Online: confirmed events only. intro / GET READY banner. |
| `announcer.boss.warning` | `vo_boss_warning` | voice | 1 | - | 100 | boot | new | "Warning! Boss approaching!". Music ducks -6 dB under the line. Online: confirmed events only. story boss form entry and hub boss intros. |

Round flow: versus card (`mus_stinger_versus` + `ui_versus_slam`) → intro "GET READY" (`vo_ready`) → countdown 3/2/1 (`ui_countdown_tick`) → FIGHT! frame 180 (`vo_fight`; the old `roundStart` synth fired ~2.1 s early) → round N in best-of-3: `vo_round_2`/`vo_round_3`, or `vo_final_round` at 1–1.

## Movement and body

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `move.dash` | `atk_dash`<br><sub>fallback synth:dash</sub> | sfx | 1 | - | 45 | boot | existing |  |
| `move.footstep` | `sfx_footstep` | sfx | 4 | - | 25 | boot | new | Walk contact poses (phase crosses 0 and 0.5 of the atlas walk cycle, ~5.4 steps/s); run = same clips at +2 dB, faster cadence. |
| `move.jump` | `sfx_jump` | sfx | 2 | - | 40 | boot | new | Grounded -> airborne with vy < 0, no reaction. |
| `move.land` | `sfx_land` | sfx | 2 | - | 40 | boot | new | Airborne -> grounded without a knockdown. |
| `fight.knockdown.bodyfall` | `sfx_bodyfall`<br><sub>fallback atk_medium</sub> | sfx | 2 | - | 70 | boot | new | reaction.phase flight -> down (the hit effect at FLOOR-8). Replaces the medium-punch clip. Gain scaled by fall vy. A K.O.'d body plays ko instead. |
| `fight.wakeup.quick` | `sfx_quick_rise` | sfx | 1 | - | 55 | boot | new | riseDelay 6 (quick rise). |
| `fight.wakeup` | `sfx_wakeup` | sfx | 1 | - | 40 | boot | new | reaction.phase down -> rise with the normal delay. |
| `fight.swing.light` | `sfx_whoosh_light`<br><sub>fallback atk_light</sub> | sfx | 3 | - | 55 | boot | new | Move start of light, low, airLight. Swing only: identical for whiff, block and hit. |
| `fight.swing.medium` | `sfx_whoosh_medium`<br><sub>fallback atk_medium</sub> | sfx | 3 | - | 55 | boot | new | Move start of medium, airMedium, launcher. |
| `fight.swing.heavy` | `sfx_whoosh_heavy`<br><sub>fallback atk_heavy</sub> | sfx | 3 | - | 60 | boot | new | Move start of heavy, sweep, airHeavy. |
| `fight.launch` | `sfx_launch_whoosh` | sfx | 1 | - | 50 | boot | new | reaction.kind launch (vy set negative on hit). |
| `fight.wall.thud` | `sfx_wall_thud` | sfx | 1 | - | 50 | boot | new | Knockdown flight clamped at the arena wall. |

**Throw sequence** (was 4 clips: light punch, grab, light punch, medium punch): grab whiff → `sfx_whoosh_light`; catch → `sfx_throw_catch`; release → `sfx_throw_slam`; the release damage hit and the landing are covered by the slam and not voiced again.

## Combat feedback

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| (fallback only) | `atk_light`<br><sub>fallback synth:hitLight</sub> | sfx | 1 | - | 75 | boot | existing | Whole-attack clip (swing + impact). Played today for whooshLight and hitLight. After the split it is the load-failure fallback of sfx_impact_light / sfx_whoosh_light. |
| (fallback only) | `atk_medium`<br><sub>fallback synth:hitMedium</sub> | sfx | 1 | - | 75 | boot | existing | Whole-attack clip. Fallback of sfx_impact_medium / sfx_whoosh_medium. No longer used for knockdown body-falls. |
| (fallback only) | `atk_heavy`<br><sub>fallback synth:hitHeavy</sub> | sfx | 1 | - | 75 | boot | existing | Whole-attack clip. Fallback of sfx_impact_heavy / sfx_whoosh_heavy. |
| (fallback only) | `atk_grab`<br><sub>fallback synth:throw</sub> | sfx | 1 | - | 70 | boot | existing | Catch + slam in one clip. Fallback of sfx_throw_catch / sfx_throw_slam (a throw now plays catch then slam only). |
| `fight.block` | `atk_block`<br><sub>fallback synth:block</sub> | sfx | 1 | - | 65 | boot | existing | A blocked hit plays only this (no attack clip). |
| `fight.block.just` | `atk_justdefend`<br><sub>fallback synth:justDefend</sub> | sfx | 1 | - | 70 | boot | existing |  |
| `fight.throw.break` | `atk_tech`<br><sub>fallback synth:tech</sub> | sfx | 1 | - | 70 | boot | existing |  |
| `fight.meter.cleanFinish`<br>`tutorial.lessonCleared` | `atk_charge`<br><sub>fallback synth:charge</sub> | sfx | 1 | - | 55 | boot | existing |  |
| `fight.ko.land` | `ko`<br><sub>fallback synth:ko</sub> | sfx | 1 | - | 95 | boot | existing | K.O. body crash + bass drop. Moves from the KO frame to the moment the K.O.'d body lands (after sfx_ko_impact and sfx_ko_slowmo_boom). |
| (fallback only) | `ko_alt`<br><sub>fallback synth:ko</sub> | sfx | 1 | - | 0 | boot | existing | Shipped in the repo, never played, excluded from dist (KO_ALTERNATE_FILE). |
| (fallback only) | `synth_round_start` | sfx | 0 | - | 50 | boot | synth | Two square blips (roundStart). Replaced by ui_countdown_tick + vo_fight on the FIGHT! frame; kept as the fallback of vo_fight. |
| (fallback only) | `synth_win` | sfx | 0 | - | 50 | boot | synth | Triangle arpeggio C5 E5 G5 C6 (win). Replaced by mus_stinger_round_win / mus_stinger_victory; kept as their fallback. |
| (fallback only) | `synth_lose` | sfx | 0 | - | 50 | boot | synth | Triangle descending G4 E4 C4 A3 (lose). Replaced by mus_stinger_defeat; kept as its fallback. |
| (fallback only) | `synth_combat_voices` | sfx | 0 | - | 50 | boot | synth | SOUND_VOICES: one synth voice per SoundName, played when a recorded clip has not decoded. |
| `fight.throw.catch` | `sfx_throw_catch`<br><sub>fallback atk_grab</sub> | sfx | 1 | - | 70 | boot | new | throwState null -> set. The grab whiff plays sfx_whoosh_light only if nothing is caught. |
| `fight.throw.slam` | `sfx_throw_slam`<br><sub>fallback atk_grab</sub> | sfx | 1 | - | 75 | boot | new | throwState hold -> release. The release damage hit and the landing body-fall are not voiced again (one sequence). |
| `fight.hit.light` | `sfx_impact_light`<br><sub>fallback atk_light</sub> | sfx | 2 | - | 75 | boot | new | hit effect, freeze 4. |
| `fight.hit.medium` | `sfx_impact_medium`<br><sub>fallback atk_medium</sub> | sfx | 2 | - | 75 | boot | new | hit effect, freeze 6. |
| `fight.hit.heavy` | `sfx_impact_heavy`<br><sub>fallback atk_heavy</sub> | sfx | 2 | - | 78 | boot | new | hit effect, freeze 9. Ducks music -4 dB for 250 ms. |
| `fight.hit.counter` | `sfx_counter_hit` | sfx | 1 | - | 80 | boot | new | Layered on the impact when the hit effect colour is #ff8844 (match depth). |
| `fight.block.chip` | `sfx_chip` | sfx | 1 | - | 55 | boot | new | HP drop while in blockstun; layered after atk_block. |
| `fight.combo.tick` | `sfx_combo_tick` | sfx | 1 | - | 50 | boot | new | f.combo rises from 2 up; playbackRate steps +1 semitone per hit (cap +12). |
| `fight.ko.boom` | `sfx_ko_slowmo_boom` | sfx | 1 | - | 95 | boot | new | After 150-300 ms near-silence at koSlow start; with vo_ko. Ducks music. |
| `fight.ko.hit` | `sfx_ko_impact`<br><sub>fallback ko</sub> | sfx | 1 | - | 95 | boot | new | The final hit on the KO frame (winner set). Online: confirmed state only. |
| `fight.meter.pip` | `sfx_meter_pip` | sfx | 1 | - | 45 | boot | new | f.pips rises by any path other than a clean finish (which plays atk_charge). |
| `fight.meter.full` | `sfx_meter_full`<br><sub>fallback atk_charge</sub> | sfx | 1 | - | 65 | boot | new | f.pips reaches 3 from damage / guard (TEAM SPECIAL READY). |
| `fight.relay.ready` | `sfx_relay_ready`<br><sub>fallback sfx_meter_full</sub> | sfx | 1 | - | 65 | boot | new | Notice RELAY READY (clean finish fills the third pip). Plays instead of sfx_meter_full, after atk_charge. |

**Swing / hit split.** Move start plays the swing-only whoosh for light, medium and heavy (identical for whiff, block and hit). A landed hit adds `sfx_impact_*` by hit stop (4 / 6 / 9 frames); a blocked hit adds only `atk_block` (+ `sfx_chip` on chip damage); a whiff stays a whoosh. Counter-hit layers `sfx_counter_hit` (+ `sfx_crowd_gasp`).

**KO sequence.** KO frame: `sfx_ko_impact` → 150–300 ms near-silence (music and ambience ducked, koSlow) → `sfx_ko_slowmo_boom` + `vo_ko` (or `vo_double_ko`) → body lands: `ko` (ko_01) → `sfx_crowd_roar_ko` → `mus_stinger_round_win` / `mus_stinger_victory` / `mus_stinger_defeat` (+ `vo_you_win` …). Time-up: `sfx_time_buzzer` + `vo_time`, then `vo_draw` on equal health. Online: from confirmed state only.

## Team Specials

The 27 fighters in `FIGHTER_SPECIAL_FILES` keep their bespoke whole-special clip. The other **228** get a family: `sfx_special_<family>_activate` at the special start and `sfx_special_<family>_impact` on each of the 2–6 contacts (`COMBAT_STYLES[id].specialFrames`; last contact +2 dB). `atk_special` is the fallback and plays while a bespoke clip loads.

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
| (fallback only) | `atk_special`<br><sub>fallback synth:teamSpecial</sub> | sfx | 1 | - | 80 | boot | existing | Generic Team Special. Played today for 228 fighters; becomes the fallback of the sfx_special_* families and plays while a bespoke clip loads. |
| `fight.special.assistEnter` | `sfx_assist_enter` | sfx | 1 | - | 60 | boot | new | Team Special partner assist enters (teamSpecial.ts plan). |
| `fight.special.assistExit` | `sfx_assist_exit` | sfx | 1 | - | 50 | boot | new | Partner assist retreats. |
| `fight.special.start` | `sfx_special_fire_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:fire | new | Team Special start for the fire family (special_families.json). |
| `fight.special.contact` | `sfx_special_fire_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:fire | new | Each Team Special contact (specialFrames) for the fire family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_electric_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:electric | new | Team Special start for the electric family (special_families.json). |
| `fight.special.contact` | `sfx_special_electric_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:electric | new | Each Team Special contact (specialFrames) for the electric family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_water_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:water | new | Team Special start for the water family (special_families.json). |
| `fight.special.contact` | `sfx_special_water_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:water | new | Each Team Special contact (specialFrames) for the water family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_ice_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:ice | new | Team Special start for the ice family (special_families.json). |
| `fight.special.contact` | `sfx_special_ice_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:ice | new | Each Team Special contact (specialFrames) for the ice family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_wind_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:wind | new | Team Special start for the wind family (special_families.json). |
| `fight.special.contact` | `sfx_special_wind_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:wind | new | Each Team Special contact (specialFrames) for the wind family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_shadow_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:shadow | new | Team Special start for the shadow family (special_families.json). |
| `fight.special.contact` | `sfx_special_shadow_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:shadow | new | Each Team Special contact (specialFrames) for the shadow family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_holy_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:holy | new | Team Special start for the holy family (special_families.json). |
| `fight.special.contact` | `sfx_special_holy_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:holy | new | Each Team Special contact (specialFrames) for the holy family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_cash_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:cash | new | Team Special start for the cash family (special_families.json). |
| `fight.special.contact` | `sfx_special_cash_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:cash | new | Each Team Special contact (specialFrames) for the cash family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_toxic_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:toxic | new | Team Special start for the toxic family (special_families.json). |
| `fight.special.contact` | `sfx_special_toxic_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:toxic | new | Each Team Special contact (specialFrames) for the toxic family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_cosmic_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:cosmic | new | Team Special start for the cosmic family (special_families.json). |
| `fight.special.contact` | `sfx_special_cosmic_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:cosmic | new | Each Team Special contact (specialFrames) for the cosmic family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_mech_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:mech | new | Team Special start for the mech family (special_families.json). |
| `fight.special.contact` | `sfx_special_mech_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:mech | new | Each Team Special contact (specialFrames) for the mech family; the last contact +2 dB. |
| `fight.special.start` | `sfx_special_martial_activate`<br><sub>fallback atk_special</sub> | sfx | 1 | - | 85 | special:martial | new | Team Special start for the martial family (special_families.json). |
| `fight.special.contact` | `sfx_special_martial_impact`<br><sub>fallback sfx_impact_heavy</sub> | sfx | 1 | - | 80 | special:martial | new | Each Team Special contact (specialFrames) for the martial family; the last contact +2 dB. |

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

Every fighter fires a projectile; today all use `atk_ranged_01`. Six families by `COMBAT_STYLES[id].projectile.shape` (all 40 shapes covered): thrown 82, splat 13, spark 41, coin 16, energy 61, shard 42 fighters. Motion (arc, bounce, return, wave, beam) only changes pan/timing in code; no extra files.

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| (fallback only) | `atk_ranged`<br><sub>fallback synth:shot</sub> | sfx | 1 | - | 60 | boot | existing | Fire + impact in one clip. Fallback of the six sfx_proj_* families. |
| `fight.projectile.fire` | `sfx_proj_energy_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:energy | new | bolt startup for shapes: orb, ring, darkRing, sun, twin, retain, heart, brokenHeart. |
| `fight.projectile.hit` | `sfx_proj_energy_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:energy | new | Projectile hit (hit effect with no melee striker) for the energy family. |
| `fight.projectile.fire` | `sfx_proj_spark_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:spark | new | bolt startup for shapes: spark, pixel, eyeLaser, mindBeam, lowerTorsoBolt. |
| `fight.projectile.hit` | `sfx_proj_spark_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:spark | new | Projectile hit (hit effect with no melee striker) for the spark family. |
| `fight.projectile.fire` | `sfx_proj_shard_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:shard | new | bolt startup for shapes: prism, needle, arrow. |
| `fight.projectile.hit` | `sfx_proj_shard_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:shard | new | Projectile hit (hit effect with no melee striker) for the shard family. |
| `fight.projectile.fire` | `sfx_proj_coin_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:coin | new | bolt startup for shapes: coin, chadCoin, ethereum, referenceB, yellowEight, seven, scrap, chain, gift. |
| `fight.projectile.hit` | `sfx_proj_coin_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:coin | new | Projectile hit (hit effect with no melee striker) for the coin family. |
| `fight.projectile.fire` | `sfx_proj_splat_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:splat | new | bolt startup for shapes: drop, acid, pelvicStream, egg, painting, serpent. |
| `fight.projectile.hit` | `sfx_proj_splat_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:splat | new | Projectile hit (hit effect with no melee striker) for the splat family. |
| `fight.projectile.fire` | `sfx_proj_thrown_fire`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 60 | projectile:thrown | new | bolt startup for shapes: signature:*, boulder, rock, pumpkin, skullBones, catToss, paw, miniSproto, joint. |
| `fight.projectile.hit` | `sfx_proj_thrown_impact`<br><sub>fallback atk_ranged</sub> | sfx | 1 | - | 65 | projectile:thrown | new | Projectile hit (hit effect with no melee striker) for the thrown family. |
| `fight.projectile.clash` | `sfx_projectile_clash` | sfx | 1 | - | 65 | boot | new | Projectile count drops with no hit (geometry.ts clash). |
| `fight.projectile.reflect` | `sfx_projectile_reflect` | sfx | 1 | - | 60 | boot | new | Projectile owner flips (reflect modifier, chapter 5 boss rule). |

## Story bosses

Forms giant, mecha, dragon, juicy, art, vmu (`src/storyBoss.ts`): every form, volley and weapon was silent. Scope `boss` is preloaded when encounter 246–248 launches; `boss:mecha` (Morelight Mecha, Juicy Mecha, VMU servo), `boss:dragon` (Nick & Dragon), `boss:giant` (Giant Morelight, Mega Artchick). Hub bosses Captain Green (83), Sun God (156), Pissing Sproto (192), Golden Sproto (245) are normal fights: they get `mus_stinger_boss_intro` + `sfx_boss_intro_roar` + `vo_boss_warning` at the versus card and the boss layer when below 35% health.

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `boss.intro` | `sfx_boss_intro_roar` | sfx | 1 | - | 95 | boss | new | Form entry reveal (enterBoss) and hub boss intro, with mus_stinger_boss_intro and vo_boss_warning. |
| `boss.telegraph` | `sfx_boss_telegraph` | sfx | 1 | - | 90 | boss | new | 24-frame warning before every volley (storyBoss.ts). |
| `boss.volley.missile` | `sfx_boss_volley_missile` | sfx | 1 | - | 85 | boss | new | Attack art missile. |
| `boss.volley.energy` | `sfx_boss_volley_energy` | sfx | 1 | - | 85 | boss | new | Attack art laser, bolt, diamond, orb, seed. |
| `boss.volley.roller` | `sfx_boss_volley_roller` | sfx | 1 | - | 85 | boss | new | Attack art roller (floor pattern). |
| `boss.projectile.explode` | `sfx_boss_explosion_small` | sfx | 1 | - | 80 | boss | new | Shot with explodes, bomb pattern, hazard blast. |
| `boss.phase.change` | `sfx_boss_phase_riser` | sfx | 1 | - | 95 | boss | new | nextPhase (giant -> mecha, fighter -> form); then sfx_boss_transform_hit and the boss_p2 layer. |
| `boss.transform` | `sfx_boss_transform_hit` | sfx | 1 | - | 95 | boss | new | The cut into the new form (storyAnimation clip end). Ducks music -4 dB. |
| `boss.defeated` | `sfx_boss_defeat_explosion` | sfx | 1 | - | 100 | boss | new | Form HP 0; after 150-300 ms near-silence; then mus_stinger_boss_defeated. |
| `boss.mecha.step` | `sfx_boss_mecha_stomp` | sfx | 1 | - | 80 | boss:mecha | new | Morelight Mecha and Juicy Mecha movement / landing. |
| `boss.mecha.move` | `sfx_boss_mecha_servo` | sfx | 1 | - | 60 | boss:mecha | new | Mecha / juicy / VMU repositioning. |
| `boss.dragon.roar` | `sfx_boss_dragon_roar`<br><sub>fallback sfx_boss_intro_roar</sub> | sfx | 1 | - | 90 | boss:dragon | new | Nick & Dragon entry and Dragonfire volleys. |
| `boss.giant.step` | `sfx_boss_giant_step` | sfx | 1 | - | 80 | boss:giant | new | Giant Morelight / Mega Artchick movement. |
| `boss.hit` | `sfx_boss_hit` | sfx | 1 | - | 70 | boss | new | A player weapon hits the form. |
| `boss.player.shot` | `sfx_boss_player_shot` | sfx | 1 | - | 40 | boss | new | Auto-fire every 12 frames. |
| `boss.player.beam` | `sfx_boss_player_beam` | sfx | 1 | - | 70 | boss | new | Beam weapon (every 90 frames). |
| `boss.player.ball` | `sfx_boss_player_ball` | sfx | 1 | - | 70 | boss | new | Ball weapon (every 120 frames). |
| `boss.player.shield` | `sfx_boss_shield` | sfx | 1 | - | 65 | boss | new | Shield raised / a shot deflected. |
| `boss.vmu.blackout` | `sfx_boss_blackout` | sfx | 1 | - | 95 | boss | new | VMU blackout entry (main.ts). |

## Crowd and warnings

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `crowd.cheer` | `sfx_crowd_cheer` | sfx | 2 | - | 30 | boot | new | Combo of 5+, Team Special finish, round win. 4 s cooldown. |
| `crowd.gasp` | `sfx_crowd_gasp` | sfx | 1 | - | 30 | boot | new | Counter-hit, just-defend, a fighter dropping below 10%. |
| `crowd.roar.ko` | `sfx_crowd_roar_ko` | sfx | 1 | - | 35 | boot | new | After vo_ko. |
| `hud.timer.low` | `sfx_low_timer_tick` | sfx | 1 | - | 60 | boot | new | Once per second for the last 10 s of matchDepth.remaining. |
| `hud.health.low` | `sfx_heartbeat_loop` | sfx | 1 | yes | 60 | boot | new | Loop while the local player is below 25% health (low_health modifier, with the music low-pass). |
| `fight.time.up` | `sfx_time_buzzer` | sfx | 1 | - | 85 | boot | new | Notice TIME; then vo_time (and vo_draw on equal health). |

## Ambience

Each zone bed starts with the fight bed (1.5 s fade) and loops; a weather overlay is added when the **active story location title** (story fights; `currentStage` is always the chapter's base stage there) or else the stage name matches. Ambience dips −10 dB while paused and cuts out during the VMU blackout.

| Trigger | Sound id | Bus | Var | Loop | Pri | Scope | Status | When / notes |
|---|---|---|---|---|---|---|---|---|
| `ambience.zone.trenches` | `amb_trenches` | ambience | 1 | yes | 10 | zone:trenches | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.city` | `amb_city` | ambience | 1 | yes | 10 | zone:circuit | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.yacht` | `amb_yacht` | ambience | 1 | yes | 10 | zone:yacht | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.castle` | `amb_castle` | ambience | 1 | yes | 10 | zone:throne | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.bar` | `amb_bar` | ambience | 1 | yes | 10 | zone:bar | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.verse` | `amb_verse` | ambience | 1 | yes | 10 | zone:verse | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.hatchery` | `amb_hatchery` | ambience | 1 | yes | 10 | zone:hatchery | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.zone.ranch` | `amb_ranch` | ambience | 1 | yes | 10 | zone:ranch | new | 28.5 s seamless loop, stereo 80 kbps, -24 LUFS. Starts with the fight bed, 1.5 s fade; follows the sfx slider. |
| `ambience.weather.rain` | `amb_weather_rain` | ambience | 1 | yes | 10 | weather | new | Overlay on the zone bed. /\brain\b\|monsoon\|spillway/. Keyed on the active story location when present, else the stage name. |
| `ambience.weather.storm` | `amb_weather_storm` | ambience | 1 | yes | 10 | weather | new | Overlay on the zone bed. /storm\|squall/. Keyed on the active story location when present, else the stage name. |
| `ambience.weather.snow_wind` | `amb_weather_snow_wind` | ambience | 1 | yes | 10 | weather | new | Overlay on the zone bed. /snow\|frost\|winter/ outside the Hatchery and Verse. Keyed on the active story location when present, else the stage name. |
| `ambience.weather.night_insects` | `amb_weather_night_insects` | ambience | 1 | yes | 10 | weather | new | Overlay on the zone bed. /moonlit\|moon\|lantern\|starlit\|moonflower/ in Ranch, Yacht, Bar. Keyed on the active story location when present, else the stage name. |

### Weather keyword matches (story locations and stages, deduplicated)

| Overlay | Rule | Matches |
|---|---|---|
| `amb_weather_storm` | /storm\|squall/ | Upper deck in a storm; Stormlit Arcade; Stormwind Mill; Sapphire Squall |
| `amb_weather_snow_wind` | /snow\|frost\|winter/ outside the Hatchery and Verse | Snow-swept battlements; Frostglass Bastion; Winter Floodwall; Frostblue Homestead; Azure Snow Court |
| `amb_weather_night_insects` | /moonlit\|moon\|lantern\|starlit\|moonflower/ in Ranch, Yacht, Bar | Lantern-lit barn; Moonlit Dry Dock; Moonlit Creek Crossing; Silver Moon Berth; Moonflower Stable; Indigo Lantern Balcony |
| `amb_weather_rain` | /\brain\b\|monsoon\|spillway/ | Rainworks Spillway; Violet Monsoon; Jade Rain District; Emerald Rain Paddock |

## Music director and stingers

Existing beds and the menu theme are never replaced or re-encoded; the story music carry between fights is unchanged.

| State | Music | Entered when |
|---|---|---|
| menu | `mus_menu` | selection / partner picker open |
| versus | `mus_stinger_versus` over a dip, then the zone bed starts | versus card |
| fight | `mus_zone_<bed>` (+ `amb_<bed>` + weather) | countdown starts |
| final_round | zone bed + `mus_layer_<bed>`, bar-synced | Best-of-3 at 1–1 or match point (MatchDepth); story / online single round: either fighter < 35% health or timer < 15 s |
| low_health (modifier) | music low-pass ~1.2 kHz + `sfx_heartbeat_loop` | local player < 25% health |
| ko | near-silence 150–300 ms, then KO boom + announcer | winner set |
| round_win / victory / defeat | `mus_stinger_round_win` / `mus_stinger_victory` / `mus_stinger_defeat` | round recorded / match over |
| story_map | `mus_story_map` (replaces synth SONGS.story) | story route, slates, cutscenes, results when no fight is carried |
| chapter_clear | `mus_stinger_chapter_clear`, then `ui_chapter_unlock` | chapter's last encounter won |
| boss_intro | bed −18 dB, `mus_stinger_boss_intro` + `sfx_boss_intro_roar`, bed resumes on the downbeat | boss form entry / hub boss versus |
| boss_p1 | zone bed + zone layer | first form |
| boss_p2 | zone bed + `mus_layer_boss` after `sfx_boss_phase_riser` → `sfx_boss_transform_hit` | phase change (giant→mecha, fighter→form) and the VMU final boss |
| boss_defeated | `sfx_boss_defeat_explosion` → `mus_stinger_boss_defeated` | form HP 0 |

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
| `music.layer.trenches` | `mus_layer_trenches` | music | 1 | yes | 100 | zone:trenches | new | Percussion-only intensity layer, 8 bars at 128 BPM, bar-synced over mus_zone_trenches. Director states final_round and boss_p1. |
| `music.layer.city` | `mus_layer_city` | music | 1 | yes | 100 | zone:circuit | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_city. Director states final_round and boss_p1. |
| `music.layer.yacht` | `mus_layer_yacht` | music | 1 | yes | 100 | zone:yacht | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_yacht. Director states final_round and boss_p1. |
| `music.layer.castle` | `mus_layer_castle` | music | 1 | yes | 100 | zone:throne | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_castle. Director states final_round and boss_p1. |
| `music.layer.bar` | `mus_layer_bar` | music | 1 | yes | 100 | zone:bar | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_bar. Director states final_round and boss_p1. |
| `music.layer.verse` | `mus_layer_verse` | music | 1 | yes | 100 | zone:verse | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_verse. Director states final_round and boss_p1. |
| `music.layer.hatchery` | `mus_layer_hatchery` | music | 1 | yes | 100 | zone:hatchery | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_hatchery. Director states final_round and boss_p1. |
| `music.layer.ranch` | `mus_layer_ranch` | music | 1 | yes | 100 | zone:ranch | new | Percussion-only intensity layer, 8 bars at 125 BPM, bar-synced over mus_zone_ranch. Director states final_round and boss_p1. |
| `music.stinger.victory` | `mus_stinger_victory`<br><sub>fallback synth_win</sub> | music | 1 | - | 100 | boot | new | Match won (local player / P1 vs CPU, story win). Ducks the current track. |
| `music.stinger.defeat` | `mus_stinger_defeat`<br><sub>fallback synth_lose</sub> | music | 1 | - | 100 | boot | new | Match lost. Ducks the current track. |
| `music.stinger.roundWin` | `mus_stinger_round_win`<br><sub>fallback synth_win</sub> | music | 1 | - | 100 | boot | new | Round won in a best-of-3 that continues. Ducks the current track. |
| `music.stinger.versus` | `mus_stinger_versus` | music | 1 | - | 100 | boot | new | Versus card; ui_versus_slam layers under it. Ducks the current track. |
| `music.stinger.chapterClear` | `mus_stinger_chapter_clear` | music | 1 | - | 100 | boot | new | Story chapter cleared (arrival scene of the next chapter / finale). Ducks the current track. |
| `music.story` | `mus_story_map`<br><sub>fallback synth_song_story</sub> | music | 1 | yes | 100 | story | new | Story route / map / slate / cutscene / result screens when no fight is carried. 125 BPM, D major, 32 bars. |
| `music.layer.boss` | `mus_layer_boss` | music | 1 | yes | 100 | boss | new | boss_p2 (after the phase riser) and the final boss, bar-synced over the zone bed (125 BPM; on Trenches it is not used: no bosses there). |
| `music.stinger.bossIntro` | `mus_stinger_boss_intro` | music | 1 | - | 100 | boss | new | boss_intro: bed dips -18 dB, sting + sfx_boss_intro_roar, bed resumes on the downbeat. |
| `music.stinger.bossDefeated` | `mus_stinger_boss_defeated`<br><sub>fallback mus_stinger_victory</sub> | music | 1 | - | 100 | boss | new | After sfx_boss_defeat_explosion. |

## Generation budget and size

- SFX/UI to generate: 124 files, 265 credits at max(1, ceil(1.7 × s)) — ui 36, movement 38, combat 31, specials 60, projectiles 22, boss 50, crowd_warnings 28.
- Lead-owned: about 1504 credits (music at ~7.5 credits/s, 2 takes of the story loop; weather 50 each; TTS ~1 credit/character).
- Size (estimate): new SFX/UI ~1.3 MB (mono 96 kbps, avg ~0.8 s), ambience beds 2.3 MB (done), weather 1.1 MB, layers 2.0 MB (done) + boss layer 0.3 MB, stingers 0.4 MB (done) + 0.2 MB, story loop ~1.0 MB, announcer ~0.3 MB: about 8.6 MB, inside the 9 MB target.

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
