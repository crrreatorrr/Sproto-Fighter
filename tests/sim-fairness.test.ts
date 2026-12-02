import { describe, expect, it } from 'vitest';
import { A, FLOOR, createState, enableMatchDepth, getMove, nextMatchRound, step, type CombatState } from '../src/core';
import { tickMatchDepth } from '../src/sim/matchRules';
import { createCpuMemory } from '../src/sim/cpuState';

/** The same position with the two seats swapped: a fair step treats both the same way. */
function swapSeats(s: CombatState): CombatState {
  const t = structuredClone(s);
  t.fighters.reverse();
  t.cpu?.reverse();
  return t;
}
const mirrorInput = (input: number) => input;
/** Fighter state after one step from `s` and from the seat-swapped copy, both in seat-0-first order. */
function stepBothWays(s: CombatState, inputs: [number, number]) {
  const a = structuredClone(s), b = swapSeats(s);
  step(a, inputs);
  step(b, [mirrorInput(inputs[1]), mirrorInput(inputs[0])]);
  return { a: a.fighters, b: [...b.fighters].reverse() };
}

describe('seat-neutral simulation', () => {
  it('turns a grounded fighter from where a jumping rival stood, whichever seat it is in', () => {
    const s = createState('rivet', 'versus', 'rivet');
    const [p, q] = s.fighters;
    // p jumps over q this frame. q's facing used to read p before it moved in one seat order and after in the other.
    p.x = 600; p.y = FLOOR - 120; p.vy = -2; p.vx = 20; p.facing = 1;
    q.x = 610; q.facing = -1;
    const { a, b } = stepBothWays(s, [0, 0]);
    expect(b.map(f => f.facing)).toEqual(a.map(f => f.facing));
    expect(b.map(f => f.x)).toEqual(a.map(f => f.x));
  });

  it('turns a landing fighter from positions taken before either seat moved', () => {
    const s = createState('rivet', 'versus', 'rivet');
    const [p, q] = s.fighters;
    p.x = 600; p.y = FLOOR - 2; p.vy = 4; p.vx = 9; p.facing = 1;
    q.x = 612; q.y = FLOOR - 2; q.vy = 4; q.vx = -9; q.facing = -1;
    const { a, b } = stepBothWays(s, [0, 0]);
    expect(b.map(f => f.facing)).toEqual(a.map(f => f.facing));
  });

  it('does not always push seat 0 into the corner when both bodies share one x', () => {
    const pushed: number[] = [];
    for (const facing of [1, -1] as const) {
      const s = createState('rivet', 'versus', 'rivet');
      const [p, q] = s.fighters;
      p.x = q.x = 300; p.facing = facing; q.facing = facing === 1 ? -1 : 1;
      // Seat 0 faces right means it is on the left: it is the one pushed left. Facing the other way, it is pushed right.
      step(s, [0, 0]);
      pushed.push(Math.sign(s.fighters[0].x - s.fighters[1].x));
    }
    expect(pushed).toEqual([-1, 1]);
  });
});

describe('Best of 3', () => {
  it('ends on the second drawn round instead of running forever', () => {
    const s = createState('rivet', 'versus', 'vela'); enableMatchDepth(s);
    const m = s.matchDepth!;
    m.remaining = 1; tickMatchDepth(s);
    expect(s.winner).toBe(2); expect(m.complete).toBe(false);
    expect(nextMatchRound(s)).toBe(true);
    m.remaining = 1; tickMatchDepth(s);
    expect(s.winner).toBe(2); expect(m.wins).toEqual([0, 0]); expect(m.complete).toBe(true);
    expect(nextMatchRound(s)).toBe(false);
  });

  it('a draw and a single win still leave the match open', () => {
    const s = createState('rivet', 'versus', 'vela'); enableMatchDepth(s);
    const m = s.matchDepth!;
    m.remaining = 1; tickMatchDepth(s); nextMatchRound(s);
    s.winner = 0; tickMatchDepth(s);
    expect(m.wins).toEqual([1, 0]); expect(m.complete).toBe(false);
  });

  it('starts each round with fresh CPU memory, keeping only the random seed', () => {
    const s = createState('rivet', 'cpu', 'vela'); enableMatchDepth(s);
    for (let i = 0; i < 90; i++) step(s, [i % 20 < 10 ? A.right : A.light, 0]);
    const seeds = s.cpu!.map(memory => memory.seed);
    expect(s.cpu![1].observations.length).toBeGreaterThan(0);
    s.winner = 0; tickMatchDepth(s);
    expect(nextMatchRound(s)).toBe(true);
    expect(s.cpu).toEqual(seeds.map(seed => createCpuMemory(seed)));
  });
});

describe('juggle cap', () => {
  it('does not count a hit the cap refused as connected, so it cannot be chained or dash-cancelled', () => {
    const s = createState('rivet', 'versus', 'vela'); enableMatchDepth(s);
    const [p, q] = s.fighters;
    q.x = p.x + 60; q.y = FLOOR - 60; q.vy = 0; q.stun = 20;
    s.matchDepth!.juggles[1] = 8;
    const m = getMove(p, 'light');
    p.move = { id: 'light', t: m.startup - 1, hit: false, connected: false, wave: -1 };
    const hp = q.hp;
    step(s, [0, 0]);
    expect(q.hp).toBe(hp);
    expect(p.move?.connected ?? false).toBe(false);
  });
});
