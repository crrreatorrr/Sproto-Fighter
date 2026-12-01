import {describe, expect, it} from 'vitest';
import {STORY_ENCOUNTERS} from '../src/storyProgress';
import {STORY_SAVE_KEY} from '../src/storyProgress';
import {
    CAMPAIGN_MAP_TITLE,
    CAMPAIGN_WIN_TITLE,
    arrivalDialogue,
    beatScript,
    encounterScript,
    endingDialogue,
    fightBark,
    menuLine,
    pickText,
    previewLines,
    proposedQuestIds,
    resultDialogue,
    versusQuote,
} from '../src/storyDialogue';
import {STORY_DIALOGUE_SAVE_KEY, createDialogueJournal} from '../src/storyDialogueSave';
import {storyDialogueData} from '../src/storyDialogueData';

function everyLine(value: unknown, out: string[] = []): string[] {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach(item => everyLine(item, out));
    else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) if (!['id', 'title', 'label'].includes(key)) everyLine(item, out);
    }
    return out;
}

describe('story dialogue', () => {
    it('covers every live encounter and keeps proposed quests off the route', () => {
        const uncovered = STORY_ENCOUNTERS.filter(encounter => !encounterScript(encounter.id));
        expect(storyDialogueData.encounters).toHaveLength(247);
        expect(uncovered.map(encounter => encounter.id)).toEqual(['story-v1-stonedalabamahuman']);
        expect(versusQuote(uncovered[0].id, 0, uncovered[0].stage).text.length).toBeGreaterThan(0);
        expect(resultDialogue(uncovered[0].id, 0, uncovered[0].stage, 'win').quotes[0].text.length).toBeGreaterThan(0);
        for (const encounter of STORY_ENCOUNTERS) {
            const script = encounterScript(encounter.id);
            if (!script) continue;
            expect(script!.bouts.length).toBeGreaterThan(0);
            for (const bout of script!.bouts) {
                expect(bout.preFight.length, encounter.id).toBeGreaterThan(0);
                expect(bout.win?.text, encounter.id).toBeTruthy();
                expect(bout.lose?.text, encounter.id).toBeTruthy();
            }
        }
        const ids = new Set(proposedQuestIds());
        expect(ids.size).toBe(46);
        for (const id of ids) expect(STORY_ENCOUNTERS.some(encounter => encounter.id === id)).toBe(false);
    });

    it('does not name the Egregore, the Printer, or call a sproto a robot', () => {
        const lines = everyLine(storyDialogueData);
        const maker = lines.filter(line => /maker/i.test(line));
        expect(maker).toEqual(["Ok, enough. I'll send you to your maker."]);
        for (const line of lines) {
            expect(line).not.toMatch(/egregore|printer|\brobots?\b/i);
        }
    });

    it('plays the opening, a named rival, a gauntlet bout, and the arena win line', () => {
        const opening = arrivalDialogue('trenches', 'opening', 'highsproto');
        expect(opening.lines.map(line => line.text)).toContain('Even I feel... borrowed.');
        expect(opening.onScreen).toContain('KNOCK THEM DOWN. SET THEM FREE.');
        expect(arrivalDialogue('trenches', 'opening', 'bront').lines[0].speaker).toBe('Fat Head Dave');

        const halloween = encounterScript('story-v1-zephyr')!;
        expect(halloween.bouts[0].preFight.map(line => line.text)).toContain(versusQuote('story-v1-zephyr', 0, 'hatchery').text);
        expect(previewLines('story-v1-zephyr', 0, 'hatchery', 'bront').some(line => line.speaker === 'Fat Head Dave')).toBe(true);
        const won = resultDialogue('story-v1-zephyr', 0, 'hatchery', 'win', 'highsproto');
        expect(won.quotes[0].text).toBe("Lantern's out. I can see past it.");
        expect(won.pickups).toEqual(['Burnt Lantern', 'Dimmed Glow Shard']);
        expect(won.onScreen).toContain('SPROTO FREED.');

        const art = resultDialogue('story-v3-gauntlet-sproto865+sproto943', 1, 'hatchery', 'win');
        expect(art.quotes[0].text).toMatch(/sketch/i);
        expect(art.pickups).toContain("Artchick's Sketch");

        const ending = endingDialogue(false);
        expect(ending.onScreen).toContain(CAMPAIGN_WIN_TITLE);
        expect(ending.lines.some(line => line.speaker === 'Halloween 2008')).toBe(true);
        expect(ending.lines.some(line => line.text === 'Find me.')).toBe(true);
        expect(endingDialogue(true).lines[0].speaker).toBe('Fat Head Dave');
        expect(CAMPAIGN_MAP_TITLE).toBe('The road to Verse Gate');
        expect(CAMPAIGN_WIN_TITLE).toBe('Congratulations! You beat Sproto Arena!');
    });

    it('falls back to the shared pools and does not repeat the last pick', () => {
        const first = versusQuote('missing-encounter', 0, 'circuit').text;
        expect(storyDialogueData.pools.controlledIntro.concat(...Object.values(storyDialogueData.pools.chapterIntro))).toContain(first);
        const bark = fightBark('missing-encounter', 0, 'circuit', 'highsproto');
        expect(bark.speaker).toBe('High Sproto');
        expect(storyDialogueData.pools.highPre).toContain(bark.text);
        const pool = ['one', 'two', 'three'];
        const seen = [pickText(pool, 'repeat-test', () => 0)];
        seen.push(pickText(pool, 'repeat-test', () => 0));
        expect(seen[0]).not.toBe(seen[1]);
        expect(menuLine('god-mode')?.speaker).toBe('High Sproto');
        expect(menuLine('journey')?.text).toMatch(/already drawn/i);
        expect(beatScript('arrival:circuit')?.lines.length).toBeGreaterThan(0);
    });

    it('stores new flags in a new save revision and leaves the story key untouched', () => {
        const writes = new Map<string, string>();
        writes.set(STORY_SAVE_KEY, JSON.stringify({version: 3, cleared: ['story-v1-mox'], unlocked: [], godModeUnlocked: false}));
        const journal = createDialogueJournal({
            getItem: key => writes.get(key) ?? null,
            setItem: (key, value) => { writes.set(key, value); },
        });
        expect(journal.grant('Burnt Lantern')).toBe(true);
        expect(journal.grant('Burnt Lantern')).toBe(false);
        expect(journal.mark('opening')).toBe(true);
        expect(journal.seen('opening')).toBe(true);
        const saved = JSON.parse(writes.get(STORY_DIALOGUE_SAVE_KEY) ?? 'null') as {version: number; knowledge: string[]; seen: string[]};
        expect(saved.version).toBe(4);
        expect(saved.knowledge).toEqual(['Burnt Lantern']);
        expect(saved.seen).toEqual(['opening']);
        expect(JSON.parse(writes.get(STORY_SAVE_KEY) ?? 'null')).toEqual({version: 3, cleared: ['story-v1-mox'], unlocked: [], godModeUnlocked: false});
        const restored = createDialogueJournal({getItem: key => writes.get(key) ?? null, setItem: (key, value) => { writes.set(key, value); }});
        expect(restored.hasKnowledge('Burnt Lantern')).toBe(true);
        expect(createDialogueJournal({getItem: () => JSON.stringify({version: 3, knowledge: ['nope']}), setItem() {}}).snapshot().knowledge).toEqual([]);
    });
});
