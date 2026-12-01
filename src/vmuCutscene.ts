import type { StoryCutscene } from './storyCutscene';

export const beforeVMU: StoryCutscene = {
    folder: "vmu",
    speaker: "VMU",
    panels: [
        {
            art: "11-wall",
            description: "VMU floats at the closed gate beneath a violet eclipse.",
            line: "You weren’t supposed to get this far. Not in this build.",
        },
        {
            art: "12-walls",
            description: "Colors from the earlier rooms flicker across his blank screen.",
            line: "I wrote half the walls you’ve been walking through.",
        },
        {
            art: "13-order",
            description: "He tips forward into a fighting hover.",
            line: "Everything here runs through me. Including the door. Not including you.",
        },
    ],
};
