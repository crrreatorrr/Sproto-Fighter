// The round-end banner names how the round ended: K.O., DOUBLE K.O., or TIME when the
// Best of 3 / chapter clock ran out with both fighters standing. Real renderer, stub canvas.
import { bundledCore } from './lib/load.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const compile = s => ts.transpileModule(s, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const core = await import('data:text/javascript;base64,' + Buffer.from(bundledCore()).toString('base64'));
const art = await import('data:text/javascript;base64,' + Buffer.from(compile(read('src/powerArt.ts'))).toString('base64'));
const { createState, step, enableMatchDepth } = core;
const recorder = () => { const texts = []; return new Proxy({ texts, fillText(...a) { texts.push(a[0]); } }, { get: (o, k) => k in o ? o[k] : () => {}, set: (o, k, v) => (o[k] = v, true) }); };
const noop = () => {};
const context = { ...core, ...art, drawActiveStoryLocation: () => false, drawStage: noop, drawTeamSpecialBack: noop, drawTeamSpecialFront: noop, drawSprite: noop, drawPelvicAttacks: noop, drawMindBeams: noop, setHiggsfieldThrowState: noop, setPoseAtlasThrowState: noop, setPoseAtlasPresentation: noop };
vm.createContext(context);
vm.runInContext(compile(read('src/render.ts').replace(/^import[^;]*;\n/gm, '')).replace(/^export /gm, ''), context);
const banner = s => { const c = recorder(); context.render(c, s, { phase: 'outro', frame: 20, winner: s.winner, fromFloor: false }); return ['TIME', 'K.O.', 'DOUBLE K.O.'].filter(label => c.texts.includes(label)); };

const timedOut = (hurt) => {
  const s = createState('rivet', 'versus', 'bront'); enableMatchDepth(s, { rounds: true });
  if (hurt !== undefined) s.fighters[hurt].hp -= 100;
  while (s.winner === null) step(s, [0, 0]);
  return s;
};
const lead = timedOut(1);
assert.equal(lead.winner, 0); assert.deepEqual(banner(lead), ['TIME'], 'a time-out with a leader is not a K.O.');
const even = timedOut();
assert.equal(even.winner, 2); assert.deepEqual(banner(even), ['TIME'], 'a drawn time-out is not a double K.O.');
const ko = createState('rivet', 'versus', 'bront'); ko.fighters[1].hp = 0; ko.winner = 0;
assert.deepEqual(banner(ko), ['K.O.']);
const double = createState('rivet', 'versus', 'bront'); double.fighters[0].hp = 0; double.fighters[1].hp = 0; double.winner = 2;
assert.deepEqual(banner(double), ['DOUBLE K.O.']);
const timedKo = timedOut(1); timedKo.fighters[1].hp = 0;
assert.deepEqual(banner(timedKo), ['K.O.'], 'a knockout on the last frame of the clock is still a K.O.');
console.log('PASS: round-end banner reads TIME, K.O. or DOUBLE K.O.');
