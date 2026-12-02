# Vendored @metaverse/hub-sdk

- repo: https://github.com/crrreatorrr/metaverse-hub
- branch: claude/fix-all-1201
- sha: 90dfad3
- package: packages/hub-sdk @ 0.12.0
- built with: `node scripts/vendor-sdk.mjs`
- iife: dist/hub-sdk.iife.js (global HubSDK; classic script, not a CDN import)
- iife sha256: 019543fa747ab0ee238cb38a414e06d94fff396782fe2217733cd4f82d28fc3c
- source src/createHubSdk.ts: 9a7c9432a19605344d144ab8f441fbe5d6e714c10ee4877805e8921a170537ac
- source src/entry/core.ts: ca59263f9ea162904943a0c4a69fc8c65c99163c1dbc039c7afa55c7d0544e67
- source src/entry/feedback.ts: 583017abb73c657612457bed30032456d56889117feb0b88ef0fcdcac6d163b0
- source src/entry/mock.ts: 5fd227082dbd49d8fca1aed953f716668960c65ac42ac3ae0a6ebb170f2c494e
- source src/entry/pb-shop.ts: e385a2de897bb5551104728df0bd78680f854b3e0af8fd872f9d99608a2f8f5d
- source src/entry/progress.ts: c56d8661876320cda53d91809be0c0bcf12a9abc9aa15f137ebe64abfea2b9a9
- source src/entry/realtime.ts: 742a6b0d9cc7fe3e925b969f9a7bba11cf5b5e97b6f95e1376a48230b3b1ce78
- source src/env.ts: cd559713b22b8a5659d5f96b0dfbf7ad1d6c1b5cd30d57d0d3dc6b78e256ea4f
- source src/errors.ts: 885c1dd609c6b4ece7ea507bb62cff3e291e187d7173790595acb9fa4b29bcb3
- source src/events.ts: 584d264acb48d7e63746bc63b56767577dd4370a0b5fbdf4ddd73fc0fd2b9f64
- source src/feedback.ts: 3ee200cafc7d07ca4b0c995a56a0d3ef5a6046e262fc62c7aef0bb903e83cf67
- source src/index.ts: 4d1b65f4d8bbe0d5d621892be390d977760e5ba881c5c2bcab25fbef91fff7d6
- source src/live.ts: 3834d2a68249045f2b344c69f0ecf41f6ea7a8b4e84c66579d36d491560f5950
- source src/nakama.ts: f946cc1c16ab883c6315cb855eb18f059d19e2d1eed1972333e1dbd8454ebfa7
- source src/pageShot.ts: 8e562aa07991d5b716d9f83aa2f659dbd43782b5b6e063d411895f52dfc84af9
- source src/pbShop.ts: 3bbeff5bcf3b6e2c724409eadce9907432e1e52b02988938ff5e6f2ebdfe0faf
- source src/progress.ts: c6ad1b176ae5ce9a981c65c051169cae27ba052d204d7e8c5f5b7093d877ec47
- source src/realtime/chatRules.ts: 26913facb5c4c28c0a3529a4ecb6a3a50fadfe067736c74fb571184a9aa81b0e
- source src/realtime/client.ts: d8ba1cd9a95acabb1124e7b761deb667f4670a46dbb9aa46536064916d810bb6
- source src/realtime/friends.ts: d2b309fca509ab6e46def7d4be20e470d7d932f6eacef63287ce7697225f86ef
- source src/realtime/mock.ts: e476f22d8c78c0b1e0dc5cb0e7fc553bfd3534dd22d45920aeb903c8dfa049a7
- source src/realtime/protocol.ts: 9f25c52103c82110eb518043395fed92a71f5c713f70c6e7369072ce988ea14e
- source src/realtime/types.ts: 8783fdfb718b6937bf0fae5e9b0c5d909b163fca23efcb83795828213812c66b
- source src/save.ts: 098fb0a6834e43bdad620c2729b0abf28a9551b8c4ab8cc7cb3428ebba8aea98
- source src/storage.ts: b7166f7c52bf726a24fdedfe712b869099bce10056344dd8a28f989f93904003
- source src/third_party/modern-screenshot.d.ts: 22372ef230b98655ee2597c8c741d75e397405f22dbb5c2f45521e6fe9950056
- source src/third_party/modern-screenshot.js: c1d44ba7cf8a296754c7013a12c79266235550b0564d17487a76e006f8472721
- source src/ticket.ts: b01e1635c7031dd0e6855ecb22b99af1654395c41f0296863b627a31ded41033
- source src/types.ts: 60dab580c0d1509218ce64acc470183738024549d9ef94c2649eb79975c252a3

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
