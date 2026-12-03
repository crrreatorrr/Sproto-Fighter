import type { StoryCutscene } from './storyCutscene';

export const circuitArrival: StoryCutscene = {
    folder: "circuit",
    speaker: "SISMA",
    panels: [
        {
            art: "01-street",
            description: "SISMA steps out of the crowd on a cyan avenue.",
            line: "Everybody’s walking the same street.",
        },
        {
            art: "02-leash",
            speaker: "",
            description: "SISMA looks up from a repeating tile at a magenta shimmer.",
            line: "Back in line.",
        },
    ],
};

export const marinaArrival: StoryCutscene = {
    folder: "yacht-arrival",
    speaker: "saburdo",
    panels: [
        {
            art: "01-lights",
            description: "Saburdo watches the short pier from the yacht party.",
            line: "They look happy.",
        },
        {
            art: "02-nodock",
            description: "The last plank ends above three repeating waves.",
            line: "There’s no dock. That’s the first lie.",
        },
    ],
};

export const ranchArrival: StoryCutscene = {
    folder: "ranch",
    speaker: "Osho",
    panels: [
        {
            art: "01-sun",
            description: "Osho watches the sun above the barn.",
            line: "Nice light.",
        },
        {
            art: "02-fence",
            description: "A hand rests on a fence post under the same fixed sun.",
            line: "It’s not going anywhere, is it.",
        },
        {
            art: "03-far-show",
            description: "Amber light and a horn fill the open barn door.",
            line: "Somebody hosts a show out here. Loud guy. You’ll hear him before you see him.",
        },
    ],
};

export const throneArrival: StoryCutscene = {
    folder: "throne",
    speaker: "Berserk",
    panels: [
        {
            art: "01-hall",
            description: "Berserk kneels in front of the courtiers under a cracked crown.",
            line: "That’s a lot of crown for one room.",
        },
        {
            art: "02-no",
            speaker: "",
            description: "Gold rings hang over the empty aisle.",
            line: "Kneel.",
        },
    ],
};

export const clubArrival: StoryCutscene = {
    folder: "bar-arrival",
    speaker: "Bob Dobbs",
    panels: [
        {
            art: "01-copy",
            description: "Bobdobbs sits at the counter in a room of repeating bottles.",
            line: "I’ve seen this room. Or a copy of it.",
        },
        {
            art: "02-thin",
            description: "Bobdobbs watches the magenta wisp fray in the amber light.",
            line: "Same bottles. The wisp can’t hold.",
        },
    ],
};

export const hatcheryArrival: StoryCutscene = {
    folder: "hatchery-arrival",
    speaker: "$Bitcoin Obama",
    panels: [
        {
            art: "01-row",
            description: "The blue, red-shirted fighter stands among mint eggs.",
            line: "They’re waiting to get born. Again.",
        },
        {
            art: "02-cold",
            description: "One shell is split and empty among the glowing eggs.",
            line: "Don’t stare at the eggs too long. They stare back.",
        },
        {
            art: "03-obama",
            description: "$Bitcoin Obama points through the root arch.",
            line: "If this is where you come from, it still doesn’t say who you are.",
        },
    ],
};
