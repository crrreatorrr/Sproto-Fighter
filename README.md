# Sproto Arena

A TypeScript / Canvas 2D fighting game with **255 installed fighters**,
CPU/practice opponents, local versus, [online duels](#online-play), **121 selectable arenas**
and a campaign that grows with the installed roster. No game engine. Everything except online
play and hub rewards works without the hub.

**Satoshi Sprototo, Xalt and Poto Cai Cai** are campaign opponents with 104 drawings each, including custom entrance8, mouth-spit8 and death16 sequences. Defeat each in the Bar chapter (encounters 196 to 198) to recruit them for play. [Animation and combat QA](docs/LATE-NAMED-NOV02-QA.md).

**Three new Ranch maps:** Dawn Orchard, Stormwind Mill and Moonlit Creek Crossing are selectable under The Ranch and appear in its story chapter. The Ranch now has 13 stage choices. Artwork and prompts: `art/ranch-nov02/`.

## Play locally

Requires Node.js 22+. On macOS you can double-click **Play Sproto Arena.command**;
otherwise, from the repository folder:

```sh
npm ci # first time, or after dependencies change
npm run dev -- --port 5173 --strictPort
```

Open **http://127.0.0.1:5173/** and keep the server terminal open. If the
Metaverse Hub dev server already uses 5173 on your machine, pick another port
(for example `--port 5200`). Saves belong to the browser origin, so each port
keeps its own progression. This is not a hosted website.

The full repository is several GB, mostly authoring art and QA history under
`art/` and `docs/evidence/`. To play or run the checks you only need a partial
clone; see `.github/ci-checkout-paths.txt` for the three commands.

## Campaign and testing

**Story worlds** opens the expanded illustrated world, fully fitted on first
open. Select a rival or region for detail; **Fit map** restores the overview.
The route grows from actual registered fighters, without inventing opponents.
High Sproto starts the campaign; Fat Head Dave is also available. Golden Sproto
is a late rival. Every story win, including a God Mode win, recruits the defeated
fighter and opens the next encounter. Locked fighters can be previewed but
cannot be P1 until recruited; CPU rival selection is unrestricted.

The first rival plays at CPU skill 2 and the regular fights rise to 3.83. Each
chapter's closing fight and every gauntlet has its own calibrated skill, from 4.0
to 7.0, and the finale plays at 3.95 (`STORY_START_SKILL`, `STORY_ROUTE_END`,
`STORY_BOSS_OFFSETS` and `STORY_FINAL_SKILL` in `src/difficulty.ts`). The higher number
on a closing fight is deliberate: rivals differ in strength at the same skill, so each was
set by measuring. The finale, two bouts in a row, is still the fight the reference bot wins
least (`node scripts/difficulty-curve.mjs --repeats 20`). Every third cleared encounter also recruits one fighter
from far down the route (never from the last two chapters, a gauntlet or a
Relic-only fighter), so the roster opens faster than one fighter per win; that
fighter still has to be beaten to clear their own encounter. On a campaign played in
order that gives 52 bonus recruits, the last with encounter 156. The bonus works back
from the end of chapter 6 while the player works forward, so by then the two have met and
every fighter it can pick has been recruited. The bonus comes
with the win itself, so loading an existing save recruits nobody. The last standard rival of each chapter fights with a 60-second clock under
that chapter's rule (double meter, low gravity, sudden death or reflected
projectiles; chapter 3 keeps standard rules); the transformed bosses keep their
own rules. No CPU rival gets Team Special meter it has not earned: God Mode
fills only P1's meter.

The route runs Trenches → City → Marina → Sproto Ranch → Castle → Bar →
Hatchery → Verse, using the existing approved stage variations. The Hatchery
ends with a sequential Artdude → Artchick encounter; the Verse holds Nick →
Juicy. The final encounter is Morelight → VMU. Each
refills health for its second bout. Losing, restarting, leaving or reloading
restarts that encounter from its first opponent; the first fighter's earned
recruitment is retained. There is no saved halfway checkpoint.

Saves migrate by fighter identity into `sproto-arena-story-v3`, retaining the
original v1/v2 keys, completed encounters, recruits and previously earned God
Mode. Newly installed rivals create new gaps to clear without erasing old wins.
Continue selects the first uncleared encounter, not the number of old wins.

**Settings → Testing → God Mode for testing** is immediately available. It
prevents health loss and refills Team Special charge. Changing it during a
round applies at once, without a restart, and that round then counts as
assisted (no hub rewards); in local versus it waits for the next round. Story wins persist in either mode; free-play wins do not.
Testing mode turns off on reload. Completing the campaign also grants a durable
God Mode selection reward. God Mode does not bypass P1 recruitment locks.

The curated campaign contains exactly **251 distinct rivals across 248 encounters**,
including Artdude → Artchick, Nick → Juicy, and Morelight → VMU as sequential
pairs. The 255 registered fighters include two starters and two additional
Hub-only fighters outside the campaign. Captain Green, Sun God and Pissing Sproto
are guardians in the Marina, Castle and Bar chapters; Sprotel Bitcoin is the final
Bar encounter. StonedAlabamaHuman is the last single-body rival before the Hatchery twins.
Defeating him recruits him. Defeating the guardians advances the story while their player
selection still requires the matching Hub Relic. Existing earned recruits, wins,
and God Mode rewards remain valid.
The fixed campaign order is independent of menu registration order.

The expanded 3840 × 2160 Higgsfield map uses the existing world as its reference.
All 248 encounter markers follow newly traced roads across the same eight regions;
region shortcuts and “Find next fight” zoom to readable detail. Original map
assets are retained. Boss animation sequences and the Nick/Juicy pre-fight scene
remain in their established order.

The non-story selector groups all **121 installed backgrounds** into eight zones,
including every approved story panorama and 48 new Higgsfield variations (six per zone). Story encounter previews offer a scenery chooser; the default follows contiguous regional scenery blocks. Choices are session-only and leave opponent order, combat rules and saves unchanged. Ranch has its original arena plus 12
variations, among them the lantern-lit barn, green paddock and dusty farmhouse yard. Story scenery advances
between sequential boss bouts while preserving their order and saves. The current
route uses 102 of 112 story locations. The other 10 are Verse scenes, which that
chapter's two encounters do not reach by default. The Hatchery chapter has 29 encounters.

See the [stage catalogue checkpoint](docs/STAGE-CATALOGUE-20261102.md) for exact
counts, file mappings, checks and browser-verification limits.

See [campaign expansion and browser QA](docs/CAMPAIGN-EXPANSION-UPDATE.md) for
exact coverage, isolated preview commands and pending integration work.

## Match introductions

Every fight opens with both fighters' original profile pictures and names,
including twins and each bout of the sequential story bosses. The versus preview
waits for Enter, the Continue button or gamepad A. Space and gamepad Start do not dismiss it.
A **3, 2, 1, FIGHT!** countdown follows. Entrances play during the countdown;
combat starts on FIGHT. Escape pauses either introduction. Rounds have no
time limit, except the 60-second clock in **Best of 3** and in the story fights
that carry a chapter rule.

## Controls

| Action | Keyboard | Controller (standard mapping) | Touch |
| --- | --- | --- | --- |
| Move / hold away to block | A / D | Left stick / D-pad | Pad, left thumb |
| Dash (toward: forward dash, away: back dash; keep holding forward to run) | Double-tap A or D | Double-tap the stick or D-pad left / right | Double-tap the pad's left or right, or **Dash** |
| Jump / crouch | W / S | Up / down | Pad up / down |
| Light / medium / finisher | J / K / L | X / Y / B | **Light** / **Medium** / **Finisher** |
| Launcher | U | A | **Launcher** |
| Ranged power | I | RB | **Ranged** |
| Grab | O | LB | **Grab** |
| Team Special | P | RT | **Special** (lit when the meter is full) |
| Block (guards without walking; add crouch for lows) | Left Shift | LT | **Block** |
| Dash button (optional, unbound by default) | — | — | **Dash** |
| Pause / resume | Escape | Start (either controller in local versus) | Pause button at the top |
| Send feedback | N twice | **Send feedback** in the pause menu | **Send feedback** in the pause menu |

| Menus | Keyboard | Controller |
| --- | --- | --- |
| Move focus | Arrow keys or W A S D (Tab also works) | D-pad or left stick (holding repeats) |
| Confirm | Enter or Space | A |
| Back / close | Escape | B |
| Fighter select: jump to Start Fight / switch P1 and rival tabs | — | Start / X |
| Partner picker: continue | Enter on Continue | Start |

The controller layout follows four-button tag fighters: Light → Medium →
Finisher rolls clockwise over X → Y → B so a chain is one thumb sweep, and the
Launcher sits on A like those games' launcher button. The left index finger
blocks on LT while the right thumb keeps attacking, and dashing is a double-tap
of a direction (within 15 frames, about a quarter second), so dash cancels never take
the thumb off the face buttons. Settings can still map a Dash button. Ranged power and Grab are the bumpers and the
Team Special is RT. Movement is the stick or D-pad (radial deadzone 0.2).

**Touch.** On a phone or tablet the fight shows a movement pad under one thumb and the
buttons above under the other, in the controller's diamond (Light left, Medium top,
Finisher right, Launcher bottom). Any number of fingers work at once, so every move
that needs two inputs is pad plus button: pad down + Light for the low jab, pad
up-forward + Medium for the diagonal strike, pad + Grab for a directional throw, pad
down + Block for a low guard. A thumb can slide from one attack to the next to chain;
Block and Dash stay with their finger until it lifts. In a story-boss form the same
buttons read Beam, Ball, Shield and Jump. A pause, a round change, a cancelled
touch, a lost window or a turned phone lets go of everything; losing the window
also pauses a local round, turning the phone does not. *Controller settings → Touch
controls* sets when they show (automatic: while touch is the last input used), their
size and opacity, and a left-handed mirror, saved under `sproto-arena-touch`. The pad
turns clearer while the player's own fighter stands behind it. On a
phone or tablet the pause button stays whatever else is in use, and the bar under the
picture never shows its Pause and Restart there: both are in the pause menu, out of a
thumb's reach.

**Touch in local versus.** The controls play player 1 only, and player 2's keys or
controller never hide them. On a phone or tablet with touch controls on, a lone
controller is player 2's from the start. On a computer with a touch screen it is
player 1's until a finger (not a mouse) uses a fight control. After that nothing changes hands during
a match, through pauses, Rematch and Restart. With two controllers the first is player
1's and the second player 2's; one that joins later goes to the player without one, and
a player whose controller drops out gets their own side back with it.
The versus card and the pause menu say whose the controller is, on a button that
changes it. That choice stays for later matches until the page is reloaded or a
different number of controllers is connected (`src/padOwner.ts`).

The controls sit inside the notch and home-bar insets, beside the picture in landscape and
under it in portrait. There the words in the picture are drawn larger
(`UPRIGHT_SMALLEST_TEXT` in `src/render.ts`). `src/touchInput.ts` turns fingers into action bits (no DOM),
`src/touchControls.ts` draws them, and `stepTo` in `src/main.ts` adds them to the
keyboard and controller mask, so the simulation and its hashes never see touch.

**Graphics.** *Settings → Graphics* draws the same 1280 × 720 scene on a full
(High), 960 × 540 (Balanced) or 640 × 360 (Low, with a cheaper hit flash) canvas. Automatic is
High on every computer, Balanced on phones and tablets and Low on very weak ones,
and on a touch device it steps down once more if a fight stays slow
(`src/graphics.ts`, `src/deviceProfile.ts`). It is presentation only.

**Full window and menus.** The game fills the browser window and the page never
scrolls: the fighter select is two panels (stage, rules and preview on the left;
the roster scrolls on its own on the right), dialogs scroll inside themselves,
and a fight hides the page header so the 1280 × 720 canvas scales to the
window (letterboxed, never stretched or cropped). Every menu also offers
**Main menu** (the fighter select; leaving a live online match still asks
first), **Sign in** (while no hub account is playing: to the hub's sign-in and
back; a guest of the hub reads **Create account**), **Return to hub** (the hub session's exit, or the hub page when the game
was opened on its own), **Controller settings** and **Full screen** (browser
full screen, shown where the browser allows it; Escape or F11 leaves it, and an
Escape that leaves full screen does nothing else, except pausing a running
round). The pause and result menu has **Resume** (or the result's own action),
**Restart**, **Main menu**, **Story worlds**, **Settings**, **Controller
settings**, **Full screen**, **Send feedback**, **Sign in** and **Return to
hub**; the fighter select reaches the header (Story worlds, Settings, Controller
settings, Items during a hub visit, Full screen, Sign in, Return to hub) by
moving up past Random Stage.
Settings, Story worlds and the partner select carry the same options. Layout:
`src/fullscreen.css`; full screen: `src/fullscreen.ts`.
Fight-screen prompts follow the device you used last. On the keyboard, player 1
stays on W A S D with the attacks under the right hand; the arrow keys belong to
player 2 in local versus (the story-boss forms and menus accept both).

**N twice: send feedback.** Pressing N twice (within 400 ms) freezes a local
match and opens a small feedback window with a screenshot from just before it;
closing it (Esc) puts the game back exactly where it was — fighting, paused or in a
menu. Online matches cannot pause, so there the match keeps running behind the
window. Notes go to the hub, so the window only sends when the game was opened
from the hub while signed in; standalone play shows a one-line message instead.
N cannot be bound to an action. The adapter is `src/feedback.ts`.

Phone layout is `src/phone.css`; `src/pageGuards.ts` stops accidental pinch zoom,
long-press menus and a half-scrolled page on touch devices only.

Plug in a controller at any time; the browser shows it after its first press.
Buttons held while a controller appears (such as the A that entered the game
from the hub) are ignored until released. Unplugging a player's controller
mid-round pauses the round. The first controller is player 1 and drives the
menus, the second is player 2; a player who reconnects keeps their side.

In a transformed story-boss form the fight controls carry over: Light or
Ranged fires the beam, Medium throws the ball, Finisher or Block raises the shield,
Launcher (or up) jumps and a double-tap of left or right dashes. Auto-fire alone
does not clear a form before its attacks do (about a minute against roughly 15
seconds): the beam and ball do most of the damage, and its volleys have to be
dodged or shielded. The original boss keys still work: C beam, V ball, X
or Shift shield, R retry, and the arrow keys also move.

**Local versus:** choose *Local versus · Second player* as the rival behavior,
then pick player 2's fighter on the rival tab. Player 2 uses the arrow keys,
`,` `.` `/` (light, medium, finisher), `;` (launcher), `'` (ranged), `[`
(grab), `]` (Team Special) and Right Shift (block), double-tapping the arrows to dash, or a second
controller. The first controller is player 1's and drives the menus; on a touch screen
that can differ (see *Touch in local versus*). Local versus never earns hub rewards
and has no God Mode.

**Controller settings** (from any menu, or Settings) has a tab for each player, with separate keyboard and
controller mappings. A key can belong to only one action across both players:
binding a key the other player uses swaps it. A player's controller buttons
are remapped from that player's own controller, or from the only one connected;
Start cancels a controller remap. It also sets the left-stick dead zone (5–60 %, default 20 %, both
players and the menus; the default reads the stick exactly as before), lists
every fixed key and button (pause, feedback, menu keys, story-boss keys), and
has Back and Restore defaults. The game has no controller vibration, so there
is no vibration switch. Mappings and the dead zone save in the browser under
`sproto-arena-controls` (`src/controlsStorage.ts`), and a saved mapping is kept
as it is when the defaults change. Remapping happens in the input layer: the
simulation still only receives action bits. The online multiplayer plan is in [docs/MULTIPLAYER-PLAN.md](docs/MULTIPLAYER-PLAN.md). W jumps once per press. W+J gives a rising strike;
W+forward+K gives a diagonal strike. S+J/K gives low attacks, S+L sweeps, and
S+K/L in the air dives. O plus forward/back/W/S selects a directional throw.
Three damaging hits ending in a finisher earn one pip when the combo ends;
three pips enable the Team Special. Blocks and misses grant no charge.

Try J → K → L close to a standing dummy, or U → W → J → K → L for an air route.
Attacks buffer for 8 simulation frames, with hit/block cancels and bounded
juggles. Organic spit travels horizontally even when crouching or airborne.
Yannix emits a horizontal forehead mind beam. Other projectiles retain their
own trajectories.

Gameplay changes are being evaluated in staged drafts described in
[the gameplay plan](docs/GAMEPLAY-PLAN-20261105.md) and [measurement notes](docs/balance/README.md).
Free fights have Easy, Normal, Hard and Expert CPU choices (Normal by default).
Story difficulty follows the actual 248-encounter route and offers an optional
easier retry after three losses on an encounter.

The fighter select's **Rules** choice switches CPU and local versus fights between
Classic (one untimed round) and **Best of 3**: best of three round wins (a
drawn round scores for nobody, and a second drawn round ends the match on the
rounds already won), a 60-second combat clock, counter-hits, defense meter and just-defend. **Rival
behavior** also offers the **Tutorial** (six guided lessons on the practice dummy:
move and block, chain to a finisher, throw and tech, dash cancel, jump cancel and
quick rise, Team Special) and **Training** (exact collision rectangles,
input/advantage readouts and route recording on a standing dummy). Pausing lists
the current fighter's moves with your bindings. `/?matchDepth` and `/?training`
still switch these on by URL. Online play stays on classic rules.
[Options and validation limits](docs/MATCH-DEPTH-EXPERIMENT.md).

Sound is Web Audio (`src/audio.ts`). The main menu, character select, options
and the other front-end menus share one recorded loop
(`public/audio/music/menu_theme_loop.mp3`, 30 bars at 125 BPM). Every menu
press plays `public/audio/sfx/ui_select.mp3`. Trenches, the City, the Yacht,
the Castle, the Verse, the Bar, the Ranch and the Hatchery each play a recorded fight theme
on every level in that zone, in Story and in Level Select. The theme fades in
when the fight starts and fades out when it ends or the player leaves. The pause
menu lists those songs by zone name. A pick keeps playing through a retry, the
next bout and the next rival on that stage and zone, and the zone's own song
returns when the stage or zone changes. Loop
points trim MP3 encoder padding: the menu wraps at 57.6 seconds, Trenches at
360 seconds (192 bars at 128 BPM), the City, the Marina, the Ranch, the Castle,
the Verse and the Hatchery at 368.64 seconds (192 bars at 125 BPM), and the Bar
at 307.2 seconds (160 bars at 125 BPM).
The yacht master is about 0.4 dB quieter, so that theme plays a little hotter.
The Hatchery master is about 0.5 dB louder, so that theme plays a little quieter.
Combat effects are recorded clips in `public/audio/sfx/combat/`: one file per
attack, so a swing and its impact play once, and a fighter with their own
team-special recording uses it. Win, lose, round start and the story music stay
synthesised. Stages without a recorded theme keep the synthesised fight loop.
Playback starts after the first key, click or button press. Settings has master,
effects and music volume. Only the menu theme, the click and the shared combat
clips download at boot; a stage's theme downloads with its match's art, and a
fighter's own Team Special recording when the fighter is picked (the shared
clip plays until it arrives).

The CPU guards a projectile in place and walks in between shots, punishes a move
it has guarded twice in three seconds, holds guard as it gets up, and stop-hits a
rival who walks in swinging. A rival who repeats lows is guarded low and punished
more with each one at every difficulty, and a rival who only guards is walked
down and thrown instead of chipped from range (after four guarded attacks; ten at Easy). `tests/cpu-exploits.test.ts` keeps three scripted
exploits (projectile spam, walk-in mashing, crouch-and-sweep) inside win-rate
bands that must fall as difficulty rises.

## Architecture and verification

- `src/core.ts`: the public entry to the combat simulation. Import from here.
  The simulation itself is in `src/sim/` and has no DOM, clock or randomness:
  `constants.ts` (arena, physics, input bits), `roster.ts` (fighters, kits,
  grips, pair spacing; art installers edit marked blocks here), `data/*.json`
  (generated per-fighter action timing), `types.ts`, `combat.ts` (state,
  throws, damage, move selection), `cpu.ts` and `step.ts` (the fixed 60 Hz
  step, deterministic math and `hashState`). It produces identical results in
  every browser engine; `scripts/determinism-smoke.mjs` checks this.
  `tests/golden-state-hashes.test.ts` (in `npm test`) also replays the same
  scripted scenario and three long seeded CPU-vs-CPU matches and compares
  every `hashState` checkpoint with `tests/fixtures/golden-state-hashes.json`,
  both through `src/core` and through the hub's ES2015 server bundle. A
  refactor that leaves the stored state's shape alone (code renames, moves,
  derived selectors) can prove it did not change the game. The hash is taken
  over the state's JSON, so renaming, adding or reordering state fields
  changes every hash even when behaviour is identical. A deliberate
  behaviour change regenerates it locally with `UPDATE_GOLDENS=1 npx vitest run
  tests/golden-state-hashes.test.ts` (refused when `CI` is set).
- `src/poseAtlas.ts`: complete-body frame playback, paired identities, stable
  formations, camera clearance and event presentation. Paired menu
  normalization does not change fight scale. `pose-atlas.json` is the single
  source of frame data; the dev server and builds also publish it split per
  body under `/fighters/pose-atlas/` so a match loads only its own bodies.
  Loading: the selection menu loads only each pick's standing pose, and the
  full bodies once a pick has settled for 300 ms. Released builds pack each body
  into one sprite sheet with every frame's transparent margin trimmed
  (`scripts/build-sheets.py`), about a quarter of the decoded memory; frame
  metadata is never changed, and `?atlas=frames` loads the individual PNGs
  instead (development and unstripped builds only: release builds, `npm run
  build:release` and the CI artifact, drop the loose frame PNGs and the full
  manifest with `build-sheets.py --strip-frames`, and the menu's standing poses
  come from lossless `dist/fighters/previews/<id>.webp`). The bodies of the
  match being played are pinned; other bodies are
  released past 16 bodies or 160 MB. A phone downloads about 6 MB before START FIGHT
  is ready (standing poses only), 5.5 MB in the background while choosing (sounds, then the
  player's own fighter) and 7 MB for the first free fight, with its music streamed. With data
  saving on, the background part waits until it is needed. On a device short of memory the
  caches are smaller too (8 bodies or 56 MB). See [loading measurements](docs/perf/README.md).
- `src/storyProgress.ts`, `storyMode.ts`, `campaignMap.ts`: saves, progression,
  28 illustrated cutscenes (`storyCutsceneCatalog.ts`) and a map with one marker for
  each of the 248 encounters. `stageVariants.ts` maps approved
  scenes without changing opponent/save identities.
- `src/selectionMenu.ts`, `arcadeSelection.css`: original portraits, stats,
  full-height twin previews, random choices and stage selection.
- `src/teamSpecial.ts`: partner appearances and attack choreography.
- `public/`: local runtime art/fonts; no generation service is needed to play.
  The menu uses small generated WebP copies (`public/portraits/`,
  `public/stages/previews/`) instead of the 1000 px portrait PNGs and full
  stage backgrounds; a fight loads only its own background, from a WebP copy
  (quality 95, original size) next to the PNG original, and story animation
  sheets, menu frames, buttons and power sprites load lossless WebP copies; the
  font is WOFF2. The PNG/TTF originals stay in `public/` for the checks and are
  left out of `dist/` (`DIST_EXCLUDE` in `vite.config.ts`, which also drops
  check-only manifests and story panels no cutscene shows). After adding or changing a portrait, stage, animation
  sheet, menu image or power sprite, run `python3 scripts/build-images.py`
  (needs Pillow, and fontTools with brotli for the font); `portraits-smoke`,
  `stage-previews-smoke` and `media-copies-smoke` catch stale copies.
  `node scripts/dist-content-check.mjs` checks that every fighter and stage
  resolves in a build (`--release` for a stripped one).

### Checks

```sh
npm run check      # TypeScript
npm run test:all   # vitest, then every check under scripts/ in parallel
npm run test:fast  # the same without the four slow roster-wide audits
node scripts/run-all.mjs --part 1/2  # one half of them (CI runs each half on its own machine)
node scripts/run-all.mjs throw duo   # only checks whose name matches; a check that skips itself says SKIP
QA_PORTS=5405,5415 node scripts/run-all.mjs -j 2   # one fixed dev-server port per worker
```

`touch-browser`, `touch-story-browser` and `phone-menus-browser` play and measure the
game on emulated phones with several fingers (`scripts/lib/touch-phone.mjs`),
`online-locked-browser` walks through a duel the hub cancels with `fighter_locked`,
and `account-browser` signs in, answers the question about this device's progress,
puts an item on, lets the hub session end and wins the online title, all against the
SDK's mock hub. `online-room-browser` plays a whole room duel with two pages, and
`party-browser` brings two friends of a party into one, both against a stand-in for
the hub's duels (`tests/fake-duel-hub.ts`).

GitHub Actions runs the typecheck, vitest, the build and every check on each
push to main and each pull request. Two checks guard art loading:
`fighter-budget-qa` fails a body over 176 frames or about 16 MB decoded once
trimmed, or a portrait over budget; `sheet-render-qa` needs a packed `dist/`
(`npm run build && python3 scripts/build-sheets.py dist`) and renders the
sheets against the frame PNGs in Chromium. The older grouped commands (`npm run qa`,
`npm run partners-qa`, `npm run versus-smoke`, ...) still work. Add `?qa` to
the game URL for visible diagnostics (freeze and single-step), and `?autoplay`
to let the CPU play the local side of an online match; both work only on the
dev server (`npm run dev`) and in tests, never in a production build.

The dev server excludes the large static `art/`, `docs/` and `public/` archives
from watching. Reload after installing static assets. Application source still
reloads normally; dependency scanning starts at `index.html`.

Start with [the docs index](docs/README.md), which separates current
references from dated reports. See [the factual handoff](docs/CLAUDE-HANDOFF.md) for integrated branches,
checks and limitations, and [per-pair coverage](docs/PAIRED-QA-COVERAGE.csv).
The latest progression, preview-lock and responsive-map changes are recorded in
[the story/UI update](docs/STORY-UI-UPDATE.md).
Older dated reports and authoring sources are preserved as history.

No physical-controller test, per user instruction: controller support is checked with stubbed `navigator.getGamepads` only. A full manual 100-match
campaign, every frame/matchup, long sessions and systematic cross-browser
performance remain unverified. Online play is tested against a local hub only; it has
not run against a deployed hub or through a TURN server. This
integration adds no purchases, generation calls, remote push or hosting.


## Online play

Pick **Online · Find an opponent** or **Online · Wager 10 Tickets** in the
fighter select. Online play needs a hub session: choose **Sign in** in any menu,
or open the game from the hub's arcade cabinet, which also works for a guest.
Matches use rollback netcode over a direct WebRTC
connection, falling back to the hub relay. The hub runs the same simulation
from both players' inputs and decides the result, so wagers are paid only on
a result the server verified. Tickets have no real-money value.

- Settings → Online sets the input delay (2 frames by default; raise it on
  unstable connections).
- **Online · Play a friend with a code** makes a room and shows a code of six
  characters, or joins one with the friend's code. Both press **Ready**; no Tickets
  are staked. The room survives a reload and a lost connection of up to two
  minutes, the code waits ten minutes for the friend, and afterwards both have two
  minutes to be ready. After the fight **Change fighter** and **Rematch →** keep
  the two together (`src/friendDialog.ts`, `src/net/duelRoom.ts`).
- Two friends of a party who travel from the hub's plaza to this game meet in one
  room by themselves, without a code. The page shows a waiting line with **Play
  alone** until it is in. Whoever started the trip chooses the stage. Both have two
  minutes to be there, then two to be ready; before both were there, and after a
  reload, the page cannot know how much is left and shows no number. Joining does
  not touch the saved campaign, and a fight that has begun is only left after a
  question. A page opened without the hub, a guest, or a hub without parties sees
  none of this and waits for nothing (`src/hub/party.ts`, `src/net/partyEntry.ts`).
- When the party travels on to another game, a card on the next menu or pause says
  so: **Go** leaves through **Return to hub**, which saves first, and **Stay here**
  tells the party. It never opens over a running round (`src/hub/partyCard.ts`).
- With an online mode chosen, the fighter select shows the player's online record;
  it opens the last ten duels (`src/recordDialog.ts`). The hub keeps the record.
  Both appear only when the hub knows them (`src/onlineMenu.ts`).
- **Online · Ranked duel** shows the player's rating and the number of rated duels,
  finds the next player who waits, and says on the card before the fight what a win,
  a draw and a loss are worth. After it come the change and the new rating, or why
  nothing changed. Two players on the same network play without a rating. There is no
  rematch, only **Next opponent**, and no Tickets or title. A guest is asked to sign
  in. The entry appears only when the hub says that ranked is on for this player
  (`src/rankedMenu.ts`, `src/net/ranked.ts`, `src/net/rankedDuel.ts`;
  `scripts/ranked-browser.mjs` plays it against a stand-in hub).
- The status line shows the link (DIRECT or RELAYED), ping and rollback frames.
- Only the five Relic fighters depend on the hub account. When the hub cancels a
  duel because a player has not unlocked their pick (`fighter_locked`), the game
  says whose fighter it was, which Relic unlocks yours, and returns to the fighter
  select. Nothing is staked by then (`src/hub/duelLock.ts`).
- After a match, **Rematch →** pairs you with the same opponent if they choose
  it too.
- The hub gives the title **Duelist** for the first online win of a hub account
  over another one; matches with a guest do not count, and a win by forfeit
  counts only after 30 seconds and with more health left. The game never asks for
  it: after a win, or a match whose result never arrived, it looks 2 and 6
  seconds later what the account owns, and names the title once
  (`src/hub/onlineTitle.ts`). Whoever leaves sooner has the title, without the
  message.
- Online rounds cannot pause. Leaving a live online match forfeits it after a
  browser confirmation that a controller cannot answer. On a controller, wait
  for the result screen, then choose Rematch or press B for fighter select.

Configuration: `VITE_NAKAMA_URL` and `VITE_NAKAMA_SERVER_KEY` as below, and
optionally `VITE_ICE_SERVERS`, a JSON array of `RTCIceServer` (a single object
also works; the default is a public STUN server). Production needs a TURN
server so players behind strict NATs get a direct link instead of the hub relay:

```sh
VITE_ICE_SERVERS='[{"urls":"stun:stun.l.google.com:19302"},{"urls":["turn:turn.example.com:3478?transport=udp","turns:turn.example.com:5349"],"username":"sproto","credential":"<password>"}]'
```

Every entry needs `stun:`/`turn:`/`turns:` urls, and a TURN entry needs string
`username` and `credential`; an invalid entry is dropped with a console
warning, and invalid JSON falls back to STUN (`parseIceServers` in
`src/net/peer.ts`). The value is built into the client, so every player can read
it: use short-lived or restricted TURN credentials.

When both players have loaded the match, each sends READY over the hub's
signaling relay; the round starts once both are ready and the versus card has
shown for 2.5 s, or 6 s after loading if the other side never says so (an
older client), which stays under the hub's 10-second input-stall forfeit.

The server side is the `sproto_duel` match registered by metaverse-hub's
`server/modules/src/main.ts` (`server/modules/src/sproto_duel.ts`); after
changing anything under `src/sim`, run `node scripts/build-sim-bundle.mjs
--out <hub>/server/modules/vendor/sproto-sim.js` so the hub and clients share
one simulation fingerprint. Design and status:
[the multiplayer plan](docs/MULTIPLAYER-PLAN.md).

With a local hub running, these play real online matches:

```sh
NAKAMA_URL=http://127.0.0.1:7350 HUB_DATABASE_URL=postgres://... node scripts/hub-duel-smoke.mjs
NAKAMA_URL=http://127.0.0.1:7350 HUB_DATABASE_URL=postgres://... node scripts/online-browser-smoke.mjs
```

## Metaverse Hub integration

The optional hub adapter uses the vendored `@metaverse/hub-sdk` 0.17.3 (see `vendor/hub-sdk/VENDOR.md`). A hub that never answers no longer holds a visit open: the SDK gives up after 15 seconds, and story progress made meanwhile stays in this browser. Story progress (cleared encounters, recruited fighters, God Mode) belongs to whoever plays: a visit from the hub saves it to that hub account, in this browser and in the account's cloud save, so it loads on any device and never shows up in another account. Play without a hub session keeps its own progress in this browser, and so does progress saved before accounts did. It moves into an account only when the player says so: after signing in, the fighter select asks once whether to add this device's progress. **Add it** brings the story wins and the recruited fighters the account lacks, but not the five Relic fighters or God Mode (that comes with the finished route); **Not mine** is remembered on this browser; **Ask me later** stores nothing, and the next visit asks again. The question opens unasked, so it ignores every button, key and tap for its first half second. Guests are not asked, and this browser's own save never changes. `src/storyProgress.ts` advances progress only through the SDK's `createProgressStore`. When the hub session ends during a visit (its time is up, the player opened another game, or they signed out), the game goes on, and the next menu or result says so and offers **Sign in** (`src/hub/accountPrompts.ts`). A boss win reported after that waits on this device and is sent after the next sign-in. A page that finds out about a sign-out only as it loads says so too: it plays on this browser's own progress and reports nothing.

A linked visit can return to the hub, earn Tickets for defeating a story boss, and earn the Tidebreaker Belt by winning the first story fight (Yannix, encounter 1), including a replay of it. That report sends `world: 1`, the server's Belt rule; it is a fixed wire value, not the chapter. The client reports `fighter.boss_defeated` for the ten bosses the hub lists (`STORY_BOSSES` in `src/hub/config.ts`: the three Relic guardians, Golden Sproto, the art duo, Nick, Juicy, Morelight and VMU); the server pays 20 Tickets once per boss per day and the toast shows what it credited. Ordinary CPU wins report nothing, because the hub has no rule that pays them (its `fighter_win` ceiling is 0). CPU difficulty and first-clear travel as event data for a future per-difficulty rule. Losses, draws, practice and God Mode award no hub rewards: an assisted round reports nothing, so the SDK's `godMode` option is not needed (sending the event with it would still grant the Belt, and a hub without `trust_godmode_tickets` would pay it). God Mode still saves local story progression normally.

Five fighters require Hub Relics for new player recruitment:

| Relic (game) | Unlocks |
| --- | --- |
| Archmage's Crown (Sproto Duel) | Yelnacio Globulous |
| Cone's Tip (NOBU: Saviour Dog) or Breakwater Coin (Sproto Arcade) | Pissing Sproto |
| HPOS10I Core (HPOS10I) | Sun God |
| Genesis Block Shard (The People's Bitcoin) | Captain Green |
| All four Four Lights Relics (Crown, Tip, Core, Shard; the Coin does not count) | Error 333 |

During a hub visit the header has **Items**: the hub's items that count in this game, and everything this game gives,
also what is used elsewhere, such as what comes with the Tidebreaker Belt. An item that fits
the hub's `nameplate` slot for Fighter (the Gavel, the Speed Trail, the Warlock Robe) can be worn there; it is drawn
beside the player's own fighter name, and the title chosen in the plaza stands after the fighter's role. Both are
looks: the simulation never sees them, and an opponent does not either. The hub owns all of it and is asked on every
visit (`src/hub/sharedItems.ts`); without an answer the game starts without them. 18+ items are not listed until the
account has said yes to them in the hub, and what they unlock counts all the same. The drawings are code
(`src/nameplate.ts`), with a plain sign for an item this version does not know.

Every other fighter, including the earlier Relic picks (Halloween 2008, $Bitcoin Obama, Big Swole, Bongraker, Sproto Duo), is recruited in story mode. The mapping is `src/hub/roster.ts`; the story campaign includes three as guardians, while `RELIC_ONLY_RECRUITS` in `src/storyProgress.ts` preserves the same five player recruitment requirements. Locked fighters remain previewable and usable as CPU opponents. A save that already recruited one of the five in an older campaign keeps it.

Rewards are reported by the game client (`src/hub/link.ts`); the server only
caps Tickets per call and per day. A linked player with browser developer
tools could make the same calls without winning a match. Whether that matters
depends on what Tickets and Relics are worth in the hub. If it does, the server
should verify wins, for example by replaying the match's frame-indexed inputs
through `src/core.ts`, which is deterministic.

Configure `VITE_HUB_URL` and `VITE_NAKAMA_SERVER_KEY` for a hub deployment. A build given the key leaves out Nakama's stock `defaultkey`, and fails if a file still holds one of the hub's development credentials; without a key, a build signs in only on localhost. Leave `VITE_NAKAMA_URL` unset (or empty) there: a build then calls Nakama on the page's own origin, which Caddy proxies on `play.<domain>`. Only `vite dev` without it uses `http://127.0.0.1:7350`. The client server key is public configuration; never put backend secrets in Vite variables. Standalone play needs no backend. The relative build base supports the root and `/play/sproto-fighter/`; the integration does not start, migrate or deploy the hub server. Run `npm test` for hub adapter checks.

## Sproto Arcade

Run `npm run dev` and open `/arcade/index.html` to choose between three games.
For offline play, open `public/arcade/index.html` in a browser.
These are early versions of the separate Sproto Arcade game. The build leaves them out of `dist/`.

- **Box Barrage** is the four-boss rush ending with Sproto Sales. Horizontal fire is automatic. Press C for a tracking missile (2-second cooldown) and V for a tracking bomb (3-second cooldown). Colored boxes mark projectiles and rising floor hazards.
- **The Long Way Home** is the original 99-backdrop run-and-gun campaign.
- **Tidebreak Marina** is an endless pier run with a checkpoint each lap.
