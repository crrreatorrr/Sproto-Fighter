# Vendored @metaverse/hub-sdk

- repo: https://github.com/crrreatorrr/metaverse-hub
- branch: main
- sha: acb0ffb
- package: packages/hub-sdk @ 0.13.0
- built with: `node scripts/vendor-sdk.mjs`
- iife: dist/hub-sdk.iife.js (global HubSDK; classic script, not a CDN import)
- iife sha256: 919c33b65db72d0dced04b9217b33acea80825593f5f09634ee3889741ef0e5d
- source src/createHubSdk.ts: 9a7c9432a19605344d144ab8f441fbe5d6e714c10ee4877805e8921a170537ac
- source src/entry/core.ts: 5e2eb6a22940fa7b08d5140b737fc56149c553eaacd2589ce4a1a140e2b69ee9
- source src/entry/feedback.ts: 583017abb73c657612457bed30032456d56889117feb0b88ef0fcdcac6d163b0
- source src/entry/mock.ts: 5fd227082dbd49d8fca1aed953f716668960c65ac42ac3ae0a6ebb170f2c494e
- source src/entry/pb-shop.ts: e385a2de897bb5551104728df0bd78680f854b3e0af8fd872f9d99608a2f8f5d
- source src/entry/progress.ts: c56d8661876320cda53d91809be0c0bcf12a9abc9aa15f137ebe64abfea2b9a9
- source src/entry/realtime.ts: 742a6b0d9cc7fe3e925b969f9a7bba11cf5b5e97b6f95e1376a48230b3b1ce78
- source src/env.ts: cd559713b22b8a5659d5f96b0dfbf7ad1d6c1b5cd30d57d0d3dc6b78e256ea4f
- source src/errors.ts: 885c1dd609c6b4ece7ea507bb62cff3e291e187d7173790595acb9fa4b29bcb3
- source src/events.ts: 584d264acb48d7e63746bc63b56767577dd4370a0b5fbdf4ddd73fc0fd2b9f64
- source src/feedback.ts: 3ee200cafc7d07ca4b0c995a56a0d3ef5a6046e262fc62c7aef0bb903e83cf67
- source src/index.ts: 724cb5fa2edc0ad45a91ac44421e8442c6c7d50a76c6886d120af24fc00a9030
- source src/live.ts: aedb41d2a320a5513e998b8ff20125ed2efc02c614620cbafdd412d6aa608390
- source src/nakama.ts: f946cc1c16ab883c6315cb855eb18f059d19e2d1eed1972333e1dbd8454ebfa7
- source src/pageShot.ts: 8e562aa07991d5b716d9f83aa2f659dbd43782b5b6e063d411895f52dfc84af9
- source src/pbShop.ts: 3bbeff5bcf3b6e2c724409eadce9907432e1e52b02988938ff5e6f2ebdfe0faf
- source src/progress.ts: aaae17c2cbe875cfc9d913620fcd223be6cf464c20f8f3c439dc0e76d4fd1e8d
- source src/realtime/chatRules.ts: 26913facb5c4c28c0a3529a4ecb6a3a50fadfe067736c74fb571184a9aa81b0e
- source src/realtime/client.ts: 39449c78cb0fc3c37d103db4d233b5b96d94e30fe3d1d16161badadbf2777a49
- source src/realtime/friends.ts: d2b309fca509ab6e46def7d4be20e470d7d932f6eacef63287ce7697225f86ef
- source src/realtime/mock.ts: e476f22d8c78c0b1e0dc5cb0e7fc553bfd3534dd22d45920aeb903c8dfa049a7
- source src/realtime/protocol.ts: 9f25c52103c82110eb518043395fed92a71f5c713f70c6e7369072ce988ea14e
- source src/realtime/types.ts: 8783fdfb718b6937bf0fae5e9b0c5d909b163fca23efcb83795828213812c66b
- source src/save.ts: a42acd5274896cc6e4eb4a6324e61f8f1b82befd2fa6f0ba93345dc7d7c5db20
- source src/storage.ts: b7166f7c52bf726a24fdedfe712b869099bce10056344dd8a28f989f93904003
- source src/third_party/modern-screenshot.d.ts: 22372ef230b98655ee2597c8c741d75e397405f22dbb5c2f45521e6fe9950056
- source src/third_party/modern-screenshot.js: c1d44ba7cf8a296754c7013a12c79266235550b0564d17487a76e006f8472721
- source src/ticket.ts: b01e1635c7031dd0e6855ecb22b99af1654395c41f0296863b627a31ded41033
- source src/types.ts: 0b7997e3fee23b8cb1b166a601aeef7f0af1e607a8ac1205c10610a7a1717131

`src/` holds the SDK source from that same hub commit (`90dfad3`, hub branch
`claude/fix-all-1201`, which must merge before this game's change does). 0.12.0 is backward
compatible: every Nakama HTTP call gives up after `requestTimeoutMs` (default 15000 ms) with a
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

0.13.0 (hub main acb0ffb, metaverse-hub #229) is backward compatible; this is a re-sync with no
game code change. `src/` and `scripts/` are copied from that commit, and `npm run build:hub-sdk`
rebuilds the vendored ESM `dist/` unchanged. Story progress (`src/accountProgress.ts`,
`createProgressStore`) now saves with compare-and-set: each push names the cloud version it merged
with, a `save_conflict` is merged and written again, and `flushKeepalive()` on page exit sends that
version, so a stale tab or device is refused instead of overwriting newer progress. Game RPCs
refresh the session before the token lapses; the outbox is scoped per player and game.
