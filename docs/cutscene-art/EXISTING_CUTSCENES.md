# Existing story presentation

Audit of every cutscene, intro, ending, story card, interstitial, and scripted scene in this repo. Nothing here is wired to a change. Replacement lines are proposals for Ken. The pictures, when they are remade, still contain no text.

Shared player rules for the ten panel cutscenes (`src/storyCutscene.ts`, `src/storyCutscene.css`):

- Mounted in `#journey-content` inside `#journey-dialog` by `showCutscene` (`src/storyMode.ts`).
- One WebP per panel from `public/story/<folder>/<art>.webp` via `storyCutsceneArt()`.
- Art is 16:9, `image-rendering: pixelated`, frame `#0b0d18` / border `#7d6046`. If the file fails, the panel `description` string shows instead. That string is alt text, not a caption in the picture.
- The spoken line types under the picture at 38 ms per character. `prefers-reduced-motion` shows the whole line at once.
- **Next** finishes the current line or advances. **Skip cutscene** calls `finish()` immediately.
- Not saved as seen. `sproto-arena-story-v4` (`src/storyDialogueSave.ts`) remembers dialogue beats (`opening`, `arrival:<stage>`, `clear:<stage>`, menu ids). It does not suppress these scenes. They play again whenever the hook runs, and the Cutscene viewer (`cutsceneViewer` in `src/storyMode.ts`) can open any of the ten.
- Before the scene: the story map or the end of a bout. After: the next bout launches with the versus card, or the result slate, or the match outro the scene was holding.

The ten panel scripts name a maker, a creator, or “they built us.” That conflicts with the locked story (consciousnesses in a loop; no creator before the Coop-Battle endgame). Verdict on all ten pictures is **REPLACE**: same hook, new stills, new lines. Do not add a second cutscene on the same hook. The new briefs are the replacements. Ids: CS-01 through CS-10 and the verse approach folded into CS-05.

Current stills are the style target. They are dithered pixel illustrations, black contours, wide stages, sprotos as big-headed furry fighters. `public/story/trenches/03-march.webp` has letters on a shirt. New art does not.

**Who is drawn.** The trenches stills show High Sproto. That scene is EX-01, and it plays before the first fight, so CS-01 keeps him and does not add anyone else on his side. The other nine shipped sets center the rival. The first draft of those replacements had put him in as a listener, a hand, a shadow, or a likeness on a page. The re-art drops all of that. From EX-02 on, the new picture is the enemy, the object, or an empty floor.

## EX-01 — The Signal Below

| | |
| --- | --- |
| Hook | `openingFor`: encounter is `trenchesOpening`, the trenches fight whose opponent is `mox`. Live route: encounter 1, `story-v1-mox`. `src/storyMode.ts` `openingCutscene` → `cutscenes.trenches`. |
| Files | `src/trenchesCutscene.ts`; stills `public/story/trenches/01-wake.webp`, `02-reflection.webp`, `03-march.webp`, `06-signal-under-the-relay.webp`, `05-choice.webp`. |
| Art | Five pixel stills. High Sproto in a rainy concrete trench under a cyan city. Panel 3 marches Yannix, a blue clown-faced sproto, a yellow-spiked sproto, and a red-spiked sproto, all with magenta eyes. Panel 4 and 5 use handheld receivers and a magenta relay. |
| Story job in the script | A radio signal is feeding orders. High Sproto pulls his receiver out and reaches for Yannix. |
| Fit | The place and the cast are right for a trenches opening (live first fight is Yannix). The receivers and “they built the orders” reading fight the premise. The Voice is an alarm in a mind, not a headset. The plan’s opening is rain, a still ridge, and “Even I feel… borrowed.” (`opening` in `src/storyDialogueData.ts`). |
| Verdict | **REPLACE.** Brief CS-01. Keep the folder `trenches` and this hook. New panel filenames so the current WebPs stay until Ken swaps `panels[].art`. Current art shows High Sproto. Pre-first-fight exception: the new stills keep him, and only him. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-wake | My hands won’t stop shaking. That feels real. So why can’t I remember how I got down here? | …Where am I? Even I feel… borrowed. | Opening beat already shipped in dialogue data. “Borrowed” is a mind that does not belong to the program, not a borrowed body. |
| 02-reflection | I blinked. The face in the water kept staring. For a second, I thought it was waiting for me to copy it. | I blinked. The ripple didn’t. Same splash, over and over. | Loop, not a copy-body. |
| 03-march | Collector. Dad. Snarf. Every boot hits the water on the same beat. Yannix has a tear on his cheek. He keeps marching. | They’re all facing the same way. Yannix has a tear on his cheek. He keeps walking. | Drops the headset march. Collector (`sproto102`) and Snarf (`sproto763`) are still trenches fights (3 and 7). Dad (`sproto1187`) is trenches 15. |
| 06-signal | Those receivers are feeding them orders. Mine’s doing it too. I hear my own voice say, “Fight him.” I never opened my mouth. | Something says stay. I didn’t open my mouth. | Voice unnamed, no device. |
| 05-choice | I pulled mine out. The voice stopped. Yannix, I’m taking yours off too. If the signal makes you swing at me, I’ll get close enough to free you. | I don’t want to hurt you. If I have to knock it out of you, I will. | Plan’s pre-fight bark. No receiver. |

## EX-02 — Wide Awake

| | |
| --- | --- |
| Hook | After a win on `trenchesOpening` (`onRoundEnd` in `src/storyMode.ts`, `cutscenes.yannix`) before `showResult`. |
| Files | `src/yannixCutscene.ts`. Stills `public/story/yannix/01-awake.webp`, `04-rigged-market.webp`, `03-makers.webp`. |
| Art | Yannix, purple-blue, gold collar, kneeling in rain at a floodgate with a dead receiver. Overhead market shot. A seam in the concrete. |
| Fit | Right hook for the first mind set loose. Live first win is Yannix, not Halloween 2008. The plan’s “same night / lantern” beat stays on Halloween (CS-24, Hatchery 223). This scene should be Yannix waking, not a hunt for makers. The rigged-market line is not in his shipped dialogue. |
| Verdict | **REPLACE.** Brief CS-02. Shipped panels are Yannix. Re-art does not add the player. His waking is his own eyes and his own walk up the empty path. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-awake | You woke me up. Thank you. I could hear myself talking, but I couldn’t stop their words coming out. | I was standing up there so long I forgot I had legs. | His shipped after-lines (`story-v1-mox`). |
| 04-rigged-market | They rig the crypto market down here. Prices, bets, even who throws the next punch. The signal kept us fighting while they got paid. | Reach is mine again. Sorry about the swing. | Drops a plot the dialogue data does not give him. |
| 03-makers | Look at the water. The same splash, over and over. Somebody built this world to look real. They built us, too. I’m with you. Let’s wake the others and find our makers. | Same splash, over and over. I can hear myself. Then let’s make it quiet for the rest. One way up. | Keeps the loop. Cuts “they built us” and “find our makers.” |

## EX-03 — The First Word

| | |
| --- | --- |
| Hook | Art gauntlet, between bouts. `onRoundEnd` win, `encounter.gauntlet==='art'`, next opponent `sproto943`. Live encounter 246, `story-v3-gauntlet-sproto865+sproto943`, Hatchery. |
| Files | `src/artchickCutscenes.ts` `beforeArtchick`. Stills `public/story/artchick/01-witness.webp`, `07-over-the-switch.webp`, `02-price.webp`. |
| Art | Artchick under a ringed planet in a mint nursery of eggs. Overhead, she points at a dark switch in the roots. She raises a guard in mint light. |
| Fit | Right handoff from Artdude to Artchick. The switch, the “first word was a fault,” and “they built you to obey” are a maker scene. The plan: Artdude does not do origins; Artchick has a sketch she only copied. |
| Verdict | **REPLACE.** Brief CS-03. Same hook. Shipped panels are Artchick. Re-art keeps Artdude and Artchick only. The sketch is seen from the back, so it is not a portrait of the player. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-witness | I know who made you. I heard you speak before you could stand. They wrote down your first word as a fault. | Origins? I don’t do origins. She does. | Artdude’s shipped after-line. He can be the one in panel 1. |
| 07-over-the-switch | The shell was still warm when they reached for the switch. One question, and they already wanted to shut you down. | I’ve seen every sketch that walked out of here. Not where the eggs come from. | Eggs stay. The shutdown switch goes. |
| 02-price | Beat me and I’ll give you their names. They built you to obey. Show me how wrong they were. | Hold still. I know those lines. Win, and I’ll show you the sketch. | Her shipped pre-fight. Lines, not obedience. |

## EX-04 — Who Made You

| | |
| --- | --- |
| Hook | Win on Artchick’s bout, before `showResult`. Same gauntlet. |
| Files | `afterArtchick` in `src/artchickCutscenes.ts`. Stills `03-aftershock.webp`, `08-eggshell-confession.webp`, `04-makers.webp`. |
| Art | She kneels in cracked armor (the growth form from `mega-woman-growth`). Close-up of a blue hand and a mint shell. She looks up in damaged armor. |
| Fit | The growth form is a real fight animation (`storyAnimationPlan` case `sproto943`). Keep that silhouette if she is still transformed, then show her own face. The confession that she signed a report and that Nick and Juicy **made him to obey** overshoots the plan. The plan’s line is a copied sketch and a lead about his lines. |
| Verdict | **REPLACE.** Brief CS-04. Shipped panels are Artchick. Re-art does not put the player beside her, and does not draw his face on the page. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 03-aftershock | I got back up bigger because I thought you’d back down. You didn’t. I owe you the truth. | Keep the sketch. It’s already wrong, and it’s already you. | Her shipped win line. |
| 08-eggshell | I signed their report. I knew perfectly well the chamber had worked. I let them blame you because it was safer for me. | That’s not mine. I only copy. | Plan: she did not draw the original. No report, no chamber blame. |
| 04-makers | Nick and Juicy made you. They expected you to say “yes.” Your first word was “why?” Go ask them again. | Nick and Juicy drew these lines. Not the place you’re standing in. Past the Verse Gate. Follow the doodles. | Keeps the lead. “Drew these lines” so it is not “they built the mind.” |

## EX-05 — Their Own Faces

| | |
| --- | --- |
| Hook | `openingFor` when `encounter.gauntlet==='nick-juicy'`. Live encounter 247, Verse Gate, `story-v3-gauntlet-nick+guest07`. This **replaces** the verse arrival slate. `arrival:verse` lines in the dialogue data never mount, because `scene()` returns early. |
| Files | `beforeNickJuicy` in `src/nickJuicyCutscenes.ts`. Stills `public/story/nick-juicy/01-projections.webp`, `07-red-glove.webp`, `02-choice.webp`. |
| Art | Red-sun asteroid causeway (stage `18-verse-red-sun-asteroid-causeway`). Nick short, red crest, red gloves. Juicy taller, blue, orange muzzle. A red glove in the foreground. |
| Fit | Right door into the art duo. “The real Nick and Juicy made all three of us. We’re projections” is a creator scene. The plan: they drew the gremlins, the little ones, not him. |
| Verdict | **REPLACE.** Brief CS-05. First new panel is the verse threshold this hook currently skips. That is an extend of the same scene, not a second hook. Shipped panels are Nick and Juicy. The new threshold panel is Golden at an empty step, not the player walking through. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| (new approach) | — | This is it. Past here, there’s a door, or there isn’t. | Shipped `arrival:verse`, which this hook swallows. |
| 01-projections | The real Juicy and Nick made all three of us. We’re projections of them. Nick and I got their faces and names. You were the first to ask why. | Took you long enough. Juicy said you’d come. | Nick’s shipped pre-fight. No projections. |
| 07-red-glove | They gave me his memories too. I used to think that remembering a choice was the same as making one. | Artchick said you drew me. | High’s shipped exchange. |
| 02-choice | I know what they made me to do. I also know I can choose to do it. I’ll go first. | Beat me and ask Juicy. I’ll go first. | Drops “what they made me to do.” |

## EX-06 — Find Morelight

| | |
| --- | --- |
| Hook | Win on the nick-juicy gauntlet, before `showResult`. |
| Files | `afterNickJuicy`. Stills `03-after-the-fight.webp`, `08-observatory-from-above.webp`, `04-morelight.webp`. |
| Art | Nick on a worn dragon, Juicy inside a damaged mecha, at an observatory with golden rings. Overhead of the same. |
| Fit | Dragon and mecha match `storyAnimationPlan` (`nick` dragon, `guest07` juicy robot). Show Juicy **out** of the shell, shell empty, so the still does not read as “Juicy is a robot.” The plan’s after-lines: they drew the little ones, not him; Juicy names Morelight. |
| Verdict | **REPLACE.** Brief CS-06. Shipped panels are Nick, the dragon, and Juicy. Re-art does not add the player facing them. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 03-after | You got past both of us. For the record, they never taught me what to say when that happened. | Not me. I drew the little guys. | Nick’s shipped win. |
| 08-overhead | We got their memories in pieces. There’s a hole where the answer should be. Somebody was there who remembers the part they cut. | We drew the gremlins. The little ones. Not you. You’re a different thing. | Juicy’s shipped after-line. No missing author in the hole. |
| 04-morelight | Talk to Morelight. He knew what they wanted you to become. Ask him what they were afraid you’d become instead. | It’s Morelight. Has to be. Good luck. He’s loud. | Names the next fight. Does not say Morelight made anyone. |

## EX-07 — The Light We Carry

| | |
| --- | --- |
| Hook | `openingFor` when `gauntlet==='final'` and opponent is `vela`. Live encounter 248, `story-v3-gauntlet-vela+vaudream`. |
| Files | `src/morelightCutscene.ts`. Stills `public/story/morelight/01-the-horizon.webp`, `02-the-truth.webp`, `04-stand-your-ground.webp`. |
| Art | Morelight, small and blue with a yellow belly and red bow, on a stone deck at Iceblue Event Horizon. Black hole, icy portals, floating isles. Floor-level fists. |
| Fit | Right room and right body. “Sprotos were created to spread truth” is a creation sermon. The plan: he is loud, Ranch-show loud, and he is not the real Morelight. That last part belongs after the fight (EX-08). |
| Verdict | **REPLACE.** Brief CS-07. Shipped panels are Morelight alone on the deck. Re-art keeps it that way: he plays to an empty foreground. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-the-horizon | You’ve crossed a world built to hide its seams. By now you know a good lie can light up an entire sky. | WELCOME TO THE VERSE. NOBODY LEAVES WITHOUT A FIGHT. | His shipped pre-fight, all caps in the data. The picture stays quiet of letters. |
| 02-the-truth | Sprotos were created to spread truth and reveal the light. Every time one of us speaks plainly, that light reaches someone else. | They said you could tell me who I am. | High’s exchange. No origin myth. |
| 04-stand | Now show me you can carry that light when someone stands in your way. Keep your eyes open. The first move is mine. | MAYBE. MAYBE NOT. LET’S FIND OUT THE FUN WAY. | His shipped answer. |

## EX-08 — The Maker Ahead

| | |
| --- | --- |
| Hook | `beforeBossOutro` in `src/storyMode.ts`. Called from `src/main.ts` when the winner is the player, there is no further boss phase, and `storyBoss.form==='mecha'` for `vela` with `settled===0`. That is after the mecha bout is already recorded as a win, before `morelight-ejection` / `morelight-wizard` / `morelight-exit`. |
| Files | `src/morelightMechaCutscene.ts`. Stills `public/story/morelight-mecha/01-disabled.webp`, `02-the-maker.webp`, `04-core-failing.webp`. |
| Art | A damaged blue-gold mecha on the iceblue deck. Cockpit close-up. A red warning on the chest. Code paints the empty cockpit `#111d34` (`src/storyAnimation.ts`). |
| Fit | The shell matches the fight. “I didn’t create you either. You’ll meet the one who did” names a maker one bout too early, and names him as a person you are about to meet. The plan’s line, after the smoke and the exit: “I’m not the real Morelight. I’m here to have fun.” He walks off. Nobody is revealed. |
| Verdict | **REPLACE.** Brief CS-08. Shipped panels are Morelight and the shell. Re-art does not add a listener on the deck. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-disabled | You got through the armor. Now listen, before this machine gives out. | GOOD SHOW. I’M STILL NOT HIM. | Shipped win line. The shell can be dead in the picture. |
| 02-the-maker | I didn’t create you either. You’ll meet the one who did soon enough. Ask him why he needed you to doubt what you saw. | I’m not the real Morelight. I’m here to have fun. | The locked line. No one else is in the picture. |
| 04-core-failing | That sound is the core giving way. Get clear. Save your next question for him. | See you later. | He leaves. The question stays open and unanswered. |

## EX-09 — Beyond the Threshold

| | |
| --- | --- |
| Hook | Same finale, between bouts. `onRoundEnd` win on Morelight, next opponent `vaudream`, `cutscenes.vmu`. |
| Files | `src/vmuCutscene.ts`. Stills `public/story/vmu/01-the-guard.webp`, `02-the-creator.webp`, `03-the-last-order.webp`. |
| Art | VMU, blue spiked floating casing, yellow eyes, blank screen, over a violet platform and a huge blue gate. Eclipse. Gold inlay. |
| Fit | Right last wall. The script says “My maker is yours,” “THE CREATOR,” and “the room where he writes this world.” That is the Coop-Battle reveal, moved into this game. VMU’s shipped lines are “Not in this build,” “I wrote half the walls,” and “Everything here runs through me.” Those can stay as a last-wall taunt. They must not grow a person. |
| Verdict | **REPLACE.** Brief CS-09. Rename the middle file off `02-the-creator`. Shipped panels are VMU. Re-art does not put the player on the left of the deck. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-the-guard | Morelight was right to send you. My maker is yours. He built me to guard the way back to him. | You weren’t supposed to get this far. Not in this build. | Shipped pre-fight. |
| 02-the-creator | I know where to find THE CREATOR. The gate behind me leads to the room where he writes this world. | I wrote half the walls you’ve been walking through. | Shipped pre-fight. Walls, not an author in a room. The screen in the picture stays blank. |
| 03-the-last-order | He gave me one order. Keep you here. If you want to ask him why he made you, get past me. | Everything here runs through me. Including the door. Not including you. | Keeps his pride. Cuts the order from a named maker. |

## EX-10 — You Bore Me

| | |
| --- | --- |
| Hook | `beforeBossOutro` when `form==='vmu'`, opponent `vaudream`, and `settled===null`. That fires **before** `finishMatch`, when the player has won and the VMU outro (`vmu-shield`, `vmu-black-hole`) is about to start. It is not the congratulations slate. The slate is `showResult` → `endingDialogue`. |
| Files | `src/vmuAfterCutscene.ts`. Stills `public/story/vmu-after/01-the-silence.webp`, `02-the-look.webp`, `03-the-gate.webp`. |
| Art | Wide eclipse threshold, VMU low over the deck. Close-up, half-lidded, scuffed blue casing, gate behind. High angle of the gold floor and the blue rim. |
| Fit | Right door. “Audience with my maker” / “Bore him instead” sends the hero to a person. The plan’s ending is a portal like old code, freed sprotos, a white step, and the Voice still only saying “Find me.” The result line “Ok, enough. I’ll send you to your maker.” is already in `story-v1` finale bout data and the plan keeps it as a **taunt**, not a naming. It can stay in the caption under CS-10’s last panel if Ken wants that exact line. The picture still has no one waiting on the other side. |
| Verdict | **REPLACE.** Brief CS-10. The campaign-clear picture is a separate new still, CS-27, on the congratulations slate. CS-10 stays this hook. Shipped panels are VMU and the gate. Re-art does not add a hand reaching into the slit. CS-27 is the freed enemies looking at empty white, with no one stepping in. |

**Proposed text replacement**

| Panel | Current | Replacement | Reason |
| --- | --- | --- | --- |
| 01-the-silence | I’m tired. You bore me. | I’m tired. | His mood can stay. “You bore me” can stay with it if Ken likes the old line. Neither needs a maker. |
| 02-the-look | You wanted an audience with my maker. I’m done being yours. | Door’s open. I already regret it. | Shipped win line. |
| 03-the-gate | Go on. Bore him instead. | Ok, enough. I’ll send you to your maker. | Ken’s locked taunt, caption only. Reason to keep it: the plan says it is a taunt, not a name. Reason a softer line exists if he drops it: “The gate splits. That’s the door.” Do not draw a recipient. |

## In-fight story animations

These are sprite-sheet cinematics on the 1280×720 canvas, `imageSmoothingEnabled = false`, skipped with `storyAnimation.skip()`, timed from `src/storyAnimationManifest.json` at 60 Hz. They are not stills and they have no dialogue. **KEEP** all of them. New stills sit beside them and must match their silhouettes. Do not redraw them as cutscene panels.

| Clip plan | When | Sheets | What it shows |
| --- | --- | --- | --- |
| Nick | Story bout vs `nick`. Intro `nick-juicy` (48 frames, 16 fps, cells 896×288). Boss `nick-mount`. Outro `nick-flight`. Form `dragon`. | `public/story-animations/` via the manifest | Nick and Juicy intro, then Nick mounts a dragon and flies. |
| Juicy | Boss form `juicy` on `juicy-robot`. `replaceDefeat`. | same | Juicy’s spectacle shell. The mind is still Juicy. |
| Artchick | `art-fusion` then `mega-woman-growth`. Form `art`. | same | She joins a flash and grows. Fusion holds the approach longer in code. |
| Morelight | `morelight-smoke` (giant), then mecha `morelight-shrink` + `morelight-mecha`, outro ejection, wizard, exit. | same | Smoke, a blue-gold suit, pilot about the size of his normal sprite, then he leaves in his own body. |
| VMU | Outro `vmu-shield`, `vmu-black-hole`. `portalPull()` after `pullFrame`. | same | Shield, then a black hole that pulls the winner. No face in the pull. |

`createStoryAnimation` is `src/storyAnimation.ts`. `storyAnimationPlan` returns an empty plan outside story mode.

## Cards, slates, and other story UI

These are text on UI, not illustrations. **KEEP** the systems. New stills do not replace the versus card or the countdown. Where a slate is the only picture of a story beat, a new still is proposed beside it and marked NEW in the implementation map.

| Id | What | Where | Art | Verdict |
| --- | --- | --- | --- | --- |
| EX-MAP | Campaign map | `mountCampaignMap` in `src/campaignMap.ts`. Image `public/story/campaign-map-250.webp`. Title from `CAMPAIGN_MAP_TITLE`: “The road to Verse Gate.” | One pixel world map. Gold trail `#f9d987`. | **KEEP.** Do not redraw it in this set. |
| EX-VERSUS | Versus card | `createVersusScreen` in `src/versusScreen.ts`. Full screen, portraits from `portraitLarge`, quote from `story.versusLine` → `versusQuote`. Player presses Enter. No timer. | UI frame, mystic border, portraits. Not a stage still. | **KEEP.** |
| EX-COUNT | 3, 2, 1, FIGHT | `src/fightCountdown.ts`. 180 frames plus 36. Combat starts on FIGHT. | Gold Pixelify numerals on a veil. | **KEEP.** Numerals stay in UI. They are never baked into story art. |
| EX-SLATE | Chapter slate | `scene()` in `src/storyMode.ts` when `openingFor` is empty. Dashed `.story-slate`, stage accent, lines from `arrivalDialogue` / `clearDialogue` / `resultDialogue`. | No picture. Copy says the route in system text on the world select. | **KEEP** the slate as the fallback. New stills CS-11, CS-12, CS-14, CS-16, CS-18, CS-21 play in this slot when that stage is entered. |
| EX-RESULT | Win / lose / draw slate | `showResult`. Finale win uses `endingDialogue` and `CAMPAIGN_WIN_TITLE` (“Congratulations! You beat Sproto Arena!”). | No picture. | **KEEP** the words. CS-27 is the new still behind that win. |
| EX-PREVIEW | Encounter preview | `encounterPreview`. Also the screen `openingCutscene` lands on if launch needs another try. | Lines only. | **KEEP.** |
| EX-BARK | In-fight bark | `.story-bark` in `src/storyCutscene.css`. Bottom center, gold border `#f5cf6a`, fill `#10131fcc`. | UI chip. | **KEEP.** |
| EX-VIEWER | Cutscene viewer | Button on the story map. Gallery of the ten scripts. | Thumb of panel 1. | **KEEP.** New stills join this list only when a later PR registers them. |
| EX-MENU | One-liners | `menuLine` for journey, free-play, cpu, practice, versus, god-mode, return-hub. Seen-flags in `sproto-arena-story-v4`. | No scene. | **KEEP.** Not cutscenes. |
| EX-HUB | Belt and Error 333 | `src/hub/config.ts` `BELT_OPPONENT = 'zephyr'`. `src/main.ts` sets `storyWorld` to 1 only on that win. `planFighterWin` in `src/hub/report.ts` sends `fighter.story_level_complete`. Dialogue beat `hub:sproto1870` is Error 333, hub only. | No picture. | **KEEP** the wires. The belt is a prop in CS-24, because the live trigger is Halloween’s win (Hatchery encounter 223), not the trenches clear slate. The trenches clear slate still speaks the belt in dialogue data. That mismatch is noted on CS-24. Error 333 stays a hub line, not a still: drawing “all four” risks a maker rumor with a face. |

## What this audit changes in the new set

- Ten panel scenes are replaced in place. Their briefs use the same hooks and say REPLACE.
- Verse arrival is panel 1 of CS-05, because EX-05 already occupies that entrance.
- Congratulations art is new (CS-27), because EX-10 plays earlier, inside the VMU outro.
- Region stills that have only a slate today are NEW.
- Animations, map, versus, countdown, and barks stay.
