import {PLAYABLE_FIGHTERS, ROSTER, type PlayableFighterId} from './core';
import {storyDialogueData} from './storyDialogueData';
import {FREED_RIVAL, correctStoryDialogue} from './storyDialogueCorrections';
import {STORY_ENCOUNTERS} from './storyProgress';
import type {StageId} from './stage';
import type {BeatScript, BoutScript, EncounterScript, SpokenLine} from './storyDialogueTypes';

export type {SpokenLine, EncounterScript, BoutScript, BeatScript};
export {STORY_DIALOGUE_SAVE_KEY, createDialogueJournal, gameDialogueJournal} from './storyDialogueSave';

const data = correctStoryDialogue(storyDialogueData);
const byId = new Map(data.encounters.map(encounter => [encounter.id, encounter]));
const beats = new Map(data.beats.map(beat => [beat.id, beat]));
const lastPick = new Map<string, number>();

const INTRO_CHAPTER: Record<string, string> = {
    trenches: 'Mudline Trenches',
    circuit: 'Circuit Gate',
    yacht: 'Tidebreak Marina',
    ranch: 'Sproto Ranch',
    throne: 'Crown Relay Chamber',
    bar: 'HPOS10i Club (Bar)',
    hatchery: 'The Hatchery',
    verse: 'Verse Gate',
};
const LOSE_CHAPTER: Record<string, string> = {
    trenches: 'Trenches',
    circuit: 'Circuit',
    yacht: 'Marina',
    ranch: 'Ranch',
    throne: 'Crown',
    bar: 'Club',
    hatchery: 'Hatchery',
    verse: 'Verse',
};

const FAT_HEAD_DAVE = 'bront';

export function isFatHeadDave(fighterId: string | undefined): boolean {
    return fighterId === FAT_HEAD_DAVE;
}

export function encounterScript(id: string): EncounterScript | undefined {
    return byId.get(id);
}

export function beatScript(id: string): BeatScript | undefined {
    return beats.get(id);
}

/** Proposed side quests stay in the script. They are not encounters and do not gate the route. */
export function proposedQuestIds(): readonly string[] {
    return data.proposed.map(quest => quest.id);
}

export function pickText(lines: readonly string[], key: string, random: () => number = Math.random): string {
    if (!lines.length) return '';
    if (lines.length === 1) return lines[0];
    let index = Math.floor(random() * lines.length) % lines.length;
    if (index < 0) index = 0;
    const previous = lastPick.get(key);
    if (index === previous) index = (index + 1) % lines.length;
    lastPick.set(key, index);
    return lines[index];
}

function say(speaker: string, text: string): SpokenLine {
    return {speaker, text};
}

function boutOf(id: string, wave: number): BoutScript | undefined {
    const script = byId.get(id);
    if (!script?.bouts.length) return undefined;
    return script.bouts[Math.min(Math.max(0, wave), script.bouts.length - 1)];
}

function daveWinLine(bout: BoutScript | undefined): SpokenLine | undefined {
    return bout?.dave.find(line => line.speaker === 'Fat Head Dave' && /win|after/i.test(line.aside ?? ''));
}

function daveExchange(bout: BoutScript | undefined): SpokenLine[] {
    return (bout?.dave ?? []).filter(line => !(line.speaker === 'Fat Head Dave' && /win|after/i.test(line.aside ?? '')));
}

function pickIndex(length: number, key: string): number {
    if (length <= 1) return 0;
    const picked = Number(pickText(Array.from({length}, (_, index) => String(index)), key));
    return Number.isInteger(picked) && picked >= 0 && picked < length ? picked : 0;
}

export function versusQuote(encounterId: string, wave: number, stage: string): SpokenLine {
    const unique = boutOf(encounterId, wave)?.preFight ?? [];
    if (unique.length) return unique[pickIndex(unique.length, `${encounterId}:${wave}:pre`)];
    const pool = [...data.pools.controlledIntro, ...(data.pools.chapterIntro[INTRO_CHAPTER[stage] ?? ''] ?? [])];
    return say('Rival', pickText(pool, `pool:intro:${stage}`) || data.pools.controlledIntro[0] || '');
}

export function previewLines(encounterId: string, wave: number, stage: string, playerId?: string): SpokenLine[] {
    const bout = boutOf(encounterId, wave);
    const quote = versusQuote(encounterId, wave, stage);
    const lines = [quote];
    if (isFatHeadDave(playerId)) {
        const dave = daveExchange(bout);
        if (dave.length) lines.push(...dave);
        else lines.push(say('Fat Head Dave', pickText(data.pools.davePre, 'pool:dave-pre')));
        return lines.filter(line => line.text);
    }
    if (bout?.exchange.length) lines.push(...bout.exchange);
    else lines.push(say('High Sproto', pickText(data.pools.highPre, 'pool:high-pre')));
    return lines.filter(line => line.text);
}

export function fightBark(encounterId: string, wave: number, stage: string, playerId?: string): SpokenLine {
    const bout = boutOf(encounterId, wave);
    const barks = bout?.barks ?? [];
    if (barks.length) {
        const line = barks[pickIndex(barks.length, `${encounterId}:${wave}:bark`)];
        if (line && isFatHeadDave(playerId) && line.speaker === 'High Sproto') {
            return say('Fat Head Dave', pickText(data.pools.davePre, 'pool:dave-bark'));
        }
        if (line) return line;
    }
    if (isFatHeadDave(playerId)) return say('Fat Head Dave', pickText(data.pools.davePre, 'pool:dave-bark'));
    return say('High Sproto', pickText(data.pools.highPre, `pool:bark:${stage}`));
}

export interface ResultDialogue {
    quotes: SpokenLine[];
    aftermath: SpokenLine[];
    onScreen: string[];
    pickups: string[];
}

export function resultDialogue(encounterId: string, wave: number, stage: string, outcome: 'win' | 'lose' | 'draw', playerId?: string, paired = false): ResultDialogue {
    const bout = boutOf(encounterId, wave);
    const dave = isFatHeadDave(playerId);
    if (outcome === 'win') {
        const quote = bout?.win ?? say(paired ? 'Rival' : 'Rival', paired && data.pools.duoFreed ? data.pools.duoFreed : pickText(data.pools.freedWin, 'pool:freed'));
        const aftermath = (bout?.after ?? []).filter(line => !(dave && line.speaker === 'High Sproto'));
        if (dave) {
            const own = daveWinLine(bout) ?? say('Fat Head Dave', pickText(data.pools.daveWin, 'pool:dave-win'));
            if (own.text) aftermath.push(own);
        }
        return {quotes: quote.text ? [quote] : [], aftermath, onScreen: [...(bout?.onScreen ?? [])], pickups: [...(bout?.pickups ?? [])]};
    }
    const rival = bout?.lose ?? say('Rival', pickText([...data.pools.grippedLose, ...(data.pools.chapterLose[LOSE_CHAPTER[stage] ?? ''] ?? [])], `pool:lose:${stage}`));
    const hero = dave
        ? say('Fat Head Dave', pickText(data.pools.daveLose, 'pool:dave-lose'))
        : bout?.loseP1 ?? say('High Sproto', pickText(data.pools.highLose, 'pool:high-lose'));
    return {quotes: [rival, hero].filter(line => line.text), aftermath: [], onScreen: [], pickups: []};
}

function voiceQuiet(line: SpokenLine): SpokenLine {
    return /no attribution/i.test(line.aside ?? '') ? {speaker: '', text: line.text} : line;
}

/** Names the "Freed rival" lines after the last rival beaten before `before` on the route. */
function nameFreedRival(lines: SpokenLine[], before: number): SpokenLine[] {
    const rival = STORY_ENCOUNTERS[before - 1]?.opponents.at(-1);
    return lines.flatMap(line => line.speaker !== FREED_RIVAL ? [line] : rival ? [{...line, speaker: ROSTER[rival].name}] : []);
}

/** Lines marked "if recruited" stay out unless their speaker has joined. */
function speakerPresent(line: SpokenLine, recruited: (id: PlayableFighterId) => boolean): boolean {
    if (!/recruited/i.test(line.aside ?? '')) return true;
    return PLAYABLE_FIGHTERS.some(id => ROSTER[id].name === line.speaker && recruited(id));
}

export function arrivalDialogue(stage: string, kind: 'opening' | 'arrival' | 'return', playerId?: string, recruited: (id: PlayableFighterId) => boolean = () => false): {lines: SpokenLine[]; onScreen: string[]} {
    if (stage === 'trenches' && kind === 'opening') {
        const opening = beats.get('opening');
        const lines = isFatHeadDave(playerId) ? (opening?.dave ?? []) : (opening?.lines ?? []);
        return {lines: lines.map(voiceQuiet), onScreen: [...(opening?.onScreen ?? [])]};
    }
    const beat = beats.get(kind === 'return' ? `arrival:${stage}` : kind === 'opening' ? 'opening' : `arrival:${stage}`);
    if (!beat) return {lines: [], onScreen: []};
    const source = kind === 'return' && beat.returnLines.length ? beat.returnLines : beat.lines;
    const lines = nameFreedRival(source.filter(line => speakerPresent(line, recruited)), STORY_ENCOUNTERS.findIndex(encounter => encounter.stage === stage));
    return {lines: lines.map(voiceQuiet), onScreen: kind === 'return' ? [] : [...beat.onScreen]};
}

export function clearDialogue(stage: string): {lines: SpokenLine[]; onScreen: string[]; pickups: string[]} {
    const beat = beats.get(`clear:${stage}`);
    if (!beat) return {lines: [], onScreen: [], pickups: []};
    const lines = nameFreedRival(beat.lines, STORY_ENCOUNTERS.map(encounter => encounter.stage).lastIndexOf(stage as StageId) + 1);
    return {lines: lines.map(voiceQuiet), onScreen: [...beat.onScreen], pickups: [...(beat.pickups ?? [])]};
}

export function endingDialogue(playerIsDave: boolean): {lines: SpokenLine[]; onScreen: string[]; pickups: string[]} {
    const ending = beats.get('ending');
    const lines = (ending?.lines ?? []).map(line => {
        if (line.speaker === 'Fat Head Dave' && !playerIsDave) return {...line, speaker: 'Halloween 2008'};
        return line;
    }).map(voiceQuiet);
    return {lines, onScreen: [...(ending?.onScreen ?? ['Congratulations! You beat Sproto Arena!'])], pickups: [...(ending?.pickups ?? [])]};
}

/** Optional one-liners. Dave companion asides stay out until they are confirmed. */
export function menuLine(id: 'journey' | 'free-play' | 'cpu' | 'practice' | 'god-mode' | 'return-hub'): SpokenLine | null {
    const beat = beats.get(id);
    const line = beat?.lines.find(item => item.speaker === 'High Sproto');
    return line ? {speaker: line.speaker, text: line.text} : null;
}

export function hubUnlockLine(fighterId: string): SpokenLine | null {
    const beat = beats.get(fighterId === 'captain' ? 'hub:captain' : fighterId === 'sproto1870' ? 'hub:sproto1870' : '');
    return beat?.lines[0] ?? null;
}

export const CAMPAIGN_MAP_TITLE = 'The road to Verse Gate';
export const CAMPAIGN_WIN_TITLE = 'Congratulations! You beat Sproto Arena!';
