# Vendored @metaverse/hub-sdk

- repo: https://github.com/crrreatorrr/metaverse-hub
- branch: main
- sha: b67ac08
- package: packages/hub-sdk @ 0.16.1
- built with: `node scripts/vendor-sdk.mjs`
- iife: dist/hub-sdk.iife.js (global HubSDK; classic script, not a CDN import)
- iife sha256: 20816f2b4334afbe63f46001575270cd7f8ce20c89f5bd84369d98b6343fe9d2
- source src/createHubSdk.ts: 1ef46a916adc7d0f1f3d931096ed38c67e5aa58b29ffcbde07d419c15532d008
- source src/entry/core.ts: 5e2eb6a22940fa7b08d5140b737fc56149c553eaacd2589ce4a1a140e2b69ee9
- source src/entry/feedback.ts: 583017abb73c657612457bed30032456d56889117feb0b88ef0fcdcac6d163b0
- source src/entry/mock.ts: 5fd227082dbd49d8fca1aed953f716668960c65ac42ac3ae0a6ebb170f2c494e
- source src/entry/pb-shop.ts: e385a2de897bb5551104728df0bd78680f854b3e0af8fd872f9d99608a2f8f5d
- source src/entry/progress.ts: c56d8661876320cda53d91809be0c0bcf12a9abc9aa15f137ebe64abfea2b9a9
- source src/entry/realtime.ts: 742a6b0d9cc7fe3e925b969f9a7bba11cf5b5e97b6f95e1376a48230b3b1ce78
- source src/env.ts: cd559713b22b8a5659d5f96b0dfbf7ad1d6c1b5cd30d57d0d3dc6b78e256ea4f
- source src/errors.ts: 8561014ae22d55d7a076d543805ce8cfee921aca8ab4fe0dcb36a8bc4885fd57
- source src/events.ts: a5553a48955390e8bece80e71d8f5d9429c71dbedb5784b9cf21130ff5669a1c
- source src/feedback.ts: 58382fd951381849d244d98a0c4f85dd9e9dbeedaa4fee73c7383bb130403c50
- source src/index.ts: 724cb5fa2edc0ad45a91ac44421e8442c6c7d50a76c6886d120af24fc00a9030
- source src/live.ts: 34df8e07e4ece2d7b565eaaffe0c8ffd04bef541b22037ee18e745f2e60a3813
- source src/nakama.ts: 7acbdf376c1af2dbb211529f1bc5957f61fd3286e29a0fdb82ef5030f46a4e12
- source src/pageShot.ts: 8e562aa07991d5b716d9f83aa2f659dbd43782b5b6e063d411895f52dfc84af9
- source src/pbShop.ts: 3bbeff5bcf3b6e2c724409eadce9907432e1e52b02988938ff5e6f2ebdfe0faf
- source src/progress.ts: d2806b4bdeb2044639ec8a163e791470d6f990a77b0c1387f4e46398f4473b98
- source src/realtime/chatRules.ts: 26913facb5c4c28c0a3529a4ecb6a3a50fadfe067736c74fb571184a9aa81b0e
- source src/realtime/client.ts: 879dca412b6ae848a1d7d07094408e954310cfce04d692afba14f5a83a993b5a
- source src/realtime/friends.ts: d2b309fca509ab6e46def7d4be20e470d7d932f6eacef63287ce7697225f86ef
- source src/realtime/mock.ts: e476f22d8c78c0b1e0dc5cb0e7fc553bfd3534dd22d45920aeb903c8dfa049a7
- source src/realtime/protocol.ts: 9f25c52103c82110eb518043395fed92a71f5c713f70c6e7369072ce988ea14e
- source src/realtime/types.ts: 6f046e3f278bdf9eb5c489b75eae75c4651af965dbc2ba2bbc57861e8f061aef
- source src/save.ts: a42acd5274896cc6e4eb4a6324e61f8f1b82befd2fa6f0ba93345dc7d7c5db20
- source src/storage.ts: b7166f7c52bf726a24fdedfe712b869099bce10056344dd8a28f989f93904003
- source src/third_party/modern-screenshot.d.ts: 22372ef230b98655ee2597c8c741d75e397405f22dbb5c2f45521e6fe9950056
- source src/third_party/modern-screenshot.js: c1d44ba7cf8a296754c7013a12c79266235550b0564d17487a76e006f8472721
- source src/ticket.ts: 128e8025aced3a644f717350c0bac413a28c979c4e38754db3d0093a59ce0a6f
- source src/types.ts: d4fe03ccc789d5066f87ccef23aa2350a2a124f18e7b147ce620dd396dc72095

`src/` holds the SDK source from that same hub commit (`b67ac08`, metaverse-hub #257).
`scripts/vendor-sdk.mjs` does not copy it: copy `packages/hub-sdk/src/` and
`packages/hub-sdk/scripts/copy-third-party.mjs` by hand from the commit named above, then
`npm run build:hub-sdk` must leave `dist/` unchanged. The version notes below are history.

0.12.0 was backward compatible: every Nakama HTTP call gives up after `requestTimeoutMs` (default 15000 ms) with a
retryable `HubSdkError` code `timeout`, so `init` on a hung hub now rejects (with a portal
ticket) or resolves on the cached session after one timeout instead of waiting forever; this game
then settles who owns the held story progress (`src/main.ts`, `connectHub`). A `too_soon` refusal
and a timed-out write stay in the outbox, and `bossReportFailure` in `src/hub/link.ts` says so.
`earnTickets` without a session answers `{ ok: false, reason: 'no_session' }`; `earnTickets` and
`reportEvent` take `{ godMode: true }`; `HubSdkError.details`/`retryable`/`retryAt`;
`MatchHandle.send` returns a boolean and realtime reconnects can be capped. This game sends no
`godMode` flag: God Mode and assisted rounds still report nothing (see the README's hub notes),
it calls no `earnTickets`, and its online duels use nakama-js directly, not the SDK's realtime
client. 0.10.0 and 0.11.0 only added game ids. 0.9.0 was backward compatible: the live `reportEvent` returns
`granted_items`, unknown Relic ids land in `otherRelics` / `grantedOther` instead of being
dropped, `writeSave(data, { keepalive: true })` and `ProgressStore.flushKeepalive()` let a save
outlive the page, the `hub-outbox` IndexedDB is opened once per page, and lean sub-path entries
(`/core`, `/realtime`, `/mock`, `/feedback`, `/progress`, `/pb-shop`, in `src/entry/`) sit beside
the unchanged root entry. This game still imports the root entry, and calls `flushKeepalive()`
before the hub exit and on `pagehide` (`src/accountProgress.ts`). 0.8.0 adds
`createProgressStore` (story progress per hub account, synced through the cloud save) and raises the
cloud save limit to 16384 bytes. 0.7.2's feedback screenshot draws the page's HTML (menus,
HUD, dialogs) over the canvases with a vendored copy of modern-screenshot (`src/third_party/`,
`src/pageShot.ts`); before, it copied only `<canvas>` elements. 0.7.1 added the optional `tickets`
field to `reportEvent`'s result. `tsconfig.build.json` is this repo's standalone copy (the hub's
extends a base config that is not vendored, and turns on source maps). `npm run build:hub-sdk`
rebuilds the ESM `dist/` from `src/` and copies `src/third_party/` into `dist/third_party/` with
`scripts/copy-third-party.mjs` (copied from the same hub commit; tsc does not emit plain `.js`
sources), and matches the vendored JavaScript and declarations. `dist/hub-sdk.iife.js` is the
esbuild classic script from `node scripts/vendor-sdk.mjs` (global `HubSDK`); tsc does not emit it.
Runtime JS and declarations are tracked so clean installs work. No changes were made to the hub
checkout.

0.13.0 (hub main acb0ffb, metaverse-hub #229) was backward compatible. Story progress (`src/accountProgress.ts`,
`createProgressStore`) now saves with compare-and-set: each push names the cloud version it merged
with, a `save_conflict` is merged and written again, and `flushKeepalive()` on page exit sends that
version, so a stale tab or device is refused instead of overwriting newer progress. Game RPCs
refresh the session before the token lapses; the outbox is scoped per player and game.

0.16.1 (no game vendored 0.14.0 to 0.16.0; the README lists each) needs no game code change. Two
places in the game follow it. `bossReportFailure` in `src/hub/link.ts` reads `retryable`, so a report
refused during maintenance is described as kept, as the outbox has kept it since 0.13.0. The feedback
transport in `src/feedback.ts` passes `author()` on, so a note written while the hub does not answer
is kept for the signed-in player. `exit()` now sends the last save itself; this game still calls
`flushKeepalive()` before it, and the two send one save. This game names neither `sproto-shooter`
nor `shooter.wave_clear` (removed in 0.14.0), and earns no Tickets by reason.
