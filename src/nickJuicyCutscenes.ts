import type { StoryCutscene } from './storyCutscene';

export const beforeNickJuicy: StoryCutscene = {
    folder: "nick-juicy",
    speaker: "Nick",
    panels: [
        {
            art: "11-threshold",
            speaker: "",
            description: "Empty violet stone overlooks the Verse threshold.",
            line: "Past here, there’s a door, or there isn’t.",
        },
        {
            art: "12-meet",
            speaker: "Nick",
            description: "Nick and Juicy wait on the red-sun causeway.",
            line: "Took you long enough. Juicy said you’d come.",
        },
        {
            art: "13-glove",
            speaker: "Nick",
            description: "Nick’s red glove rises in front of Juicy.",
            line: "I draw the little guys. Not a mind.",
        },
        {
            art: "14-first",
            speaker: "Nick",
            description: "Nick steps forward while Juicy hangs back.",
            line: "Beat me and ask Juicy. I’ll go first.",
        },
    ],
};

export const afterNickJuicy: StoryCutscene = {
    folder: "nick-juicy",
    speaker: "Nick",
    panels: [
        {
            art: "15-out",
            description: "Nick sits on his dragon beside Juicy and the empty shell.",
            line: "Not me. I drew the little guys.",
        },
        {
            art: "16-doodle",
            speaker: "Juicy",
            description: "Juicy shows a scrap of paper with a winking gremlin.",
            line: "We drew the gremlins. The little ones. Not you. You’re a different thing.",
        },
        {
            art: "17-loud",
            speaker: "Juicy",
            description: "The pair look down the empty road toward ice-blue light.",
            line: "It’s Morelight. Has to be. Good luck. He’s loud.",
        },
    ],
};
