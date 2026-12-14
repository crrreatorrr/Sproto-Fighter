import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAYABLE_FIGHTERS } from '../src/core';
import { SOUND_IDS } from '../src/audioTypes';
import { FIGHTER_SPECIAL_FILES } from '../src/combatSfx';
import { PROJECTILE_FAMILIES, SPECIAL_FAMILIES, bespokeSpecialId, fallbackSpecialFamily, fighterSoundIds, projectileFamily, projectileFireId, projectileImpactId, specialActivateId, specialFamily, specialImpactId } from '../src/specialFamily';
// @ts-expect-error: a plain .mjs build script with no type declarations.
import { renderBlock } from '../scripts/build-special-families.mjs';

interface FamilyRow { id: string; family: string; projectileFamily: string; specialSound: string; bespokeFile: string | null }
const JSON_TEXT = readFileSync(new URL('../docs/audio/special_families.json', import.meta.url), 'utf8');
const DATA = JSON.parse(JSON_TEXT) as { fighters: FamilyRow[]; familyCounts228: Record<string, number> };
const ids = new Set<string>(SOUND_IDS);

describe('special and projectile families', () => {
    it('covers every playable fighter exactly once, as special_families.json does', () => {
        expect(DATA.fighters.map(f => f.id).sort()).toEqual([...PLAYABLE_FIGHTERS].sort());
        expect(DATA.fighters).toHaveLength(255);
    });
    it('matches the JSON for every fighter (run scripts/build-special-families.mjs after editing it)', () => {
        for (const row of DATA.fighters) {
            expect(fallbackSpecialFamily(row.id), row.id).toBe(row.family);
            expect(projectileFamily(row.id), row.id).toBe(row.projectileFamily);
            expect(specialFamily(row.id), row.id).toBe(row.specialSound === 'bespoke' ? null : row.family);
        }
        const source = readFileSync(new URL('../src/specialFamily.ts', import.meta.url), 'utf8');
        expect(source).toContain(renderBlock(JSON.parse(JSON_TEXT)));
    });
    it('keeps the 27 recorded specials and gives the other 228 a family', () => {
        const bespoke = DATA.fighters.filter(f => specialFamily(f.id) === null).map(f => f.id).sort();
        expect(bespoke).toEqual(Object.keys(FIGHTER_SPECIAL_FILES).sort());
        expect(bespoke).toHaveLength(27);
        for (const id of bespoke) {
            const clip = bespokeSpecialId(id)!;
            expect(ids.has(clip), id).toBe(true);
            expect('audio/sfx/combat/' + FIGHTER_SPECIAL_FILES[id]).toBe(DATA.fighters.find(f => f.id === id)!.bespokeFile);
            expect(specialActivateId(id)).toBe(clip);
            expect(specialImpactId(id)).toBeNull();
        }
        const counts: Record<string, number> = {};
        for (const f of DATA.fighters) { const family = specialFamily(f.id); if (family) counts[family] = (counts[family] ?? 0) + 1; }
        expect(counts).toEqual(DATA.familyCounts228);
        // No family carries the roster: none holds more than 45% of the 228.
        for (const [family, n] of Object.entries(counts)) expect(n / 228, family).toBeLessThanOrEqual(.45);
        expect(Object.keys(counts).sort()).toEqual([...SPECIAL_FAMILIES].sort());
    });
    it('names only catalog ids, and every family has both its sounds', () => {
        for (const family of SPECIAL_FAMILIES) for (const kind of ['activate', 'impact']) expect(ids.has(`sfx_special_${family}_${kind}`)).toBe(true);
        for (const family of PROJECTILE_FAMILIES) for (const kind of ['fire', 'impact']) expect(ids.has(`sfx_proj_${family}_${kind}`)).toBe(true);
        for (const id of PLAYABLE_FIGHTERS) {
            const list = fighterSoundIds(id);
            for (const sound of list) expect(ids.has(sound), `${id}: ${sound}`).toBe(true);
            expect(list).toContain(specialActivateId(id));
            expect(list).toContain(projectileFireId(id));
            expect(list).toContain(projectileImpactId(id));
            expect(list).toHaveLength(specialImpactId(id) ? 4 : 3);
        }
    });
    it('is deterministic and falls back for an unknown id', () => {
        expect(PLAYABLE_FIGHTERS.map(fighterSoundIds)).toEqual(PLAYABLE_FIGHTERS.map(fighterSoundIds));
        expect(specialFamily('nobody')).toBe('martial');
        expect(projectileFamily('nobody')).toBe('energy');
        expect(bespokeSpecialId('nobody')).toBeNull();
    });
    it('reads unknown and prototype-named fighter ids as plain unknowns', () => {
        for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'nobody']) {
            expect(bespokeSpecialId(id), id).toBeNull();
            expect(specialFamily(id), id).toBe('martial');
            expect(projectileFamily(id), id).toBe('energy');
            for (const sound of fighterSoundIds(id)) expect(ids.has(sound), sound).toBe(true);
        }
    });
});
