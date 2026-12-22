// E10: the result can show before the hub has this side's last inputs. main.ts must keep both streams
// flowing until the hub's verdict, or a winner whose socket dropped at the KO is ruled to have forfeited.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

// Runs main.ts's own stepTo, not a copy of it.
const text = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('main.ts', text, ts.ScriptTarget.Latest, true);
const node = file.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'stepTo')!;
const js = ts.transpileModule(node.getText(file), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

/** One second of 60 Hz display frames on a result screen; returns how often linger() ran. */
function lingers(online: { outcome: unknown } | null, phase = 'result'): number {
  const linger = vi.fn();
  const scope = {
    online: online && { ...online, linger }, presentation: { phase }, running: false, selection: { isOpen: false },
    qaFrozen: false, qaSingleStep: false, feedbackHold: true, pollPad: () => 0,
  };
  const step = new Function('scope', `let {${Object.keys(scope).join(',')}} = scope; let lastTime = 0, accumulator = 0, visualFrame = 0; ${js}; return stepTo;`)(scope) as (now: number) => number | null;
  for (let i = 1; i <= 60; i++) expect(step(i * 1000 / 60)).toBeNull();
  return linger.mock.calls.length;
}

describe('online result screen (E10)', () => {
  it('keeps sending until the hub has ruled', () => {
    expect(lingers({ outcome: null })).toBeGreaterThanOrEqual(59);
    expect(lingers({ outcome: null })).toBeLessThanOrEqual(60);
  });
  it('sends nothing after the verdict, or for a local result', () => {
    expect(lingers({ outcome: { status: 'settled' } })).toBe(0);
    expect(lingers(null)).toBe(0);
  });
});
