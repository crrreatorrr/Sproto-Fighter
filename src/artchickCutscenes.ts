import type { StoryCutscene } from './storyCutscene';

export const ARTCHICK = 'sproto943';

export const beforeArtchick: StoryCutscene = {
    folder: "artchick",
    speaker: "Artdude",
    panels: [
        {
            art: "11-not-mine",
            description: "Artdude offers Artchick a closed sketchbook among the eggs.",
            line: "Origins? I don’t do origins. She does.",
        },
        {
            art: "12-lines",
            speaker: "Artchick",
            description: "Artchick turns the drawing toward herself.",
            line: "I’ve seen every sketch that walked out of here. Not where the eggs come from.",
        },
        {
            art: "13-guard",
            speaker: "Artchick",
            description: "She tucks the book close and raises her guard.",
            line: "Hold still. I know those lines. Win, and I’ll show you the sketch.",
        },
    ],
};

export const afterArtchick: StoryCutscene = {
    folder: "artchick",
    speaker: "Artchick",
    panels: [
        {
            art: "14-down",
            description: "Cracks in Artchick’s armor reveal her red jacket.",
            line: "Keep the sketch. It’s already wrong, and it’s already you.",
        },
        {
            art: "15-copy",
            description: "Artchick holds two sheets with their drawings turned away.",
            line: "That’s not mine. I only copy.",
        },
        {
            art: "16-doodles",
            description: "She points past scattered doodles toward the violet opening.",
            line: "Nick and Juicy drew these lines. Not the place you’re standing in. Past the Verse Gate. Follow the doodles.",
        },
    ],
};
