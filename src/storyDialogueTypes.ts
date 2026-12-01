/** Shapes of the approved story script. Player-facing strings live in storyDialogueData.ts. */

export interface SpokenLine {
    speaker: string;
    text: string;
    aside?: string;
}

export interface BoutScript {
    label: string;
    preFight: SpokenLine[];
    exchange: SpokenLine[];
    barks: SpokenLine[];
    win: SpokenLine | null;
    lose: SpokenLine | null;
    loseP1: SpokenLine | null;
    after: SpokenLine[];
    onScreen: string[];
    pickups: string[];
    dave: SpokenLine[];
}

export interface EncounterScript {
    id: string;
    title: string;
    bouts: BoutScript[];
}

export interface BeatScript {
    id: string;
    title: string;
    lines: SpokenLine[];
    returnLines: SpokenLine[];
    onScreen: string[];
    dave: SpokenLine[];
    pickups?: string[];
}

export interface StoryDialogueData {
    pools: {
        controlledIntro: string[];
        chapterIntro: Record<string, string[]>;
        highPre: string[];
        highWin: string[];
        freedWin: string[];
        duoFreed: string;
        grippedLose: string[];
        chapterLose: Record<string, string[]>;
        highLose: string[];
        davePre: string[];
        daveWin: string[];
        daveLose: string[];
    };
    encounters: EncounterScript[];
    beats: BeatScript[];
    proposed: BeatScript[];
}
