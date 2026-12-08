// Rollback netcode: two sessions over a simulated network with latency,
// jitter, loss and reordering must reach exactly the states of an offline
// replay of the same inputs, and release each side effect exactly once.
import assert from 'node:assert/strict';
import { bundle, dataUrl } from './lib/load.mjs';
import { MATCHUPS } from './lib/determinism-scenario.mjs';

const net = await import(dataUrl(await bundle('scripts/lib/net-entry.mjs')));
const { A, createState, step, hashState, saveState, loadState, RollbackSession, encodePacket, decodePacket } = net;
let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log('PASS:', name); };

check('packet codec round-trips and rejects malformed data', () => {
  const p = { start: 70000, frame: 70004, ack: 69990, advantage: -3, inputs: [0, A.light | A.right, 4095, 2048], checksums: [[59, 0xdeadbeef]], stamp: 123456, echo: 4294967295 };
  const bytes = encodePacket(p);
  assert.equal(bytes.byteLength, 1 + 4 + 4 + 4 + 1 + 1 + 8 + 1 + 8 + 8);
  assert.deepEqual(decodePacket(bytes), p);
  assert.equal(decodePacket(new ArrayBuffer(3)), null);
  assert.equal(decodePacket(bytes.slice(0, bytes.byteLength - 1)), null);
  const bad = new Uint8Array(bytes.slice(0)); bad[0] = 9;
  assert.equal(decodePacket(bad.buffer), null);
});

check('loadState restores in place and keeps fighter identity', () => {
  const s = createState('duo', 'versus', 'vela');
  const fighters = [...s.fighters], array = s.fighters;
  const snap = saveState(s);
  for (let i = 0; i < 120; i++) step(s, [A.right | (i % 9 === 0 ? A.light : 0), A.left | (i % 13 === 0 ? A.bolt : 0)]);
  const after = hashState(s);
  loadState(s, snap);
  assert.equal(hashState(s), hashState(createState('duo', 'versus', 'vela')));
  assert.ok(s.fighters === array && s.fighters.every((f, i) => f === fighters[i]), 'same objects');
  for (let i = 0; i < 120; i++) step(s, [A.right | (i % 9 === 0 ? A.light : 0), A.left | (i % 13 === 0 ? A.bolt : 0)]);
  assert.equal(hashState(s), after, 're-simulation reproduces the state');
});

/** Deterministic input script per player. */
function script(seed) {
  const moves = [A.right, A.left, A.right | A.light, A.medium, A.heavy, A.up | A.right, A.bolt, A.grab, A.down | A.light, A.dash, 0, A.launcher];
  let s = seed >>> 0, held = 0;
  return tick => { if (tick % 6 === 0) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; held = moves[s % moves.length]; } return held; };
}

/** Network that delivers each packet after latency ± jitter ticks, may drop it, and so reorders. */
function link({ latency, jitter, loss }, seed) {
  let s = seed >>> 0; const rand = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  const queue = [];
  return {
    send(tick, bytes) { if (rand() < loss) return; queue.push({ at: tick + latency + Math.round((rand() * 2 - 1) * jitter), bytes }); },
    receive(tick) { const due = queue.filter(p => p.at <= tick); for (const p of due) queue.splice(queue.indexOf(p), 1); return due.sort(() => rand() - .5).map(p => p.bytes); },
  };
}

const hitObserver = { before: s => s.fighters.map(f => f.hp), after: (s, hp) => s.fighters.flatMap((f, i) => f.hp < hp[i] ? [`hit:${i}:${s.frame}:${hp[i] - f.hp}`] : []) };

/** Same script, but the first move is held from the very first tick (holding Forward at "FIGHT"). */
function heldFromStart(seed, first) {
  const rest = script(seed);
  return tick => tick < 30 ? first : rest(tick);
}

function playOnline(p1, p2, conditions, frames, { delays = [2, 2], scripts } = {}) {
  const make = slot => {
    const events = [];
    const session = new RollbackSession(createState(p1, 'versus', p2), { localSlot: slot, inputDelay: delays[slot] }, hitObserver, (f, e) => events.push(...e));
    return { session, events, sent: [], inputs: new Map(), script: scripts?.[slot] ?? script(slot ? 0xbeef : 0xcafe), fighters: [...session.state.fighters] };
  };
  const sides = [make(0), make(1)];
  const links = [link(conditions, 11), link(conditions, 29)]; // links[i]: from side i to the other
  let maxRollback = 0, skips = 0;
  for (let tick = 0; tick < frames * 4; tick++) {
    const done = sides.every(x => x.session.confirmedFrame >= frames - 1);
    if (done) break;
    for (const [i, x] of sides.entries()) {
      for (const bytes of links[1 - i].receive(tick)) { const p = decodePacket(bytes); assert.ok(p); x.session.receivePacket(p, tick * 16); }
      // Time sync: a side running ahead sits out a tick now and then.
      if (x.session.framesAhead >= 2 && tick % 4 === 0) { skips++; } else if (x.session.frame < frames + 8) {
        const mask = x.session.frame < frames ? x.script(tick) : 0;
        const f = x.session.addLocalInput(mask);
        if (!x.inputs.has(f)) x.inputs.set(f, mask);
        x.session.advance();
        maxRollback = Math.max(maxRollback, x.session.lastRollback);
      }
      const packet = x.session.makePacket(tick * 16);
      x.sent.push(...packet.checksums);
      links[i].send(tick, encodePacket(packet));
    }
  }
  for (const x of sides) {
    assert.ok(x.session.confirmedFrame >= frames - 1, `confirmed ${x.session.confirmedFrame} of ${frames}`);
    assert.equal(x.session.desync, null, 'no desync');
    assert.ok(x.session.state.fighters.every((f, i) => f === x.fighters[i]), 'fighter identity survives rollbacks');
  }
  // Offline reference with the same per-frame inputs.
  const ref = createState(p1, 'versus', p2), refEvents = [], refHashes = new Map();
  for (let f = 0; f < frames; f++) {
    const hp = hitObserver.before(ref);
    step(ref, [sides[0].inputs.get(f) ?? 0, sides[1].inputs.get(f) ?? 0]);
    refEvents.push(...hitObserver.after(ref, hp));
    if ((f + 1) % 30 === 0) refHashes.set(f, hashState(ref));
  }
  for (const x of sides) {
    const within = x.sent.filter(([f]) => f < frames);
    assert.ok(within.length >= Math.floor(frames / 30) - 1, 'checksums exchanged');
    for (const [f, h] of within) assert.equal(h, refHashes.get(f), `checksum at frame ${f} matches offline replay`);
    assert.deepEqual(x.events.filter(e => Number(e.split(':')[2]) <= frames), refEvents, 'each side effect released exactly once, in order');
  }
  return { maxRollback, rollbackFrames: sides[0].session.totalRollbackFrames + sides[1].session.totalRollbackFrames, skips, events: refEvents.length, sides };
}

const CONDITIONS = [
  { name: 'LAN', latency: 0, jitter: 0, loss: 0 },
  { name: '50 ms', latency: 3, jitter: 0, loss: 0 },
  { name: '100 ms ±50, 10% loss', latency: 6, jitter: 3, loss: .1 },
  { name: '200 ms ±66, 20% loss', latency: 12, jitter: 4, loss: .2 },
];
check('online matches equal offline replays at every checksum across latency, jitter and loss', () => {
  const summary = [];
  for (const conditions of CONDITIONS) for (const [p1, p2] of MATCHUPS) {
    const r = playOnline(p1, p2, conditions, 1200);
    assert.ok(r.maxRollback <= 8, 'rollback window respected');
    if (conditions.latency >= 3) assert.ok(r.rollbackFrames > 0, 'latency actually causes rollbacks');
    summary.push(`${conditions.name} ${p1}/${p2}: ${r.rollbackFrames} rollback frames, max ${r.maxRollback}, ${r.events} hits`);
  }
  console.log('  ' + summary.filter((_, i) => i % 5 === 0).join('\n  '));
});
check('unequal input delays (FIGHT-003) stay in sync with inputs held from the first frame', () => {
  for (const delays of [[1, 4], [4, 2], [2, 3], [3, 1]]) for (const conditions of [CONDITIONS[0], CONDITIONS[2]]) {
    const scripts = [heldFromStart(0xcafe, A.right | A.light), heldFromStart(0xbeef, A.left)];
    const { sides } = playOnline('rivet', 'vela', conditions, 600, { delays, scripts });
    const [a, b] = sides.map(x => x.session);
    assert.deepEqual(a.confirmedInputs.slice(0, 600), b.confirmedInputs.slice(0, 600), `delays ${delays} (${conditions.name}): both sides confirm the same inputs`);
    assert.ok(a.confirmedInputs[0][0] === 0 && a.confirmedInputs[delays[0]][0] === (A.right | A.light), 'each side keeps its own delay');
    assert.ok(a.confirmedInputs[delays[1]][1] === A.left, 'the remote side\'s first input lands at the remote side\'s delay');
  }
});

check('the server stream resends from the hub\'s ACK (FIGHT-ON-004)', () => {
  const s = new RollbackSession(createState('rivet', 'versus', 'vela'), { localSlot: 0, inputDelay: 2 });
  for (let i = 0; i < 10; i++) { s.addLocalInput(i + 1); s.advance(); s.addRemoteInputs(0, new Array(i + 1).fill(0), i + 1, i); }
  const first = s.takeInputsForServer();
  assert.equal(first.start, 0);
  assert.deepEqual(first.masks.slice(0, 4), [0, 0, 1, 2]);
  assert.deepEqual(s.takeInputsForServer().masks, [], 'nothing new');
  // The hub says it holds only 3 frames (a batch was lost): the next batch starts there.
  s.serverAck(3);
  const again = s.takeInputsForServer();
  assert.equal(again.start, 3);
  assert.deepEqual(again.masks, first.masks.slice(3));
  // Confirmed frames the hub has not acknowledged are kept, however old.
  for (let i = 10; i < 200; i++) { s.addLocalInput(0); s.advance(); s.addRemoteInputs(0, new Array(i + 1).fill(0), i + 1, i); }
  assert.ok(s.confirmedFrame > 150);
  s.takeInputsForServer();
  s.serverAck(3);
  const resent = s.takeInputsForServer();
  assert.equal(resent.start, 3);
  assert.deepEqual(resent.masks.slice(0, 7), first.masks.slice(3, 10));
  // An ACK can never move the stream past what was sent.
  const t = new RollbackSession(createState('rivet', 'versus', 'vela'), { localSlot: 1, inputDelay: 2 });
  for (let i = 0; i < 5; i++) { t.addLocalInput(1); t.advance(); }
  const sent = t.takeInputsForServer();
  t.serverAck(10000);
  assert.deepEqual(t.takeInputsForServer(), { start: sent.start + sent.masks.length, masks: [] });
});

check('input-log checks match the hub\'s FNV-1a hash of the confirmed pairs (FIGHT-ON-006)', () => {
  const { sides } = playOnline('rivet', 'vela', CONDITIONS[2], 600);
  const [a, b] = sides.map(x => x.session);
  let h = 0x811c9dc5;
  const expected = new Map();
  a.confirmedInputs.forEach(([m0, m1], f) => {
    h = Math.imul(h ^ m0, 16777619) >>> 0; h = Math.imul(h ^ m1, 16777619) >>> 0;
    if ((f + 1) % 60 === 0) expected.set(f, h);
  });
  const checks = a.logChecks();
  assert.equal(checks.length, 2, 'the two latest checks');
  for (const [f, hash] of checks) assert.equal(hash, expected.get(f), `check at ${f}`);
  assert.deepEqual(b.logChecks(), checks, 'both sides report the same log');
  // A check at an arbitrary confirmed frame (the KO) is the hash through that frame.
  const f = a.confirmedFrame;
  a.addLogCheck(f);
  assert.equal(a.logChecks().at(-1)[0], f);
  a.addLogCheck(f);
  assert.equal(a.logChecks().filter(([x]) => x === f).length, 1, 'no duplicate');
});

check('a packet carries at most four checksums and the rest go out in the next packets', () => {
  // checksumEvery 1 and a remote side that catches up in one burst: many frames confirm before one packet goes out.
  const a = new RollbackSession(createState('rivet', 'versus', 'vela'), { localSlot: 0, inputDelay: 1, checksumEvery: 1 });
  for (let i = 0; i < 12; i++) { a.addLocalInput(0); a.advance(); }
  a.addRemoteInputs(0, new Array(12).fill(0), 12, 12);
  a.advance();
  const confirmed = a.confirmedFrame;
  assert.ok(confirmed >= 8, `confirmed ${confirmed}`);
  const sent = [];
  for (let n = 0; n < 6; n++) { const { checksums } = a.makePacket(n); assert.ok(checksums.length <= 4); sent.push(...checksums.map(([f]) => f)); }
  const expected = Array.from({ length: confirmed + 1 }, (_, f) => f);
  assert.deepEqual([...new Set(sent)].sort((x, y) => x - y), expected, 'every confirmed checksum is sent once');
  assert.equal(new Set(sent).size, sent.length, 'none twice');
});
console.log(`${checks} rollback groups passed.`);
