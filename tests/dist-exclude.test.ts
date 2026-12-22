// The build leaves out story panels no cutscene shows (A-5). Comparing with the catalogue catches both mistakes:
// a new unused panel that would ship, and a panel that is back in use but still left out.
import {readdirSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {cutscenes} from '../src/storyCutsceneCatalog';
import {DIST_EXCLUDE} from '../vite.config';

describe('story panels left out of the build', () => {
    it('are exactly the panels no cutscene shows', () => {
        const story = new URL('../public/story/', import.meta.url);
        const shown = new Set(Object.values(cutscenes).flatMap(({script}) => script.panels.map(panel => `story/${script.folder}/${panel.art}.webp`)));
        const files = readdirSync(story, {withFileTypes: true}).filter(entry => entry.isDirectory())
            .flatMap(({name}) => readdirSync(new URL(name + '/', story)).map(panel => `story/${name}/${panel}`));
        expect(files.length).toBeGreaterThan(shown.size);
        expect(DIST_EXCLUDE.filter(path => /^story\/[^/]+\//.test(path)).sort()).toEqual(files.filter(file => !shown.has(file)).sort());
    });
});
