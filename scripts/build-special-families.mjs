#!/usr/bin/env node
// Writes the fighter → Team Special family and projectile family tables in src/specialFamily.ts
// from docs/audio/special_families.json (the classification itself lives in that JSON; see its `rule`).
// Usage: node scripts/build-special-families.mjs [--check]
// --check exits 1 when the generated block in src/specialFamily.ts is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const JSON_PATH = root + 'docs/audio/special_families.json';
const TS_PATH = root + 'src/specialFamily.ts';
const BEGIN = '// BEGIN GENERATED (scripts/build-special-families.mjs)';
const END = '// END GENERATED';
const SPECIAL_ORDER = ['fire', 'electric', 'water', 'ice', 'wind', 'shadow', 'holy', 'cash', 'toxic', 'cosmic', 'mech', 'martial'];
const PROJECTILE_ORDER = ['energy', 'spark', 'shard', 'coin', 'splat', 'thrown'];

/** The generated block (between and including the markers) for a parsed special_families.json. */
export function renderBlock(data) {
    const group = (key, order) => {
        const out = Object.fromEntries(order.map(name => [name, []]));
        for (const fighter of data.fighters) {
            const family = fighter[key];
            if (!out[family]) throw new Error(`${fighter.id}: unknown ${key} "${family}"`);
            out[family].push(fighter.id);
        }
        return order.map(name => `    ${name}: '${out[name].join(' ')}',`).join('\n');
    };
    return [
        BEGIN,
        `// ${data.fighters.length} fighters. Bespoke fighters are listed under their fallback family.`,
        'const SPECIAL_TABLE: Record<SpecialFamily, string> = {',
        group('family', SPECIAL_ORDER),
        '};',
        'const PROJECTILE_TABLE: Record<ProjectileFamily, string> = {',
        group('projectileFamily', PROJECTILE_ORDER),
        '};',
        END,
    ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const block = renderBlock(JSON.parse(readFileSync(JSON_PATH, 'utf8')));
    const source = readFileSync(TS_PATH, 'utf8');
    const start = source.indexOf(BEGIN), end = source.indexOf(END);
    if (start < 0 || end < start) throw new Error('generated markers not found in src/specialFamily.ts');
    const next = source.slice(0, start) + block + source.slice(end + END.length);
    if (process.argv.includes('--check')) {
        if (next !== source) { console.error('src/specialFamily.ts is out of date: run node scripts/build-special-families.mjs'); process.exit(1); }
        console.log('src/specialFamily.ts is up to date');
    } else {
        writeFileSync(TS_PATH, next);
        console.log(next === source ? 'src/specialFamily.ts unchanged' : 'src/specialFamily.ts updated');
    }
}
