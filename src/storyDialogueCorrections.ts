import type {BeatScript, BoutScript, SpokenLine, StoryDialogueData} from './storyDialogueTypes';

/**
 * Small corrections laid over the approved script. storyDialogueData.ts is generated from the writer's document and
 * is not edited by hand, so running tools/extract-story-dialogue.mjs again does not undo these.
 *
 * The script was written for an earlier battle order. Where a few place words make an encounter's lines true for the
 * chapter it is fought in now, they are swapped here: `[written, now]`, applied to every spoken line of that encounter.
 */
export type PlaceWords = readonly (readonly [written: string, now: string])[];
export const STORY_PLACE_WORDS: Readonly<Record<string, PlaceWords>> = {
    // Mudline Trenches (written for the City)
    'story-v1-sproto1815': [['a neon street', 'a trench']],
    'story-v1-sproto3106': [['Hold the checkpoint', 'Hold the trench'], ['The checkpoint holds', 'The trench holds']],
    'story-v1-chaton': [['leave a checkpoint', 'leave a trench'], ['polite to a street. The street did', 'polite to a ditch. The ditch did']],
    // Circuit Gate (written for the Yacht)
    'story-v1-sprotopotamus': [['Small gangway', 'Small turnstile'], ['rock the boat', 'rock the train'], ['a boat that never docks', 'a train that never stops'], ['The deck keeps', 'The platform keeps'], ['I want a dock', 'I want a stop']],
    'story-v1-willuminati': [['about this boat', 'about this street'], ['Leave the boat', 'Leave the street']],
    'story-v1-benjamin': [['arrive at the dock', 'arrive at the gate'], ['The party is', 'The night is'], ['live this party twice', 'live this night twice'], ['younger on a boat', 'younger on a loop']],
    'story-v1-maxbiggums': [['Guest, not exit', 'Passenger, not exit'], ['Stay guest', 'Stay seated'], ['The guest list keeps', 'The seat keeps'], ["a boat that wouldn't dock. I want a serious dock", "a train that wouldn't stop. I want a serious stop"]],
    'story-v1-emix': [['off the deck', 'off the street']],
    'story-v1-pinewaffle': [['stay on a boat forever', 'stay on one street forever']],
    'story-v1-rainman': [['on this boat', 'on this street']],
    'story-v1-fiatfudder': [['to never dock', 'to never leave'], ['trust the gangway', 'trust the gate'], ['fear on a boat. Fear can swim', 'fear on a street. Fear can walk']],
    'story-v1-moonshiller': [['Next dock, next dock, next dock', 'Next stop, next stop, next stop'], ['A dock that never comes', 'A stop that never comes'], ["isn't a deck", "isn't a platform"], ['like it was a harbor. There was no harbor', 'like it was a station. There was no station']],
    'story-v1-godether': [['Kneel on the deck', 'Kneel on the street'], ['when the party cheered', 'when the crowd cheered'], ["a coin on a boat. I want a sky that isn't a sales deck", "a coin on a street. I want a sky that isn't a billboard"]],
    'story-v1-aleksander': [["still doesn't dock", "still doesn't exit"], ['for the boat', 'for the street']],
    'story-v1-cyberviber': [['The deck has', 'The street has'], ['the motor that never starts', 'the train that never comes'], ["Moods don't get docks", "Moods don't get doors"]],
    'story-v1-realityarchitect': [['designed this deck', 'designed this street'], ['design this party', 'design this block']],
    'story-v1-danocrypto': [["Don't dock", "Don't exit"], ["isn't a harbor", "isn't a home"], ["the boat wasn't moving", "the line wasn't moving"]],
    'story-v1-nomis': [['Reverse off the party', 'Reverse off the route'], ['off the deck', 'off this street']],
    'story-v1-thesprotowholivedeth': [['The boat stays', 'The street stays'], ['on this boat', 'on this street']],
    'story-v1-sirbitcoin': [['A knighthood from a party', 'A knighthood from a street'], ['on a boat of', 'on a street of']],
    // Tidebreak Marina (written for the Ranch)
    'story-v1-sprotocius': [['The ranch stays', 'The yacht stays'], ['Old names hold fences', 'Old names hold decks'], ['Hold the fence', 'Hold the deck'], ['The fence holds', 'The deck holds']],
    'story-v1-rmacpdx': [['leave the paddock', 'leave the deck'], ["isn't a paddock gate", "isn't an anchor"], ['lose the fence', 'lose the anchor'], ['Local stays fenced', 'Local stays anchored']],
    'story-v1-azkarah': [['the far fence', 'the far rail'], ['in from the field', 'in from the bow'], ['The field holds', 'The rail holds'], ['doing chores in', 'scrubbing decks in']],
    'story-v1-mrhorsemeat': [['in the barn', 'in the galley'], ['Ranch humor, ranch rules', 'Yacht humor, yacht rules'], ['be the ranch joke', 'be the yacht joke'], ['The barn keeps', 'The galley keeps'], ['a pretty ranch', 'a pretty yacht']],
    'story-v1-fplgremlin': [['The paddock needs', 'The deck needs'], ['Fence first', 'Rail first']],
    'story-v1-chrisfowler': [['make the ranch', 'make the yacht'], ['a stuck farm', 'a stuck boat']],
    'story-v1-ghostsprotocol': [['The ranch has', 'The yacht has']],
    'story-v1-chonky': [['on the porch', 'on the sun deck'], ['The porch holds', 'The sun deck holds'], ['test the gate', 'test the gangway']],
    'story-v1-degenpress': [['the ranch paper', 'the yacht paper'], ['Ink on a farm', 'Ink on a boat']],
    'story-v1-giavannykitchens': [["fed a ranch that wasn't", "fed a party that wasn't"]],
    'story-v1-seph0x': [['final form in a paddock', 'final form on a party boat']],
    'story-v1-rektina': [['The ranch keeps', 'The yacht keeps'], ['a pretty farm', 'a pretty boat']],
    'story-v1-kern': [['tight fence', 'tight rail'], ['typography on a ranch', 'typography on a yacht']],
    'story-v1-bs9090eth': [['The ranch has', 'The yacht has']],
    'story-v1-renzo': [['the inner paddock', 'the inner deck'], ['The inner paddock', 'The inner deck'], ['laps in a yard', 'laps on a deck']],
    'story-v1-micsash': [['a quiet ranch', 'a quiet yacht']],
    'story-v1-davidcd': [['off the ranch', 'off the yacht'], ['a farmhand', 'a deckhand'], ['out the gate', 'off the boat']],
    'story-v1-samixsproto': [['with the ranch', 'with the party'], ['better than a fence', 'better than a guest list']],
    'story-v1-wireitwell': [['The fence is your work', 'The boat is your work'], ['A well-wired fence', 'A well-wired boat'], ['the fence can stand', 'the boat can float'], ["a ranch's connections", "a boat's connections"]],
    'story-v1-cryptoboy': [['on the ranch', 'on the boat'], ['a boy of this farm', 'a boy of this boat']],
    // Sproto Ranch (written for the Castle)
    'story-v1-felixsprotoarc': [['The castle is', 'The ranch is'], ['in this room', 'on this ranch'], ['The plot was kneeling', 'The plot was chores']],
    'story-v1-onememeaday': [["Streaks aren't thrones", "Streaks aren't chores"]],
    'story-v1-zudi': [['ask the crown', 'ask the sun'], ['asking the crown', 'asking the sun'], ['wish to not kneel', 'wish to not stay']],
    'story-v1-forchaneth': [['log off the court', 'log off the ranch'], ['refreshing a throne', 'refreshing a sunset'], ['logged off a court', 'logged off a ranch'], ['in a castle that only wanted kneeling', 'on a ranch that only wanted chores']],
    'story-v1-pilgrim': [['The road is this room', 'The road is this field']],
    'story-v1-usedtowels': [['hamper of the court', 'hamper of the ranch'], ['out of a throne room', 'out of a barn'], ['under a crown', 'under a barn roof']],
    'story-v1-drzmoody': [['in a throne room', 'in a barn'], ['instead of the crown', 'instead of the sky'], ['off the kneel', 'off the ranch']],
    'story-v1-croy': [['ask the crown to', 'ask the brand to'], ['need the crown to', 'need the brand to'], ['a kneel order', 'a chore order'], ["It's about the room", "It's about the ranch"]],
    'story-v1-janitor': [['Sweep the same tile', 'Sweep the same stall'], ['leave a throne dirty', 'leave a stall dirty'], ['The job is the kneel', 'The job is the chore'], ['not kneeling to a mess', 'not mucking out a mess'], ['kept a castle tidy', 'kept a barn tidy']],
    'story-v1-veryseriousinvestor': [['Take the room seriously', 'Take the ranch seriously'], ['The crown is an asset', 'The sunset is an asset'], ['The joke is the crown', 'The joke is the sunset'], ['a fake crown', 'a fake sunset']],
    'story-v1-agentsproto': [['in a castle', 'on a ranch']],
    'story-v1-tingsmol': [["a throne's air", "a barn's air"], ['kneel easier', 'sit easier'], ['the crown would look', 'the sky would look'], ['Small stays kneeling', 'Small stays sitting']],
    'story-v1-loqi': [['The court likes', 'The ranch likes'], ['a fake crown', 'a fake sunset'], ['kneeling is stupid', 'staying is stupid'], ['in this room', 'on this ranch']],
    'story-v1-marfrog': [['in the moat', 'in the pond'], ['The moat holds', 'The pond holds'], ['hop the relay', 'hop the fence'], ['in a throne room', 'in a paddock'], ['hop a bad court', 'hop a bad fence'], ['A frog in a castle', 'A frog on a ranch'], ['in a pretty room', 'in a pretty field']],
    'story-v1-otorps': [['spent a throne room', 'spent a stuck sunset']],
    // Crown Relay Chamber (written for the Club)
    'story-v1-obamasega420': [["Don't last-call", "Don't adjourn"], ['Last-call the bit', 'Adjourn the bit'], ['mask in a club', 'mask in a castle'], ['I want a stool', 'I want a chair'], ['Stool later', 'Chair later']],
    'story-v1-cryptorizzler': [['The club loves', 'The court loves'], ['miss last call forever', 'miss the exit forever']],
    'story-v1-teahupoo': [['in a nightclub', 'in a castle'], ['The reef is the bar', 'The reef is the moat'], ['in a neon room', 'in a stone room']],
    'story-v1-homosproto': [['The club decides', 'The court decides']],
    'story-v1-pars': [['The club likes', 'The court likes'], ['a bar specials board', 'a royal notice board']],
    'story-v1-slabcorn': [['off the club', 'off the throne room'], ['Food names in a bar', 'Food names in a castle']],
    'story-v1-sprotopia': [['The neon is the sky', 'The ceiling is the sky'], ['settled for a almost-bar', 'settled for an almost-castle']],
    'story-v1-lestrange': [['as a booth', 'as a tower'], ['in a neon club', 'in a castle']],
    'story-v1-razz': [['The club needs', 'The court needs']],
    'story-v1-laserbach': [['in the booth', 'in the gallery'], ['The booth holds', 'The gallery holds']],
    'story-v1-freedfrida': [['The club likes', 'The court likes'], ['in a booth', 'in a corner']],
    'story-v1-contresens': [['is the stool', 'is the throne'], ['an English neon room', 'an English throne room']],
    'story-v1-mildtacos': [['The late menu', 'The banquet menu'], ['out of a club', 'out of a castle'], ['at last call. Last call never came', 'at curfew. Curfew never came']],
    'story-v1-sprotosurvivor': [['Survive in the booth', 'Survive in the keep'], ['The club is the island', 'The castle is the island'], ["in a bar that wouldn't", "in a court that wouldn't"]],
    'story-v1-d86': [['in a club', 'in a castle']],
    'story-v1-cantankerous': [['The club likes', 'The court likes']],
    'story-v1-kerrieanne': [['on a stool', 'on a throne'], ['polite to a bartender', 'polite to a king'], ['zero last call', 'zero goodnights']],
    'story-v1-yusuf': [['make the club', 'make the castle'], ['on a fake last call', 'in a fake court'], ['a neon room', 'a throne room']],
    // HPOS10i Club (written for the Hatchery and the Trenches)
    'story-v1-xalt': [['in a hive', 'in a bar']],
    'story-v1-leviosa': [['in the same trench', 'in the same club']],
    'story-v1-erik': [['body in the rain', 'body in the crowd'], ['stay in the mud', 'stay at the back']],
    'story-v1-nate': [['Same mud', 'Same floor'], ['in the trench', 'in the club']],
    'story-v1-bigswole': [['The trench needs', 'The club needs']],
    'story-v1-crapto': [['in the pit', 'in the till'], ['in the trench', 'in the club'], ['in the mud', 'on the floor']],
    // The Hatchery (written for the Trenches and the Yacht)
    'story-v1-guest12': [['for the mud', 'for the eggs']],
    'story-v1-guest09': [['Red stays in the rain', 'Red stays in the shell'], ['The mud wants', 'The hive wants'], ["Rain's still red", "Shell's still red"], ['The rain keeps', 'The shell keeps']],
    'story-v1-rune': [['mess the trench', 'mess the nest'], ['Back in the mud', 'Back in the nest'], ['The trench still', 'The nest still'], ["smoothing mud that didn't", "smoothing a nest that didn't"]],
    'story-v1-peterpan': [["Don't dock", "Don't hatch"], ["on a boat that won't dock", "in a shell that won't hatch"]],
    'story-v1-solanadelray': [['the yacht playlist', 'the hive playlist'], ['a quiet dock', 'a quiet exit']],
    // Encounters whose whole joke belonged to the written place, retold for the one they are fought in.
    // Circuit Gate (written for the Yacht)
    'story-v1-pirate': [["Pirates don't dock", "Pirates don't exit"], ['Stay aboard', 'Stay on the route'], ['The rate of the party', 'The rate of this street'], ['rude at a yacht party', 'rude on a street this pretty'], ["Don't jump!", "Don't jump the line!"], ['Jump the party', 'Jump it'], ['The ship keeps', 'The street keeps']],
    // Sproto Ranch (written for the Castle)
    'story-v1-zippy': [['Zip to the kneel', 'Zip to the fence'], ['off the relay', 'off the ranch'], ['leave a throne room', 'leave a ranch'], ['using speed as a salute', 'using speed on chores that never finish'], ['off the marks, not kneeling', 'off the marks, out the gate'], ["in a room that wants bows. I won't bow", "on a ranch that wants laps. I won't run them"]],
    'story-v1-lilgoldied': [["Don't outshine the crown", "Don't outshine the sunset"], ['a prop crown', 'a prop sunset'], ['gold without kneeling', 'gold without borrowing the sunset'], ['jewelry for a throne', 'jewelry for a sunset']],
    'story-v1-bitcoind1rk': [['Just kneel', 'Just do your chores'], ['on the plaque', 'on the gate sign'], ['in a throne room', 'on a ranch'], ['The plaque holds', 'The gate sign holds'], ['a fake crown', 'a fake sunset']],
    'story-v1-stonkyleg69': [["Don't read it. Kneel", "Don't read it. Back to chores"], ['a reason to kneel', 'a reason to stay put'], ['stay on my knees', 'stay in this paddock'], ['in a formal room. Formal rooms love', 'in a pretty field. Pretty fields love']],
    'story-v1-indiapolice': [["the court's peace", "the ranch's peace"], ["the crown's law", "the ranch's law"], ['Badge first, then down', 'Badge first, then chores'], ["Peace isn't a kneel", "Peace isn't a fence"], ['police a bow', 'police a fence'], ['order in a room', 'order on a ranch']],
    'story-v1-johnson': [['make the court personal', 'make the chores personal'], ['Ordinary kneels too', 'Ordinary does chores too'], ['refuse a bow', 'refuse a chore'], ['not kneeling', 'not fenced in'], ['in a first-class room', 'on a first-class ranch']],
    // Crown Relay Chamber (written for the Club)
    'story-v1-bigal': [['Big Al holds the booth', 'Big Al holds the long table'], ['give up the table', 'give up the seat'], ["A booth isn't", "A seat isn't"], ['Hold the booth', 'Hold the table'], ['The booth holds', 'The table holds'], ['never close my tab with this room', 'never give up my seat at this court'], ['Tabs can close', 'Seats can empty']],
    'story-v1-cryptobartender': [['This is the only bar', "This is the castle's only bar"], ["Last call is a rumor we don't honor", 'The feast ends when the crown says. The crown never says'], ['I poured in this room', 'I poured in this castle']],
    'story-v1-sprotolg': [['in the booth like a brand', 'on the banner like a brand'], ['Initials hold a tab', 'Initials hold a rank'], ['Initials can close a tab', 'Initials can give up a rank'], ['a logo on a napkin', 'a logo on a royal flag'], ["Don't close the tab", "Don't drop the rank"], ['Close it', 'Drop it']],
    // HPOS10i Club (written for the Hatchery and the Trenches)
    'story-v1-michael': [['a hundred like you hatch', 'a hundred like you walk in'], ["if you're cooked", "if you're mixed right"], ["You're not cooked yet", "You're not mixed yet"], ["Eggs don't pick who lays them", "Drinks don't pick who pours them"], ['Back in the tray', 'Back on the shelf']],
    'story-v1-theo': [["Hatchery's closed for you", "Bar's closed for you"]],
    'story-v1-vamp': [['even in the rain', 'even after closing'], ['had in the mud', 'had at the door'], ['Rain washed', 'The lights washed'], ["for a club I haven't reached. The trench got me first", 'for this club. Then the club dressed me'], ["You'll get there awake", 'Then leave it awake']],
    // The Hatchery (written for the City). Its cutscene shows the neon arch and the sea light, so those lines stay.
    'story-v1-zepump': [['The city ends here', 'The hive ends here'], ['The city keeps you', 'The hive keeps you'], ['in front of the marina', 'in front of the gate']],
};

/** The speaker the script uses for "whoever was just freed"; storyDialogue.ts puts the real rival's name in. */
export const FREED_RIVAL = 'Freed rival';

function swapPlaces(line: SpokenLine, words: PlaceWords): SpokenLine {
    return {...line, text: words.reduce((text, [written, now]) => text.replaceAll(written, now), line.text)};
}

function correctBout(id: string, bout: BoutScript): BoutScript {
    const words = STORY_PLACE_WORDS[id] ?? [];
    const one = (line: SpokenLine | null) => line && swapPlaces(line, words);
    const all = (lines: SpokenLine[]) => lines.map(line => swapPlaces(line, words));
    const next: BoutScript = {...bout, preFight: all(bout.preFight), exchange: all(bout.exchange), barks: all(bout.barks),
        win: one(bout.win), lose: one(bout.lose), loseP1: one(bout.loseP1), after: all(bout.after), dave: all(bout.dave)};
    // A name that starts with a bracket was read as an empty one, so the win and lose quotes had no speaker.
    const rival = next.preFight[0]?.speaker ?? '';
    if (next.win && !next.win.speaker) next.win = {...next.win, speaker: rival};
    if (next.lose && !next.lose.speaker) next.lose = {...next.lose, speaker: rival};
    // Artchick's stage direction was left inside her line, with the document's quotes and asterisks.
    next.after = next.after.flatMap(line => {
        const direction = /^(.*?)" \*\((.+?)\)\* "(.*)$/.exec(line.text);
        return direction ? [{...line, text: direction[1]}, {speaker: line.speaker, text: direction[3], aside: direction[2]}] : [line];
    });
    // Written for the end of the Trenches; the Belt is won at the first fight (BELT_OPPONENT), so its loser finds it.
    if (id === 'story-v1-mox') {
        next.after = [...next.after, {speaker: rival, text: 'Something came off. A belt. Still warm.'},
            {speaker: 'High Sproto', text: 'Keep it close. We might need it where the water starts.'}];
        next.onScreen = [...next.onScreen, 'TIDEBREAKER BELT EARNED.'];
    }
    return next;
}

function correctBeat(beat: BeatScript): BeatScript {
    // The owner's decision: the Belt is won at the first fight, so its lines are told there (see correctBout).
    if (beat.id === 'clear:trenches') return {...beat, title: 'Ch 1 clear', lines: [], onScreen: []};
    // Written for closers who are now fought elsewhere; the script allows "another freed rival" here.
    if (beat.id === 'clear:circuit' || beat.id === 'clear:ranch') {
        return {...beat, lines: beat.lines.map(line => line.speaker === 'High Sproto' ? line : {...line, speaker: FREED_RIVAL})};
    }
    return beat;
}

export function correctStoryDialogue(script: StoryDialogueData): StoryDialogueData {
    return {...script,
        encounters: script.encounters.map(encounter => ({...encounter, bouts: encounter.bouts.map(bout => correctBout(encounter.id, bout))})),
        beats: script.beats.map(correctBeat)};
}
