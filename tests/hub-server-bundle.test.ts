/**
 * The hub embeds the ES2015 IIFE bundle of src/net/serverEntry.ts (scripts/build-sim-bundle.mjs) as
 * the global SprotoSim. FIGHT-001 (QA 2026-12-07): the hub's input stream check had a 4095 literal
 * and dropped every batch with the Block bit (4096); it should read SprotoSim.ALL_INPUTS instead.
 */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';
import { A, ALL_INPUTS } from '../src/core';
import * as serverEntry from '../src/net/serverEntry';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('hub server bundle exports', () => {
    it('exports ALL_INPUTS, every input bit set, Block included', () => {
        expect(serverEntry.ALL_INPUTS).toBe(ALL_INPUTS);
        expect(ALL_INPUTS).toBe(8191);
        for (const bit of Object.values(A)) expect(ALL_INPUTS & bit).toBe(bit);
        expect(ALL_INPUTS & A.block).toBe(4096);
    });

    it('exposes ALL_INPUTS on the SprotoSim global the hub loads', () => {
        const code = esbuild.buildSync({
            entryPoints: [join(root, 'src/net/serverEntry.ts')], bundle: true, write: false, format: 'iife', globalName: 'SprotoSim',
            target: 'es2015', platform: 'neutral', logLevel: 'silent', legalComments: 'none', absWorkingDir: root,
        }).outputFiles[0].text;
        const sim = new Function(code + '\nreturn SprotoSim;')() as typeof serverEntry;
        expect(sim.ALL_INPUTS).toBe(8191);
        expect(Object.keys(sim).sort()).toEqual(['ALL_INPUTS', 'MAX_LOG_FRAMES', 'PLAYABLE_FIGHTERS', 'checkLog', 'createState', 'decodeInputs', 'encodeInputs', 'hashState', 'replayMatch', 'step']);
    });
});
