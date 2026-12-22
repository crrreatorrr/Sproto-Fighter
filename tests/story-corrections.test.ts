import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {PLAYABLE_FIGHTERS, ROSTER} from '../src/core';
import {BELT_OPPONENT} from '../src/hub/config';
import {STORY_ENCOUNTERS} from '../src/storyProgress';
import {storyDialogueData} from '../src/storyDialogueData';
import {FREED_RIVAL, STORY_PLACE_WORDS, correctStoryDialogue} from '../src/storyDialogueCorrections';
import {STORY_DIALOGUE_SAVE_KEY, arrivalDialogue, clearDialogue, createDialogueJournal, encounterScript, resultDialogue} from '../src/storyDialogue';

const spoken = (id: string) => encounterScript(id)!.bouts.flatMap(bout =>
    [...bout.preFight, ...bout.exchange, ...bout.barks, bout.win, bout.lose, bout.loseP1, ...bout.after, ...bout.dave].flatMap(line => line ? [line.text] : []));
const stages = [...new Set(STORY_ENCOUNTERS.map(encounter => encounter.stage))];

describe('story script corrections', () => {
    it('tells of the Tidebreaker Belt at the first fight, where it is won, and nowhere else (C1)', () => {
        const EARNED = 'TIDEBREAKER BELT EARNED.';
        const first = resultDialogue(STORY_ENCOUNTERS[0].id, 0, 'trenches', 'win', 'highsproto');
        expect(STORY_ENCOUNTERS[0].opponent).toBe(BELT_OPPONENT);
        expect(first.onScreen).toEqual([EARNED]);
        expect(first.aftermath.slice(-2).map(line => line.speaker)).toEqual(['Yannix', 'High Sproto']);
        expect(clearDialogue('trenches')).toEqual({lines: [], onScreen: [], pickups: []});
        for (const encounter of STORY_ENCOUNTERS.slice(1)) for (const wave of encounter.opponents.keys())
            expect(resultDialogue(encounter.id, wave, encounter.stage, 'win', 'highsproto').onScreen).not.toContain(EARNED);
        expect(resultDialogue(STORY_ENCOUNTERS[0].id, 0, 'trenches', 'lose', 'highsproto').onScreen).toEqual([]);
    });

    it('keeps every keepsake where it was, and an old journal grants none of them twice', () => {
        const pickups = (data: typeof storyDialogueData) => [
            ...data.encounters.flatMap(encounter => encounter.bouts.map(bout => [encounter.id, bout.pickups])),
            ...data.beats.map(beat => [beat.id, beat.pickups ?? []]),
        ];
        expect(pickups(correctStoryDialogue(storyDialogueData))).toEqual(pickups(storyDialogueData));
        const old = JSON.stringify({version: 4, seen: ['opening', 'clear:trenches', 'arrival:circuit'], knowledge: ['Burnt Lantern', 'Dimmed Glow Shard']});
        let stored = old;
        const journal = createDialogueJournal({getItem: key => key === STORY_DIALOGUE_SAVE_KEY ? stored : null, setItem: (_, value) => { stored = value; }});
        expect(journal.snapshot()).toEqual(JSON.parse(old));
        for (const name of resultDialogue('story-v1-zephyr', 0, 'hatchery', 'win').pickups) expect(journal.grant(name)).toBe(false);
        expect(stored).toBe(old);
    });

    it('has a line only from someone who can be there (C10)', () => {
        const names = new Set(PLAYABLE_FIGHTERS.map(id => ROSTER[id].name));
        const closer = (stage: string) => ROSTER[STORY_ENCOUNTERS.filter(encounter => encounter.stage === stage).at(-1)!.opponents.at(-1)!].name;
        for (const [index, stage] of stages.entries()) {
            for (const line of [...arrivalDialogue(stage, 'arrival').lines, ...arrivalDialogue(stage, 'return').lines,
                // The Trenches clear is held for the owner, with Halloween 2008 in it.
                ...(stage === 'trenches' ? [] : clearDialogue(stage).lines)]) {
                expect(line.speaker).not.toBe(FREED_RIVAL);
                if (line.speaker === '' || line.speaker === 'The Voice' || line.speaker === 'High Sproto') continue;
                expect(names.has(line.speaker), `${stage}: ${line.speaker}`).toBe(true);
                expect([closer(stage), index ? closer(stages[index - 1]) : ''], `${stage}: ${line.text}`).toContain(line.speaker);
            }
        }
        const says = (recruited?: () => boolean) => arrivalDialogue('circuit', 'arrival', 'highsproto', recruited).lines.map(line => line.speaker);
        expect(says()).not.toContain('Halloween 2008');
        expect(says(() => true)).toContain('Halloween 2008');
    });

    it('swaps only phrases the approved script contains, and none is left (C2)', () => {
        const approved = new Map(storyDialogueData.encounters.map(encounter => [encounter.id, encounter]));
        for (const [id, words] of Object.entries(STORY_PLACE_WORDS)) {
            const written = JSON.stringify(approved.get(id)?.bouts.map(bout => ({...bout, label: ''})) ?? '');
            for (const [from] of words) {
                expect(written.includes(from), `${id}: "${from}"`).toBe(true);
                expect(spoken(id).some(text => text.includes(from)), `${id}: "${from}" is still there`).toBe(false);
            }
        }
        expect(spoken('story-v1-cryptoboy')).toContain('Boy stays on the boat.');
        expect(spoken('story-v1-crapto')).toContain('Worst name in the club. Still walking.');
    });

    it('retells the encounters built on another place for the one they are fought in (C2)', () => {
        const elsewhere: Record<string, RegExp> = {
            circuit: /yacht|\bdock|\bship\b|aboard|\bparty\b/i,
            ranch: /\bcrown|\bkneel|\bknees\b|throne|\bcourt\b|\bbows?\b|plaque/i,
            throne: /\bbooth\b|\btabs?\b|last call|napkin/i,
            bar: /hatch|\beggs?\b|\btray\b|cooked|\bmud\b|\brain\b|trench/i,
            hatchery: /\bcity\b|marina/i,
        };
        for (const number of [50, 119, 120, 121, 133, 135, 140, 157, 168, 179, 193, 195, 212, 241]) {
            const encounter = STORY_ENCOUNTERS[number - 1];
            const written = storyDialogueData.encounters.find(({id}) => id === encounter.id)!;
            expect(JSON.stringify(written.bouts), `${number}`).toMatch(elsewhere[encounter.stage]);
            for (const text of spoken(encounter.id)) expect(text, `${number}`).not.toMatch(elsewhere[encounter.stage]);
        }
        // The cutscene after 241 shows these words, so the fight keeps them.
        expect(spoken('story-v1-zepump')).toContain('All that neon and it was just a doorframe. I can smell salt past it.');
    });

    it('leaves no script markup, missing speaker or "a almost" (C6, C7, C10)', () => {
        for (const encounter of STORY_ENCOUNTERS) {
            const script = encounterScript(encounter.id);
            if (!script) continue;
            for (const bout of script.bouts) {
                expect(bout.win?.speaker, encounter.id).toBeTruthy();
                expect(bout.lose?.speaker, encounter.id).toBeTruthy();
            }
            for (const text of spoken(encounter.id)) {
                expect(text).not.toMatch(/\*\(|\)\*|" | "$/);
                expect(text).not.toMatch(/\ba [aeio]\w/i);
            }
        }
        const artchick = encounterScript('story-v3-gauntlet-sproto865+sproto943')!.bouts[1].after;
        expect(artchick.slice(0, 2).map(line => line.text)).toEqual(['Fine. Look.', "That's not mine. I only copy. Nick and Juicy made you."]);
        expect(encounterScript(STORY_ENCOUNTERS[104].id)!.bouts[0].win!.speaker).toBe('(Da,vid) DC');
    });

    it('leaves the generated script itself as the writer approved it', () => {
        expect(readFileSync(new URL('../src/storyDialogueData.ts', import.meta.url), 'utf8')).toContain('Generated from the approved');
        expect(storyDialogueData.beats.find(beat => beat.id === 'clear:trenches')!.onScreen).toEqual(['TIDEBREAKER BELT EARNED.']);
    });
});
