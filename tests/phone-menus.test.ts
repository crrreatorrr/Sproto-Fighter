import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nearestEncounter } from '../src/campaignMap';
import { FIXED_CONTROLS } from '../src/controlsStorage';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html'), css = read('src/phone.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** The stylesheet's top-level blocks as [header, body]. */
function blocks(source: string): [string, string][] {
  const found: [string, string][] = [];
  for (let at = 0; ;) {
    const open = source.indexOf('{', at);
    if (open < 0) return found;
    let depth = 1, end = open + 1;
    while (depth) { const c = source[end++]; if (c === '{') depth++; else if (c === '}') depth--; }
    found.push([source.slice(at, open).trim(), source.slice(open + 1, end - 1)]);
    at = end;
  }
}

describe('phone layout', () => {
  it('changes nothing for a mouse except the settings it styles itself', () => {
    for (const [header] of blocks(css)) {
      if (header.startsWith('@media')) for (const query of header.replace('@media', '').split(',')) expect(query).toContain('(pointer: coarse)');
      else expect(header).toMatch(/^(:root|(\.touch-settings|\.graphics-settings|\.fixed-row > span:nth-child\(4\)).*)$/);
    }
  });

  it('draws under the notch and keeps clear of it', () => {
    expect(html).toMatch(/name="viewport" content="[^"]*viewport-fit=cover/);
    for (const side of ['top', 'right', 'bottom', 'left']) expect(css).toContain(`env(safe-area-inset-${side}`);
  });

  it('has the settings main.ts wires', () => {
    const values = (id: string) => [...new RegExp(`<select id="${id}">(.*?)</select>`).exec(html)![1].matchAll(/value="(\w+)"/g)].map(m => m[1]);
    expect(values('touch-mode')).toEqual(['auto', 'on', 'off']);
    expect(values('touch-size')).toEqual(['small', 'medium', 'large']);
    expect(values('graphics-level')).toEqual(['auto', 'high', 'balanced', 'low']);
    expect(html).toMatch(/<input id="touch-opacity" type="range" min="30" max="100" step="5"/);
    for (const id of ['touch-mirrored', 'touch-defaults', 'graphics-note']) expect(html.split(`id="${id}"`)).toHaveLength(2);
    const page = (id: string) => html.lastIndexOf('data-page="controls"', html.indexOf(`id="${id}"`)) > html.lastIndexOf('data-page="settings"', html.indexOf(`id="${id}"`));
    expect([page('touch-mode'), page('graphics-level')]).toEqual([true, false]);
  });

  it('says what a finger does for every fixed control', () => {
    for (const row of FIXED_CONTROLS) expect(row.touch, row.action).toMatch(/\S/);
  });

  it('takes a tap near a small map number for that number', () => {
    const centres = [[100, 100], [140, 100], [400, 300]] as const;
    expect(nearestEncounter(112, 108, centres, 34)).toBe(0);
    expect(nearestEncounter(125, 100, centres, 34)).toBe(1);
    expect(nearestEncounter(250, 200, centres, 34)).toBeNull();
    expect(nearestEncounter(250, 200, centres, Infinity)).toBe(1);
    expect(nearestEncounter(5, 5, [], Infinity)).toBeNull();
  });
});
