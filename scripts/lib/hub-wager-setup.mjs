// The hub refuses a wager from a guest, and keeps wagers off until the `sproto_duel_wager`
// flag is on. The online checks need both, on a hub running on this machine only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export function allowWagers(base, sql) {
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname), 'run this only against a hub on this machine');
  sql("UPDATE game.server_flags SET state='on' WHERE key='sproto_duel_wager'");
}

/** Turns the guest behind `token` into a named account. */
export async function claimAccount(base, token) {
  const id = randomUUID().replaceAll('-', '');
  const username = 'smoke_' + id.slice(0, 12);
  const r = await fetch(`${base}/v2/rpc/account.claim`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(JSON.stringify({ username, email: username + '@example.test', password: 'Pw-' + id })),
  }).then(r => r.json());
  const body = r.payload ? JSON.parse(r.payload) : r;
  assert.ok(r.payload && !body.error, 'account.claim: ' + JSON.stringify(body));
}
