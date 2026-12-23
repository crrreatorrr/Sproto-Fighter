# Fighter-art loading: measurements

Measured with `scripts/perf-baseline.mjs` on 4 November 2026, headless Chromium
(software rendering) on a Linux container, network throttled to 20 Mbit/s with
40 ms latency, fresh cache. Same eight rival picks in both builds. Raw output:
[before.json](before.json), [after.json](after.json).

| Step | Before (main 322e333a) | After |
|---|---|---|
| Boot: page load until START FIGHT is ready | 31.9 s | 5.4 s |
| Browse: 8 rival picks 150 ms apart, until ready | 80.8 s, 16.8 MB | 2.2 s, 1.4 MB |
| Settle: re-pick the default rival, wait 2 s | 18.8 s (earlier loads still running) | 2.1 s (the wait itself) |
| Start: press START FIGHT until the fight shows | 0.79 s | 0.82 s |
| Decoded fighter art held afterwards | about 359 MB, 14 bodies (estimated) | 23 MB, 4 bodies (game counter) |

Both builds download the same 11 MB at boot. The boot difference is processing:
the old loader cut each body's sheet into 100-170 separate full-size bitmaps,
the new one decodes one trimmed sheet per body. Absolute times on real hardware
with GPU rendering will be lower for both; the comparison is like for like.

"Before" memory is estimated as 256 x 256 x 4 bytes per frame of every body the
old build fetched (it kept up to 16), which is how that loader stored frames.

## What changed

- **Trimmed sprite sheets** (`scripts/build-sheets.py`). Each frame keeps only its
  visible pixels plus 4 transparent pixels; cells record where the rectangle sat
  in the frame. All 248 bodies decode to 1,588 MB instead of 6,488 MB (24%).
  Median body 6.6 MB, largest 16 MB. Frame metadata (anchors, bounds, hulls,
  throw contact points) is untouched, and gameplay never reads art.
- **One decoded bitmap per body**, drawn by region, instead of one bitmap per frame.
- **Selection menu** loads each pick's standing pose only (one ~20 KB image);
  full bodies load after a pick has settled for 300 ms, and only for the latest pick.
- **Cache**: the bodies of the match in play are pinned; others are released
  (bitmaps closed) past 16 bodies or 160 MB (8 or 56 MB on a device short of
  memory since 2026-12-23, below).
- `?atlas=frames` ignores sheets and loads each frame PNG, for field debugging.

## How it is verified

- `build-sheets.py --verify`: every one of the 25,502 frames is byte-identical
  inside its trimmed rectangle and fully transparent outside it; every body file
  equals the source manifest apart from `sheet`.
- `scripts/sheet-render-qa.mjs`: renders the sheets and the frame PNGs in Chromium
  and compares every pixel: all frames of a body at four transforms (including
  the smallest in-game scale, rotation and the defeat break-apart), menu poses,
  and 300 frames of CPU matches. With `--all` (every body, 1,302 images,
  862 million drawn pixels): 99.64% identical, 0.36% nearest-pixel sampling ties,
  0 wrong. A planted one-pixel offset fails it on every image.
- `scripts/fighter-budget-qa.mjs` blocks a body over 176 frames or about 16 MB
  trimmed, or a portrait over budget; the packer blocks a sheet over 20 MB.
- `tests/sim-isolation.test.ts` keeps the sim and netcode from importing art.

## Not done

Replacing the hit-flash `brightness()` filter with an additive second draw was
about twice as fast, but in Chromium a sheet region drawn with `lighter`
samples differently from a whole PNG, so it changed flash pixels.
`sheet-render-qa` caught it and the filter stays, except on Low graphics and in
browsers without canvas filters, where the additive draw is used since 2026-12-23.

## 2026-12-23: what a phone downloads and decodes

Measured with `scripts/boot-payload.mjs`: headless Chromium on a Mac, a release
build of each version from a local server, empty cache, no throttling. The phone is
emulated (844x390, touch, memory hidden as on an iPhone). Megabytes are transfer
sizes without gzip, so a real host sends less script. Load times were not compared,
because the Mac was busy. "Before" is main at f409fd81.

| Phone | Before | After |
|---|---|---|
| Until START FIGHT is ready | 13.7 MB, 309 files | 5.8 MB, 180 files |
| Until the network is quiet, nothing pressed | 13.8 MB | 11.3 MB (5.8 MB with data saving) |
| Quiet again after the first tap | 13.8 MB | 11.3 MB (8.9 MB with data saving) |
| Added by the first fight, default picks | 11.2 MB | 7.4 MB (9.8 MB with data saving) |
| Added by the first fight, story encounter 1 | 21.4 MB | 17.8 MB |
| Sound decoded by then, default picks | 213 MB | 71 MB, 49 MB still held in the fight |
| Fighter art held in that fight | 24 MB, 4 bodies | the same |

With 4 GB reported (`--memory 4`) the old build already streamed its music. There
the menu needs 5.8 MB instead of 13.7 MB, and menu plus fight 18.7 MB instead of
about 19.4 MB.

Desktop control run: 14.1 MB until ready in both builds, and the first fight adds
10.8 MB instead of 11.2 MB. Sound and art decoded are the same.

The fight rows need care: a streamed song is counted only as far as the browser had
read it when the network went quiet (3.2 MB of 8.8 MB). A long fight still
downloads all of it, but never decodes it whole.

What changed:

- **Menu first.** A phone or tablet, or any device with data saving on, needs only
  the standing poses for the menu. Sounds follow, then the player's own fighter; the
  rival loads with the fight. With data saving on, sounds wait for the first tap and
  both fighters for the fight.
- **Music** streams on phones, on devices short of memory and with data saving. The
  menu theme's decoded copy is dropped during a fight there.
- **Power sprites** load per projectile, on every device (0.44 MB instead of
  0.87 MB for the default picks).
- **Smaller caches** on a device short of memory: 8 bodies or 56 MB, 2 stage
  backgrounds and 2 story sceneries. Sceneries are kept at the 1280x720 they are
  drawn at (3.7 MB instead of 16.3 MB each, calculated from their size). The bodies
  on screen stay until the next match is drawn.

Still large:

- `story/campaign-map-250.webp` is 4.1 MB and 33 MB decoded (calculated), the
  largest file before the first story fight. A smaller copy for phones would help most.
- Menu frames and backdrop 1.6 MB, stage previews 1.5 MB, portraits 1.2 MB.
- Story bosses: the Vela chain's sheets decode to about 219 MB (calculated).

Not measured: a real phone. That leaves Safari's own memory limit, starting
streamed music from a tap on iOS, and load times on a mobile network.

How the builds were made: public files were linked, not copied, and only the nine
bodies these visits load were packed into sheets, with the functions of
`scripts/build-sheets.py`. To repeat on a full release build:

```bash
node scripts/boot-payload.mjs dist --phone            # also --story, --save-data, --memory 4
node scripts/boot-payload.mjs https://example.com/ --phone
```
