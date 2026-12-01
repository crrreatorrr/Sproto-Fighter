import type { StoryCutscene } from './storyCutscene';

export const afterVMU: StoryCutscene = {
    folder: "vmu-after",
    speaker: "VMU",
    panels: [
        {
            art: "11-low",
            description: "VMU hovers low above the gold-inlaid deck.",
            line: "I’m tired.",
        },
        {
            art: "12-split",
            description: "A thin white crack splits the gate ring.",
            line: "Door’s open. I already regret it.",
        },
        {
            art: "13-key",
            description: "A plain metal key lies before the flickering slit.",
            line: "Ok, enough. I’ll send you to your maker.",
        },
    ],
};
