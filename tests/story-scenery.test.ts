import {afterEach, describe, expect, it, vi} from 'vitest';
import {STAGE_ZONES, stageZone} from '../src/stageGroups';
import {STORY_LOCATIONS, setStorySceneryChoice, storyLocationForEncounter, storySceneryChoices} from '../src/stageVariants';
import {STORY_ENCOUNTERS} from '../src/storyProgress';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('story scenery', () => {
    it('offers every scene in the chooser of its zone (A-2)', () => {
        const offered = STAGE_ZONES.flatMap(zone => storySceneryChoices(zone.id).map(location => location.id));
        expect([...offered].sort()).toEqual(STORY_LOCATIONS.map(location => location.id).sort());
        for (const zone of STAGE_ZONES) for (const location of storySceneryChoices(zone.id)) expect(stageZone(location.stage)).toBe(zone.id);
        const encounter = STORY_ENCOUNTERS.find(item => item.stage === 'throne')!;
        const castle = STORY_LOCATIONS.find(location => location.stage === 'castle')!;
        setStorySceneryChoice('throne', castle.id);
        expect(storyLocationForEncounter(encounter, STORY_ENCOUNTERS)).toBe(castle);
        setStorySceneryChoice('throne', '');
        expect(() => setStorySceneryChoice('yacht', castle.id)).toThrow();
    });

    it('releases old scenery but never the active one, and reloads a released one (E15)', async () => {
        vi.resetModules();
        const requested: string[] = [];
        vi.stubGlobal('document', {querySelector: () => null});
        vi.stubGlobal('Image', class { onload = () => {}; onerror = () => {}; set src(url: string) { requested.push(url); queueMicrotask(() => this.onload()); } });
        const variants = await import('../src/stageVariants');
        const ctx = {save() {}, restore() {}, drawImage() {}} as unknown as CanvasRenderingContext2D;
        const drawable = () => variants.STORY_LOCATIONS.filter(location => variants.drawStoryLocation(ctx, location)).map(location => location.id);
        const [active, ...others] = variants.STORY_LOCATIONS;
        await variants.loadStoryLocation(active);
        variants.setActiveStoryLocation(active);
        for (const location of others.slice(0, 40)) {
            await variants.loadStoryLocation(location);
            expect(variants.drawActiveStoryLocation(ctx)).toBe(true);
            expect(variants.drawStoryLocation(ctx, location)).toBe(true);
            expect(drawable().length).toBeLessThanOrEqual(variants.STORY_IMAGE_CACHE);
        }
        expect(drawable()).toHaveLength(variants.STORY_IMAGE_CACHE);
        const before = requested.length;
        await variants.loadStoryLocation(others[0]);
        expect(requested).toHaveLength(before + 1);
        expect(variants.drawStoryLocation(ctx, others[0])).toBe(true);
    });
});
