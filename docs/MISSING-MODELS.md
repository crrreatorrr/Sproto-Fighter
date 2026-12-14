# Missing models: fighter and stage art audit

- **Date:** 2026-12-10
- **Checked:** `main` at `3ec67bce3afc54ea57664882d5492e0871b7f381` ("Re-vendor hub-sdk 0.13.0 from metaverse-hub main acb0ffb (#97)")
- **Scope:** Sproto Arena (this repo, Sproto-Fighter). In this 2D game a "model" means sprite art: a fighter's frames and each of its move or animation states, a boss, a stage background or prop, a projectile or effect sprite meant to be art, or a cutscene character.
- **Prompts:** ChatGPT image prompts for every item below are in [2D-ART-PROMPTS.md](2D-ART-PROMPTS.md).

## How I searched

I read the art loaders (`src/poseAtlas.ts`, `src/spriteRoster.ts`, `src/stage.ts`, `src/stageVariants.ts`, `src/storyBoss.ts`, `src/storyAnimation.ts`, `src/storyCutscene.ts`, `src/storyCutsceneCatalog.ts`, `src/powerArt.ts`, `src/render.ts`, `src/portraits.ts`) and followed each fallback path to see what is drawn when art is absent. I scanned `src/` and `index.html` for every literal image or manifest path and checked it exists. I bundled the real modules with esbuild and enumerated the 255 entries of `PLAYABLE_FIGHTERS`, their 275 bodies (`bodyAtlasIds`), the 121 stages, 112 story locations and 28 cutscenes, and checked that every referenced file exists. For fighters I resolved every one of the 29,304 frame references in `public/fighters/pose-atlas.json`, hashed each image, and recorded which optional clips each body has and which pose slots or clips are byte-identical copies of another state's drawing. I then traced, for each state the game plays, which drawing `selectSlot` / `eventSelection` in `src/poseAtlas.ts` picks when a clip is missing. Last, I grepped `README.md`, the three `CLAUDE_*` handoff files and `docs/` for placeholder, stand-in, reuse and "still needs" claims, and checked each against the code and files. I did not open the game in a browser; every finding below comes from code and files.

## Summary

No referenced image is missing, and nothing ships as a placeholder: no fighter, boss, stage, prop, projectile or cutscene falls back to canvas shapes, a silhouette or another fighter's sheet. Everything open is **partial**: a state the game plays that has no frames of its own and borrows another state's drawing.

| Status | Items |
| --- | ---: |
| File missing | 0 |
| Placeholder | 0 |
| Partial | 16 |

| # | Item | Kind | Status | Where it appears in the game |
| --- | --- | --- | --- | --- |
| [M1](#m1-heavy-finisher-has-no-frames-on-118-fighters) | Heavy finisher frames, 118 fighters (119 bodies) | fighter | partial | Grounded Finisher (L / B) in every mode |
| [M2](#m2-win-pose-has-no-frames-on-117-fighters) | Win (victory) frames, 117 fighters (118 bodies) | fighter | partial | Winner during the round-end outro and result |
| [M3](#m3-crouching-light-attack-low) | Crouching light attack (`low`), all fighters | fighter | partial | Down + Light (S+J) |
| [M4](#m4-air-light-attack) | Air light attack (`airLight`), all fighters | fighter | partial | Light (J) while airborne |
| [M5](#m5-air-heavy-shares-the-air-medium-drawings) | Air heavy shares air medium drawings, all fighters | fighter | partial | Finisher (L) while airborne |
| [M6](#m6-crouching-block) | Crouching block, all fighters | fighter | partial | Blocking low while holding down |
| [M7](#m7-knockdown-lying-down-and-get-up) | Knockdown, lying down and get-up, all fighters | fighter | partial | After a sweep, throw or other knockdown |
| [M8](#m8-throws-by-direction-and-the-held-victim) | Throw release by direction, and the held victim, all fighters | fighter | partial | Grab (O / LB) with a direction |
| [M9](#m9-crouching-spit-27-fighters) | Crouching spit, 27 fighters | fighter | partial | Down + Ranged power (S+I) |
| [M10](#m10-team-special-assist-252-fighters) | Team Special assist clips, 252 fighters | fighter | partial | Partner cameo during Team Special (P / RT) |
| [M11](#m11-candles-blue-body-kick-recovery) | candles, blue body: kick recovery | fighter | partial | Medium (K) |
| [M12](#m12-candles-ko-sequence) | candles, both bodies: KO sequence has 6 drawings over 16 cells | fighter | partial | Losing a round as or against candles |
| [M13](#m13-virtuagram-air-kick) | Virtuagram: air kick extension | fighter | partial | Air Medium / Air Finisher |
| [M14](#m14-big-swole-special-pose) | Big Swole: special pose | fighter | partial | Team Special (P / RT) |
| [M15](#m15-error-333-kick-extension) | Error 333: kick extension | fighter | partial | Medium (K) |
| [M16](#m16-10-inu-idle-breathe) | 10 Inu, lead body: idle breathe | fighter | partial | Standing still for more than 36 frames |

The full fighter-by-state table is in the [appendix](#appendix-fighter-by-state-table).

## How fighter art is built

Every body has 32 required whole-body poses (`POSE_SLOTS`, `src/poseAtlas.ts:11-18`; exactly 32 enforced at `src/poseAtlas.ts:148`), a walk cycle (`walkFrames`, 2–64), and optional clips with fixed lengths (`src/animationEvents.ts:2-7`): `intro` 4, `special` 8, `cast` 4, `recoil` 4, `defeat` 12, `dash` 6, `jump` 6, `heavy` 8, `airKick` 6, `victory` 6, `signatureCast` 8, `assistEnter` 6, `assistAttack` 16, `assistExit` 6, `assistVictory` 4, `entrance` 8, `death` 16, `ranged` 8. A clip's length is validated at `src/poseAtlas.ts:158`; each frame must match the body's `width` and `height` unless the frame overrides them (`src/poseAtlas.ts:181`, `:198`). All 275 bodies declare a 256 × 256 frame. 407 of the 29,304 frame entries declare their own size instead. `docs/pose-atlas-sequences.md:42-53` documents the clip keys and counts. The file says the shared 32 poses "cover shared actions only; this does not invent missing per-character animation" (`src/poseAtlas.ts:9-10`).

When a clip is absent, `eventSelection` returns `null` and `selectSlot` picks one of the 32 poses (`src/poseAtlas.ts:577-579`, `:490-553`). That fallback is where the partial items below come from.

States that every body has its own drawing for, with no exceptions other than M11–M16: idle (guard, breathe), walk, dash, jump (anticipation, rise, fall), crouch (the crouch/landing pose), light punch, medium kick, launcher, sweep, grab reach and hold, ranged cast (`ranged`, `cast` or the two power poses), special (clip or the three power poses), hit, block, intro (`entrance` or `intro`) and KO (`death` or `defeat`).

## Items

### M1. Heavy finisher has no frames on 118 fighters

- **Expected key and spec:** `fighters.<body>.clips.heavy` in `public/fighters/pose-atlas.json`, absent on 119 bodies. A `heavy` clip is 8 frames (`src/animationEvents.ts:5`), 256 × 256 with the body's anchor `[112, 210]` (the manifest defaults for all 119 bodies). Cels 0–2 cover startup, 3–4 the active frames and 5–7 recovery, timed from the move's real frame data (`src/poseAtlas.ts:473-480`; `heavy` is 11 startup, 6 active, 23 recovery, `src/sim/roster.ts:42`). Bodies that have one keep it under `/fighters/motion/<id>/`, for example Yannix: `/fighters/motion/mox/12.png` to `19.png`.
- **Drawn today:** the grounded Finisher (`src/sim/combat.ts:229`) has no branch in `selectSlot`, so it falls to the light punch's three poses, wind-up, extended and recover (`src/poseAtlas.ts:541`). The finisher looks like the jab, held longer.
- **How to see it:** free play, pick Golden Sproto against a standing dummy, press J (light) then L (finisher): the same drawings play. Yannix shows what a fighter with the clip looks like.
- **Evidence:** `src/poseAtlas.ts:473-480`, `src/poseAtlas.ts:541`, `src/sim/combat.ts:229`, and the command under [Reproduce](#reproduce) (prints 119).
- **Fighters:** Golden Sproto (`rivet`), Morelight (`vela`), Fat Head Dave (`bront`), Halloween 2008 (`zephyr`), Bongraker (`rune`), Juicy (`guest07`), Yoyo (`guest08`), Red Kev (`guest09`), Sprotel Bitcoin (`guest10`), Chode Adoration (`guest11`), $Bitcoin Obama (`guest12`), Jahon (`guest13`), Virtuagram (`guest14`), Dumpstar (`dumpstar`), Crapto (`crapto`), VAMP (`vamp`), Alpha 777 (`alpha777`), Bitcoin Mandela (`mandela`), Big Swole (`bigswole`), Little Foot Nate (`nate`), candles (`duo`, both bodies), Nick (`nick`), Yelnacio Globulous (`captain`), High Sproto (`highsproto`), Erik Stevens (`erik`), BIMBA (`bimba`), GPM (`gpm`), Bitcoinium Leviosa (`leviosa`), Lifeisameme (`lifeisameme`), thxObama (`thxobama`), rlarsson.eth (`rlarsson`), Blorfo (`blorfo`), Michael D. Sproto - Chad Dev (`michael`), FreshPrinceOfBellend (`freshprince`), Bitcoin MLK (`mlk`), Collector (`sproto102`), Muzzle (`sproto215`), duality (`sproto313`), Sproto Picasso (`sproto651`), Snarf (`sproto763`), lab experiment (`sproto818`), The Villain (`sproto831`), Sproto #834 (`sproto834`), Bitcoin Robin Williams (`sproto837`), Artdude (`sproto865`), Artchick (`sproto943`), 999 (`sproto999`), Sir Sproto (`sproto1011`), GodsSon (`sproto1093`), Dad (`sproto1187`), Crackhead (`sproto1335`), whale head (`sproto1345`), Chiller (`sproto1414`), Stalker (`sproto1477`), 888 (`sproto1601`), Goldie (`sproto1668`), Jessica (`sproto1815`), The Jay (`sproto2101`), Spronic (`sproto2177`), Whitey (`sproto2322`), 𝒮𝗉𝗋𝗈𝗋𝖺𝖾𝗆𝗈𝗇 (`sproto2381`), Sproto Gremlin (`sproto2531`), Clownie (`sproto2569`), sun god (`sproto2616`), retainer (`sproto2789`), Sprite (`sproto2884`), Bitcoin Sheriff (`sproto3106`), Pissing Sproto (`sproto3152`), Captain Green (`sproto3215`), UNC Master Flex (`uncmasterflex`), vitalik.eth (`vitaliketh`), urmom.eth (`urmometh`), Chaton von Sproto (`chaton`), LoadTheBags (`loadthebags`), SISMA (`sisma`), Captain Howdy (`captainhowdy`), Sproto Sales (`sprotosales`), Sprog (`sprog`), Jasper (`jasper`), Aaron (`aaron`), Brain Sprot (`brainsprot`), Sober (`sober`), ol’ no name (`olnoname`), Great Charly.eth (`greatcharly`), Satoshi Sprototo (`satoshi`), Xalt (`xalt`), Poto Cai Cai (`potocaicai`), Reverend Cloud (`reverend`), Sprotopotamus (`sprotopotamus`), WILLUMINATI (`willuminati`), P| RATΞ (`pirate`), prim (`prim`), Benjamin Button (`benjamin`), Max Biggums (`maxbiggums`), Xav (`xav`), 0xEmix0 (`emix`), ANNI niM.A.T. (`anni`), pinewaffle (`pinewaffle`), Rainman_four20 (`rainman`), wifebeater.eth (`wifebeater`), FIAT FUDDER (`fiatfudder`), MoonShiller (`moonshiller`), GodEther.eth (`godether`), Aleksander (`aleksander`), cyberviber (`cyberviber`), RealityArchitect.eth (`realityarchitect`), MrGoldRobe.eth (`mrgoldrobe`), sprot.eth (`sproteth`), Dano Crypto (`danocrypto`), SPROTO BUDDHA (Shadow Mode) (`buddhashadow`), nomis (`nomis`), CloBrwn (`clobrwn`), thesprotowholived.eth (`thesprotowholivedeth`), sir bitcoin (`sirbitcoin`), saburdo (`saburdo`), HermioneMichelleAmyRose (`hermionemichelleamyrose`), Pongo HPOS10I (`pongohpos10i`), JULIAN (`julian`).

### M2. Win pose has no frames on 117 fighters

- **Expected key and spec:** `fighters.<body>.clips.victory`, 6 frames (`src/animationEvents.ts:5`), or `assistVictory`, 4 frames (`src/animationEvents.ts:6`), 256 × 256. One victory cel plays per 12 outro frames (`src/poseAtlas.ts:435`) over the 96-frame outro (`src/animationEvents.ts:9`). Existing example: `/fighters/motion/mox/26.png` to `31.png`.
- **Drawn today:** with neither clip, the winner stays in the idle guard pose, then alternates guard and breathe every 36 frames (`src/poseAtlas.ts:551-552`).
- **How to see it:** win a round with Golden Sproto. The winner just stands in guard. Win with Yannix to compare.
- **Evidence:** `src/poseAtlas.ts:435`, `src/poseAtlas.ts:551-552`; command under [Reproduce](#reproduce) (prints 118).
- **Fighters:** the M1 list except Pissing Sproto (`sproto3152`), which has a 4-frame `assistVictory` clip: Golden Sproto (`rivet`), Morelight (`vela`), Fat Head Dave (`bront`), Halloween 2008 (`zephyr`), Bongraker (`rune`), Juicy (`guest07`), Yoyo (`guest08`), Red Kev (`guest09`), Sprotel Bitcoin (`guest10`), Chode Adoration (`guest11`), $Bitcoin Obama (`guest12`), Jahon (`guest13`), Virtuagram (`guest14`), Dumpstar (`dumpstar`), Crapto (`crapto`), VAMP (`vamp`), Alpha 777 (`alpha777`), Bitcoin Mandela (`mandela`), Big Swole (`bigswole`), Little Foot Nate (`nate`), candles (`duo`, both bodies), Nick (`nick`), Yelnacio Globulous (`captain`), High Sproto (`highsproto`), Erik Stevens (`erik`), BIMBA (`bimba`), GPM (`gpm`), Bitcoinium Leviosa (`leviosa`), Lifeisameme (`lifeisameme`), thxObama (`thxobama`), rlarsson.eth (`rlarsson`), Blorfo (`blorfo`), Michael D. Sproto - Chad Dev (`michael`), FreshPrinceOfBellend (`freshprince`), Bitcoin MLK (`mlk`), Collector (`sproto102`), Muzzle (`sproto215`), duality (`sproto313`), Sproto Picasso (`sproto651`), Snarf (`sproto763`), lab experiment (`sproto818`), The Villain (`sproto831`), Sproto #834 (`sproto834`), Bitcoin Robin Williams (`sproto837`), Artdude (`sproto865`), Artchick (`sproto943`), 999 (`sproto999`), Sir Sproto (`sproto1011`), GodsSon (`sproto1093`), Dad (`sproto1187`), Crackhead (`sproto1335`), whale head (`sproto1345`), Chiller (`sproto1414`), Stalker (`sproto1477`), 888 (`sproto1601`), Goldie (`sproto1668`), Jessica (`sproto1815`), The Jay (`sproto2101`), Spronic (`sproto2177`), Whitey (`sproto2322`), 𝒮𝗉𝗋𝗈𝗋𝖺𝖾𝗆𝗈𝗇 (`sproto2381`), Sproto Gremlin (`sproto2531`), Clownie (`sproto2569`), sun god (`sproto2616`), retainer (`sproto2789`), Sprite (`sproto2884`), Bitcoin Sheriff (`sproto3106`), Captain Green (`sproto3215`), UNC Master Flex (`uncmasterflex`), vitalik.eth (`vitaliketh`), urmom.eth (`urmometh`), Chaton von Sproto (`chaton`), LoadTheBags (`loadthebags`), SISMA (`sisma`), Captain Howdy (`captainhowdy`), Sproto Sales (`sprotosales`), Sprog (`sprog`), Jasper (`jasper`), Aaron (`aaron`), Brain Sprot (`brainsprot`), Sober (`sober`), ol’ no name (`olnoname`), Great Charly.eth (`greatcharly`), Satoshi Sprototo (`satoshi`), Xalt (`xalt`), Poto Cai Cai (`potocaicai`), Reverend Cloud (`reverend`), Sprotopotamus (`sprotopotamus`), WILLUMINATI (`willuminati`), P| RATΞ (`pirate`), prim (`prim`), Benjamin Button (`benjamin`), Max Biggums (`maxbiggums`), Xav (`xav`), 0xEmix0 (`emix`), ANNI niM.A.T. (`anni`), pinewaffle (`pinewaffle`), Rainman_four20 (`rainman`), wifebeater.eth (`wifebeater`), FIAT FUDDER (`fiatfudder`), MoonShiller (`moonshiller`), GodEther.eth (`godether`), Aleksander (`aleksander`), cyberviber (`cyberviber`), RealityArchitect.eth (`realityarchitect`), MrGoldRobe.eth (`mrgoldrobe`), sprot.eth (`sproteth`), Dano Crypto (`danocrypto`), SPROTO BUDDHA (Shadow Mode) (`buddhashadow`), nomis (`nomis`), CloBrwn (`clobrwn`), thesprotowholived.eth (`thesprotowholivedeth`), sir bitcoin (`sirbitcoin`), saburdo (`saburdo`), HermioneMichelleAmyRose (`hermionemichelleamyrose`), Pongo HPOS10I (`pongohpos10i`), JULIAN (`julian`).

### M3. Crouching light attack (`low`)

- **Expected key and spec:** none. The 32-slot contract and the clip keys (`src/poseAtlas.ts:11-18`, `src/animationEvents.ts:2-7`) have no slot or clip for a crouching attack, so new art also needs a new slot or clip key in code. The move is `low`, 5 startup, 5 active, 14 recovery (`src/sim/roster.ts:43`).
- **Drawn today:** Down + Light selects `low` (`src/sim/combat.ts:234`). `selectSlot` has no `low` branch, so the fighter stands up and plays the standing punch (`src/poseAtlas.ts:541`).
- **How to see it:** hold S and press J with any fighter.
- **Evidence:** `src/sim/combat.ts:234`, `src/poseAtlas.ts:517-541`. `docs/SPRITE-REWORK-QA.md:98`: "Directional attacks reuse the common pose vocabulary".
- **Fighters:** all 255 (275 bodies).

### M4. Air light attack

- **Expected key and spec:** none (same as M3). The move is `airLight` (`src/sim/roster.ts:45`).
- **Drawn today:** Light in the air selects `airLight` (`src/sim/combat.ts:234`), which also falls to the standing punch poses (`src/poseAtlas.ts:541`). The fighter punches mid-air in its grounded punch drawing.
- **How to see it:** press W, then J at the top of the jump.
- **Evidence:** `src/sim/combat.ts:234`, `src/poseAtlas.ts:530` (only `airMedium` and `airHeavy` get air poses), `src/poseAtlas.ts:541`.
- **Fighters:** all 255.

### M5. Air heavy shares the air medium drawings

- **Expected key and spec:** none of its own. Both air moves use `clips.airKick` (6 frames, `src/animationEvents.ts:5`) or pose slots 22–23 (`airKickChamber`, `airKickFull`).
- **Drawn today:** `airMedium` and `airHeavy` take the same clip (`src/poseAtlas.ts:473-480`) or the same two poses (`src/poseAtlas.ts:530`). Only the timing differs.
- **How to see it:** jump and press K, then jump and press L.
- **Evidence:** `src/sim/combat.ts:229-231`, `src/poseAtlas.ts:480`, `src/poseAtlas.ts:530`.
- **Fighters:** all 255.

### M6. Crouching block

- **Expected key and spec:** none. There is one `block` slot (25) and no crouching variant.
- **Drawn today:** lows can only be blocked while holding down (`src/sim/combat.ts:132`), but any blockstun draws the standing `block` pose (`src/poseAtlas.ts:440`, `src/poseAtlas.ts:512`). The fighter pops up from the crouch to block.
- **How to see it:** against the CPU, hold S and away and block a sweep or a Down + Light. The standing block pose shows.
- **Evidence:** `src/sim/combat.ts:132`, `src/poseAtlas.ts:440`, `src/poseAtlas.ts:512`.
- **Fighters:** all 255.

### M7. Knockdown, lying down and get-up

- **Expected key and spec:** none. No slot or clip exists for a fall, a body on the floor, or rising.
- **Drawn today:** a knockdown shows the air-fall pose (slot 9), rotated toward horizontal and pinned to the floor (`src/poseAtlas.ts:495`, rotation at `src/poseAtlas.ts:592-619`). Getting up shows the crouch/landing pose for 4 frames, then guard (`src/poseAtlas.ts:492`). The round-end KO has its own clips (`death` or `defeat`); this is the in-round knockdown.
- **How to see it:** get swept (S+L) or thrown by the CPU.
- **Evidence:** `src/poseAtlas.ts:492`, `src/poseAtlas.ts:495`, `src/poseAtlas.ts:596`. Still true: `docs/SPRITE-REWORK-QA.md:99` ("reuse a rotated fall pose; there is no fully authored paired throw/fall/get-up atlas").
- **Fighters:** all 255.

### M8. Throws by direction, and the held victim

- **Expected key and spec:** none. Slots 26–28 (`grabReach`, `grabHold`, `throwRelease`) are the whole throw vocabulary.
- **Drawn today:** the thrower holds in `grabReach`. On release, up-throws use the `uppercut` pose and forward, back and down throws all use the same `throwRelease` pose (`src/poseAtlas.ts:503-505`). The held victim shows its ordinary `hit` pose (`src/poseAtlas.ts:509`). After release the victim follows M7.
- **How to see it:** press O near the dummy with each direction held.
- **Evidence:** `src/poseAtlas.ts:503-509`. Still true: `docs/SPROTOS-EXPANSION-QA.md:39` ("direction-specific paired throw art remain prototype limitations") and `docs/SPRITE-REWORK-QA.md:99` ("They still share release drawings").
- **Fighters:** all 255.

### M9. Crouching spit (27 fighters)

- **Expected key and spec:** none. No crouched-cast slot or clip exists.
- **Drawn today:** for horizontal-spit fighters, Down + Ranged fires a low spit (`src/sim/roster.ts:1177`) while the body shows the crouch/landing pose for the whole move (`src/poseAtlas.ts:459`, `src/poseAtlas.ts:525`).
- **How to see it:** pick Golden Sproto, hold S and press I.
- **Evidence:** `src/sim/roster.ts:1091` (the list), `src/sim/roster.ts:1177`, `src/poseAtlas.ts:459`, `src/poseAtlas.ts:525`. Still true: `docs/DIRECTIONAL-SPIT-QA.md:49` ("no new dedicated crouched spit animation frames were generated").
- **Fighters:** Golden Sproto (`rivet`), Morelight (`vela`), Juicy (`guest07`), Jahon (`guest13`), Crapto (`crapto`), Reverend Cloud (`reverend`), H.E. ZEPUMP (`zepump`), Sprotopotamus (`sprotopotamus`), WILLUMINATI (`willuminati`), prim (`prim`), Benjamin Button (`benjamin`), Max Biggums (`maxbiggums`), Xav (`xav`), 0xEmix0 (`emix`), 0xPeterPan (`peterpan`), ANNI niM.A.T. (`anni`), pinewaffle (`pinewaffle`), Rainman_four20 (`rainman`), wifebeater.eth (`wifebeater`), FIAT FUDDER (`fiatfudder`), MoonShiller (`moonshiller`), GodEther.eth (`godether`), Aleksander (`aleksander`), cyberviber (`cyberviber`), RealityArchitect.eth (`realityarchitect`), MrGoldRobe.eth (`mrgoldrobe`), Solana Del Ray (`solanadelray`).

### M10. Team Special assist (252 fighters)

- **Expected key and spec:** `clips.assistEnter` 6, `clips.assistAttack` 16, `clips.assistExit` 6 and optionally `clips.assistVictory` 4 (`src/animationEvents.ts:6`), played when the fighter is the partner in a Team Special (`src/poseAtlas.ts:406-418`). Existing example: `/fighters/assist/vaudream/00.png` onward.
- **Drawn today:** only four bodies have assist clips: Pissing Sproto, both 10 Inu bodies and ᐯᕬᑌᗞᖇᕮᗋᕬ (`vaudream`). The 13 fighters in `PARTNER_ATTACKS` (`src/sim/roster.ts:395`) reuse their `intro`, `special`, `airKick`, `heavy` or `signatureCast` drawings (`src/poseAtlas.ts:420-430`). Every other partner plays its own special clip or power poses (`src/poseAtlas.ts:444-457`). `docs/PARTNER-EXPANSION-QA.md:31` describes this reuse as the intended fallback. Any fighter can be picked as a partner (`src/partnerPicker.ts`).
- **How to see it:** charge Team Special (God Mode under Settings → Testing fills it) and press P with Golden Sproto as partner, then with Pissing Sproto.
- **Evidence:** `src/poseAtlas.ts:406-457`; command under [Reproduce](#reproduce) (lists the four bodies).
- **Fighters:** every fighter except Pissing Sproto, 10 Inu and `vaudream`.

### M11. candles, blue body: kick recovery

- **Expected key and spec:** pose slot 19, `kickRecover`, of body `duo-blue` (`src/poseAtlas.ts:11-18`), 256 × 256. It plays 2–4 frames into the medium kick's recovery (`src/poseAtlas.ts:538`).
- **Drawn today:** `fighters["duo-blue"].frames[19]` points at `/fighters/poses/duo-blue/16-kickChamber.png`, the same file as slot 16. No slot 19 file exists in `public/fighters/poses/duo-blue/`.
- **How to see it:** pick candles and press K. The blue body re-chambers in its chamber drawing.
- **Evidence:** manifest entry above; still true: `docs/DUO-QA.md:8` ("Blue core19 recovery still needs correction") and `docs/DUO-QA.md:10` ("Blue19 fails the intended rechamber").

### M12. candles KO sequence

- **Expected key and spec:** `clips.death`, 16 frames (`src/animationEvents.ts:7`), on bodies `duo` and `duo-blue`. It takes priority over `defeat` (`src/poseAtlas.ts:434`).
- **Drawn today:** both bodies' 16 cells use 6 drawings, `/fighters/events/<body>/20, 20, 21, 21, 23, 23, 25, 26, 27, 27, 27, 27, 27, 27, 27, 27.png`. Their 12-cell `defeat` clips likewise have 6 drawings, but they never play while `death` exists.
- **How to see it:** lose a round as candles or beat candles. The collapse steps in pairs and the last drawing holds for half the sequence.
- **Evidence:** the manifest entries; still true: `docs/DUO-QA.md:18` ("Some terminal cells repeat; not12 unique defeat drawings"). `docs/pose-atlas-sequences.md:52` allows repeats as deliberate holds, so whether this needs new art is the owner's call.

### M13. Virtuagram air kick

- **Expected key and spec:** pose slot 23, `airKickFull`, of `guest14`, 256 × 256. It is the active pose of Air Medium and Air Finisher, because Virtuagram has no `airKick` clip (`src/poseAtlas.ts:530`).
- **Drawn today:** `fighters.guest14.frames[23]` points at `/fighters/poses/guest14/18-kickFull.png`, the grounded kick. A separate `public/fighters/poses/guest14/23-airKickFull.png` exists but nothing references it. `docs/MOVEMENT-LIVE-REVIEW-20261102.md:21` records why: that drawing looked like walking or guarding, so the slot was pointed at the ground kick.
- **How to see it:** pick Virtuagram, jump and press K.
- **Evidence:** the manifest entry, the unreferenced file, `docs/MOVEMENT-LIVE-REVIEW-20261102.md:21`, `docs/SPRITE-REWORK-QA.md:52` ("Air leg extension remains less emphatic").

### M14. Big Swole special pose

- **Expected key and spec:** pose slot 31, `special`, of `bigswole`, 256 × 256. Big Swole has no `special` clip, so slot 31 is the special's finishing pose (`src/poseAtlas.ts:521`).
- **Drawn today:** `/fighters/poses/bigswole/31-special.png` is a byte-identical copy of `30-powerRelease.png` (MD5 `a765be08d201a9652fe1a9a45a3d7017` for both). The special's finish looks the same as each contact.
- **How to see it:** pick Big Swole and press P with a full Team Special meter.
- **Evidence:** `md5 -q public/fighters/poses/bigswole/30-powerRelease.png public/fighters/poses/bigswole/31-special.png`; `src/poseAtlas.ts:521-522`.

### M15. Error 333 kick extension

- **Expected key and spec:** pose slot 18, `kickFull`, of `sproto1870`, 256 × 256. It is the active pose of every Medium kick (`src/poseAtlas.ts:533`).
- **Drawn today:** `/fighters/poses/sproto1870/18.png` is a byte-identical copy of `12.png`, the extended punch (MD5 `758e5387f61384e82b811eb426f527c8`). `docs/SPROTOS-EXPANSION-QA.md:14` describes #1870 as "one legless floating body", so this may be intended.
- **How to see it:** pick Error 333 and press K, then J.
- **Evidence:** `md5 -q public/fighters/poses/sproto1870/12.png public/fighters/poses/sproto1870/18.png`; `src/poseAtlas.ts:533`.

### M16. 10 Inu idle breathe

- **Expected key and spec:** pose slot 1, `breathe`, of `sproto3181` (the lead body), 256 × 256. It alternates with guard every 36 idle frames (`src/poseAtlas.ts:551-552`).
- **Drawn today:** `/fighters/poses/sproto3181/01.png` is a byte-identical copy of `00.png` (MD5 `22b8b4b1971c3b394a91b14fcb510ddd`). The lead body never breathes; the companion does. `docs/PAIRED-INTEGRATION-HANDOFF.md:84` says the lead "had updated breathe" frames. Today that file is a copy of guard.
- **How to see it:** pick 10 Inu and stand still for a few seconds.
- **Evidence:** `md5 -q public/fighters/poses/sproto3181/00.png public/fighters/poses/sproto3181/01.png`; `src/poseAtlas.ts:551-552`.

## Reproduce

Run from the repo root:

```sh
# Bodies, bodies without a heavy clip, bodies without any win clip, bodies with assist clips
node -e 'const m=require("./public/fighters/pose-atlas.json"),c=id=>m.fighters[id].clips??{},ids=Object.keys(m.fighters);console.log(ids.length,ids.filter(id=>!c(id).heavy).length,ids.filter(id=>!c(id).victory&&!c(id).assistVictory).length,ids.filter(id=>c(id).assistEnter))'
# Expected: 275 119 118 [ 'sproto3181', 'vaudream', 'sproto3152', 'sproto3181-companion' ]

# Pose slots that point at the same file or a byte-identical copy (M11, M13-M16)
node -e 'const m=require("./public/fighters/pose-atlas.json"),u=f=>f.url??f;for(const[id,a,b]of[["duo-blue",16,19],["guest14",18,23],["bigswole",30,31],["sproto1870",12,18],["sproto3181",0,1]])console.log(id,a,b,u(m.fighters[id].frames[a]),u(m.fighters[id].frames[b]))'
```

All 275 bodies are used: `PLAYABLE_FIGHTERS` (`src/sim/roster.ts:12`) expanded through `PAIRED_BODY_IDS` (`src/sim/roster.ts:1108`, `:1118`, `:1125`) gives exactly the manifest's 275 ids.

## Checked and fine

- **Fighter files.** All 29,304 frame references across 275 bodies exist. No body uses another body's file, and no frame is a byte-identical copy of another body's frame, so there is no reused or recoloured stand-in sheet. Each fighter's frames are its own. There is no shape-drawn fallback: `drawSprite` draws nothing while a body loads (`src/spriteRoster.ts:3-10`). All 255 fighters have both portraits (`public/portraits/thumb/` and `large/`).
- **Repeats inside a clip.** Many clips hold a drawing for two cells (for example Golden Sproto's and Morelight's unused 12-cell `defeat`, and a `heavy` clip with 6 or 7 drawings over 8 cells on ten twin bodies). The contract allows deliberate holds (`docs/pose-atlas-sequences.md:52`). Only candles' played KO is listed (M12), because a doc flags it.
- **Walk.** Every body has `walkFrames`. On 21 bodies some walk frames are byte-identical to the body's own walk pose slots, and on 4 of those (sun god `sproto2616`, retainer `sproto2789`, Jessica `sproto1815` and GLUTTONY `gluttony`) the cycle is exactly the four walk poses. Either way the walk uses the body's own walk drawings.
- **Stages.** All 121 stages in `STAGES` (`src/stage.ts`) have their PNG original, the WebP the game loads and a menu preview. All 112 story locations (`src/stageVariants.ts`) have their WebP. The shape-drawn `buildPlaceholder` scenery and the "PLACEHOLDER STAGE" label (`src/stage.ts:384-388`, `:417-422`, `:424`) only appear if an image fails to load, and none is missing. The yacht pier extension (`src/stage.ts:408-415`) is deliberate code drawing on top of the art. Stages have no separate prop sprites.
- **Story bosses and in-fight story animations.** All 15 clips in `src/storyAnimationManifest.json` exist in `public/story-animations/` at the sizes the manifest and `src/storyAnimation.ts:54-56` require. The six boss forms' `-attacks` and `-projectiles` sheets exist at the sizes `loadStoryBossArt` checks (`src/storyBoss.ts:388-410`). Boss shots use `src/story-boss-art/` (one PNG, six SVGs). Mega Artchick's growth scales two cels (`src/storyAnimation.ts:188-195`). The Morelight mecha's cockpit is painted over in code (`src/storyAnimation.ts:124-170`). Both are deliberate and documented in `docs/cutscene-art/EXISTING_CUTSCENES.md:157`, `:213`.
- **Cutscenes.** All 28 scenes and 75 panels in `src/storyCutsceneCatalog.ts` have their `public/story/<folder>/<art>.webp`.
- **Projectiles and effects.** Every projectile shape in `COMBAT_STYLES` has a drawing in `drawPower` (`src/powerArt.ts`), Yannix's mind beam has `src/mindBeamArt.ts`, and no fighter reaches the generic last `else`. The 8 power sprites `ensurePowerArt` loads exist. 121 fighters with generic shapes share 48 sprites from `shared-ranged-atlas.webp`, dealt so that all 48 are used before any repeats (`src/render.ts:11-17`). 74 fighters use the code-drawn `SIGNATURE_OBJECTS` pixel icons. These are deliberate pixel drawing, and no doc asks for them to be replaced. The same goes for hit sparks, Sproto Picasso's paint confetti on a win (`src/render.ts:188-195`), the Team Special effect sheet and the boss shield ring.
- **Doc claims that are no longer true.**
  - `README.md:305` ("placeholder scenes"), `docs/CLAUDE-HANDOFF.md:45` ("Scene panels remain placeholders") and `docs/CAMPAIGN-EXPANSION-UPDATE.md:39`: the story now plays 28 illustrated cutscenes (`src/storyMode.ts:148-150`, `:187-189`). The remaining story slate is text UI.
  - `docs/cutscene-art/README.md:17` (`public/cutscenes/` "is an empty inbox") and `docs/cutscene-art/IMPLEMENTATION_MAP.md:3` ("Nothing in this table is wired"): the inbox holds 75 PNG masters, and all briefs are wired (PRs #87 and #88).
  - `docs/SPROTOS-EXPANSION-QA.md:39` ("#2075's final resting defeat drawings reuse the held floor silhouette"): the `defeat` clip still repeats drawings, but Twinners has a 16-frame `death` clip, which plays instead (`src/poseAtlas.ts:434`). The repeats are not seen.
  - `docs/ROSTER.md:31` ("no generic numbered placeholder bodies") still holds.

## Not checked

- I did not look at the art in a browser or judge its quality, anatomy or near-duplicates. Only byte-identical reuse was detected. Docs list softer limits that need eyes, for example `docs/CLAUDE-HANDOFF-THROWS.md:101` (Virtuagram and Nate's weaker kick extensions) and `docs/SPRITE-REWORK-QA.md:98` (few in-between drawings).
- The packed sprite sheets that `scripts/build-sheets.py` makes for release builds. I checked the source frames only.
- `public/arcade/`, an offline copy of the three Sproto Arcade games. Nothing in `src/` or `index.html` loads it, so it is not part of Sproto Arena.
- Menu frames, buttons, fonts and portraits beyond existence: they are UI, not models.

## Appendix: fighter-by-state table

One row per body; twins have two rows. Every body's default frame is 256 × 256. "Status" is per body: **partial** when its heavy or win frames are missing or a pose slot copies another (M1, M2, M11, M13–M16). The roster-wide gaps (M3–M8) and the assist fallback (M10) apply to every row and are not repeated here.

The columns are what the game draws for each state. *clip N* is an optional clip of N frames. *pose* / *poses* are the body's own slots among the 32. **Bold** marks a state drawn with another state's frames. States that every body draws from its own slots are left out: idle, crouch, light punch, medium kick, launcher, sweep, grab, hit and block (exceptions are in the last column). Walk is the number of walk-cycle frames. Ranged is the clip used for Ranged power (I / RB), and Assist is what plays when the fighter is a Team Special partner.

| Fighter | Body | Status | Intro | Walk | Dash | Jump | Heavy | Air kick | Ranged | Special | Recoil | KO | Win | Assist | Pose slot copies |
| --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Golden Sproto | `rivet` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Morelight | `vela` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Fat Head Dave | `bront` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Halloween 2008 | `zephyr` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Yannix | `mox` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Bongraker | `rune` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | poses | hit pose | death 16 | **none (idle)** | special |  |
| Juicy | `guest07` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Yoyo | `guest08` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | poses | hit pose | death 16 | **none (idle)** | special |  |
| Red Kev | `guest09` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Sprotel Bitcoin | `guest10` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Chode Adoration | `guest11` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| $Bitcoin Obama | `guest12` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Jahon | `guest13` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Virtuagram | `guest14` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | poses | hit pose | death 16 | **none (idle)** | special | **airKickFull = kickFull** |
| Dumpstar | `dumpstar` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Crapto | `crapto` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| VAMP | `vamp` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Alpha 777 | `alpha777` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Bitcoin Mandela | `mandela` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| Big Swole | `bigswole` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special | **special = powerRelease** |
| Little Foot Nate | `nate` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | poses | poses | hit pose | death 16 | **none (idle)** | special |  |
| candles | `duo` | partial | entrance 8 | 4 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 (6 unique) | **none (idle)** | special |  |
| candles | `duo-blue` | partial | entrance 8 | 4 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 (6 unique) | **none (idle)** | special | **kickRecover = kickChamber** |
| Nick | `nick` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Yelnacio Globulous | `captain` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| High Sproto | `highsproto` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Erik Stevens | `erik` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| BIMBA | `bimba` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| GPM | `gpm` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Bitcoinium Leviosa | `leviosa` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Lifeisameme | `lifeisameme` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| thxObama | `thxobama` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| rlarsson.eth | `rlarsson` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Blorfo | `blorfo` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Michael D. Sproto - Chad Dev | `michael` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| FreshPrinceOfBellend | `freshprince` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Bitcoin MLK | `mlk` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Collector | `sproto102` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Muzzle | `sproto215` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| hly3 | `sproto282` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | intro+special (+kick/heavy) |  |
| hly3 | `sproto282-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | intro+special (+kick/heavy) |  |
| duality | `sproto313` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Sproto Picasso | `sproto651` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| bill and John | `sproto704` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | intro+special (+kick/heavy) |  |
| bill and John | `sproto704-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | intro+special (+kick/heavy) |  |
| Snarf | `sproto763` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| lab experiment | `sproto818` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| The Villain | `sproto831` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Frog and Tonic | `sproto832` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Frog and Tonic | `sproto832-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Sproto #834 | `sproto834` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Bitcoin Robin Williams | `sproto837` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Artdude | `sproto865` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Artchick | `sproto943` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| 999 | `sproto999` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Sir Sproto | `sproto1011` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| GodsSon | `sproto1093` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Dad | `sproto1187` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Crackhead | `sproto1335` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| whale head | `sproto1345` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Chiller | `sproto1414` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Stalker | `sproto1477` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Dancing Partners | `sproto1499` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Dancing Partners | `sproto1499-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| 888 | `sproto1601` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| schizos | `sproto1625` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| schizos | `sproto1625-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Goldie | `sproto1668` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Jessica | `sproto1815` | partial | entrance 8 | 4 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Error 333 | `sproto1870` | partial | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special | **kickFull = punchExtended** |
| Tartarian Soldiers | `sproto2010` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Tartarian Soldiers | `sproto2010-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Twinners | `sproto2075` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | intro+special (+kick/heavy) |  |
| Twinners | `sproto2075-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | intro+special (+kick/heavy) |  |
| The Jay | `sproto2101` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Spronic | `sproto2177` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Suburban Couple | `sproto2210` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Suburban Couple | `sproto2210-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Whitey | `sproto2322` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Sproto #2344 | `sproto2344` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Sproto #2344 | `sproto2344-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| 𝒮𝗉𝗋𝗈𝗋𝖺𝖾𝗆𝗈𝗇 | `sproto2381` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Sproto Gremlin | `sproto2531` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Clownie | `sproto2569` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| sun god | `sproto2616` | partial | entrance 8 | 4 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| retainer | `sproto2789` | partial | entrance 8 | 4 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Sprite | `sproto2884` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | intro+special (+kick/heavy) |  |
| Bitcoin Sheriff | `sproto3106` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Pissing Sproto | `sproto3152` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | assistVictory 4 | own clips |  |
| 10 Inu | `sproto3181` | partial | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | own clips | **breathe = guard** |
| 10 Inu | `sproto3181-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | own clips |  |
| Captain Green | `sproto3215` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Comedy Club | `sproto3224` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Comedy Club | `sproto3224-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Cyclops and Joey | `sproto3235` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Cyclops and Joey | `sproto3235-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| ᐯᕬᑌᗞᖇᕮᗋᕬ | `vaudream` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | own clips |  |
| UNC Master Flex | `uncmasterflex` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| gryph | `gryph` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| gryph | `gryph-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| vitalik.eth | `vitaliketh` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| urmom.eth | `urmometh` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Chaton von Sproto | `chaton` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| LoadTheBags | `loadthebags` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| SISMA | `sisma` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Captain Howdy | `captainhowdy` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Sproto Sales | `sprotosales` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Sprog | `sprog` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Jasper | `jasper` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Aaron | `aaron` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Brain Sprot | `brainsprot` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| GodMod3D.eth | `godmod3d` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| GodMod3D.eth | `godmod3d-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Sober | `sober` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| 𝕹𝖔𝖘𝖒𝖎𝖑𝖊𝖈𝖑𝖔𝖜𝖓 | `nosmileclown` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| 𝕹𝖔𝖘𝖒𝖎𝖑𝖊𝖈𝖑𝖔𝖜𝖓 | `nosmileclown-companion` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| ol’ no name | `olnoname` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Great Charly.eth | `greatcharly` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Satoshi Sprototo | `satoshi` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Xalt | `xalt` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Poto Cai Cai | `potocaicai` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Reverend Cloud | `reverend` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| H.E. ZEPUMP | `zepump` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| H.E. ZEPUMP | `zepump-companion` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Sprotopotamus | `sprotopotamus` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| WILLUMINATI | `willuminati` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| P\| RATΞ | `pirate` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| prim | `prim` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| Benjamin Button | `benjamin` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| Max Biggums | `maxbiggums` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| Xav | `xav` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| 0xEmix0 | `emix` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| 0xPeterPan | `peterpan` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| 0xPeterPan | `peterpan-companion` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| ANNI niM.A.T. | `anni` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| pinewaffle | `pinewaffle` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| Rainman_four20 | `rainman` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| wifebeater.eth | `wifebeater` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| FIAT FUDDER | `fiatfudder` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| MoonShiller | `moonshiller` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| GodEther.eth | `godether` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| Aleksander | `aleksander` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| cyberviber | `cyberviber` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| RealityArchitect.eth | `realityarchitect` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| MrGoldRobe.eth | `mrgoldrobe` | partial | intro 4 | 8 | pose | poses | **light-punch poses** | poses | cast 4 | clip 8 | clip 4 | defeat 12 | **none (idle)** | special |  |
| Solana Del Ray | `solanadelray` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Solana Del Ray | `solanadelray-companion` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| sprot.eth | `sproteth` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Dano Crypto | `danocrypto` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| SPROTO BUDDHA (Shadow Mode) | `buddhashadow` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Theo | `theo` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| nomis | `nomis` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| CloBrwn | `clobrwn` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| thesprotowholived.eth | `thesprotowholivedeth` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| sir bitcoin | `sirbitcoin` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| saburdo | `saburdo` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| HermioneMichelleAmyRose | `hermionemichelleamyrose` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| Pongo HPOS10I | `pongohpos10i` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| JULIAN | `julian` | partial | entrance 8 | 8 | pose | poses | **light-punch poses** | poses | ranged 8 | clip 8 | clip 4 | death 16 | **none (idle)** | special |  |
| stoto | `stoto` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Herb Powell | `herbpowell` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| sirdidit | `sirdidit` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| CEO | `ceo` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Cipher Sproto | `ciphersproto` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| sprotocius | `sprotocius` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| RMacPDX | `rmacpdx` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Azkarah | `azkarah` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Mr. Horse Meat | `mrhorsemeat` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| wyrmblvnt | `wyrmblvnt` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Ak Tree | `aktree` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| FPL Gremlin | `fplgremlin` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Chris Fowler | `chrisfowler` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Spruto | `spruto` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| ghost sprotocol | `ghostsprotocol` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| TD.eth | `tdeth` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| sprotolicious | `vicoo` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Chonky | `chonky` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| degenpress.base.eth | `degenpress` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Giavanny Kitchens | `giavannykitchens` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Seph0x | `seph0x` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| rektina | `rektina` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| twinny neutron | `twinnyneutron` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| twinny neutron | `twinnyneutron-companion` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| melo | `melo` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Kern | `kern` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| bs9090.eth | `bs9090eth` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| RENZO | `renzo` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Micsash __/acc | `micsash` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| (Da,vid) DC | `davidcd` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| samiXsproto | `samixsproto` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| _wireitwell_ | `wireitwell` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| CryptoBoy | `cryptoboy` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Osho | `osho` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Pr0lific.eth | `pr0lificeth` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Bidnehhh | `bidnehhh` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| JayQuant | `jayquant` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| infinitysplitter | `infinitysplitter` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| HDIZZY ~ 197 IQ | `hdizzy` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| 420cryptoviking | `cryptoviking420` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| in sweatpants we trust | `sweatpantstrust` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| spunow habichuelas | `spunow` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| SprotoMichaelSaylor | `sprotomichaelsaylor` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| zippy | `zippy` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| LilGoldieD | `lilgoldied` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| BITCOIN D1RK D1GGLER | `bitcoind1rk` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| felix (sproto arc) | `felixsprotoarc` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| 1 meme a day til $10 | `onememeaday` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Zudi | `zudi` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Forchan.eth | `forchaneth` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| FREJ | `frej` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Crippled lover | `crippledlover` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| pilgrim | `pilgrim` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| usedtowels | `usedtowels` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| DrZMoody | `drzmoody` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Cam | `cam` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Croy | `croy` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| StonkyLeg69 | `stonkyleg69` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Janitor | `janitor` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| IndiaPolice | `indiapolice` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| veryseriousinvestor | `veryseriousinvestor` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Agent SPROTO | `agentsproto` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| glow | `glow` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| tingsmol | `tingsmol` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Johnson | `johnson` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| loqi | `loqi` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| MarFrog | `marfrog` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| familywagon.eth | `familywagon` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Otorps | `otorps` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| 𝔅𝔢𝔯𝔰𝔢𝔯𝔎 | `berserk` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| c𝘙𝘶𝘮ple 𝐈𝐈 | `crumpleii` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Feisty boi | `feistyboi` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Isaac | `isaac` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Mike Mike | `mikemike` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| GodsSon | `godsson` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| TraderTimmy | `tradertimmy` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Durlan | `durlan` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| $Bitcoin | `dollarbitcoin` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| SPROTO | `lowernipple` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| YES_WE_CAN_OBAMASEGA_420 | `obamasega420` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Big al | `bigal` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| CryptoRizzler | `cryptorizzler` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Crypto Monger | `cryptomonger` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| 0xTeahupoo | `teahupoo` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| I Am Homo Sproto | `homosproto` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| PARS SPRO TOTO | `pars` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| AccidentallyRich.eth | `accidentallyrich` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| NP | `np` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Slabcorn | `slabcorn` | full | intro 4 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | defeat 12 | victory 6 | special |  |
| Sprotopia | `sprotopia` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| LeStrange | `lestrange` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| CryptoBARTENDER | `cryptobartender` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Razz | `razz` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Laserbach | `laserbach` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Freed Frida | `freedfrida` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Contre-Sens | `contresens` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| SprotoMidnightFX | `sprotomidnightfx` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| mildtacos | `mildtacos` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Sproto Survivor | `sprotosurvivor` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| D86 | `d86` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Can Tankerous | `cantankerous` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Autistophrenic Sprotagonist | `autistophrenicsprotagonist` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Sproto LG | `sprotolg` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Kerrie Anne | `kerrieanne` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Yusuf | `yusuf` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Bob Dobbs | `bobdobbs` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| GLUTTONY | `gluttony` | full | entrance 8 | 4 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Slakesly | `slakesly` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| James Kaminski | `jameskaminski` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| 86.gwei | `86gwei` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| The Sideline Referee | `sidelinereferee` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Zebracorn | `zebracorn` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| CORN | `corn` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| Zakarum | `zakarum` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| BGBadger | `bgbadger` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | ranged 8 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
| StonedAlabamaHuman | `stonedalabamahuman` | full | entrance 8 | 8 | clip 6 | clip 6 | clip 8 | clip 6 | cast 4 | clip 8 | clip 4 | death 16 | victory 6 | special |  |
