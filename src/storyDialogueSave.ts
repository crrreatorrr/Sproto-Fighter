/**
 * Story lines, seen beats, and knowledge items.
 * This is a new save revision. It never reads or writes `sproto-arena-story-v3`.
 */
export const STORY_DIALOGUE_SAVE_KEY = 'sproto-arena-story-v4';

export interface DialogueJournalSave {
    version: 4;
    seen: string[];
    knowledge: string[];
}

export interface DialogueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

const empty = (): DialogueJournalSave => ({version: 4, seen: [], knowledge: []});

function normalize(value: unknown): DialogueJournalSave {
    if (!value || typeof value !== 'object' || (value as {version?: unknown}).version !== 4) return empty();
    const data = value as {seen?: unknown; knowledge?: unknown};
    const token = (item: unknown): item is string => typeof item === 'string' && item.length > 0 && item.length <= 80;
    return {
        version: 4,
        seen: [...new Set((Array.isArray(data.seen) ? data.seen : []).filter(token))],
        knowledge: [...new Set((Array.isArray(data.knowledge) ? data.knowledge : []).filter(token))],
    };
}

export function createDialogueJournal(storage?: DialogueStorage | null) {
    let save = empty();
    const read = () => {
        if (!storage) return empty();
        try {
            return normalize(JSON.parse(storage.getItem(STORY_DIALOGUE_SAVE_KEY) || 'null') as unknown);
        } catch {
            return empty();
        }
    };
    save = read();
    const write = () => {
        if (!storage) return;
        try { storage.setItem(STORY_DIALOGUE_SAVE_KEY, JSON.stringify(save)); } catch { /* storage may be unavailable */ }
    };
    return {
        snapshot: () => ({version: 4 as const, seen: [...save.seen], knowledge: [...save.knowledge]}),
        seen: (id: string) => save.seen.includes(id),
        mark(id: string) {
            if (!id || save.seen.includes(id)) return false;
            save = {...save, seen: [...save.seen, id]};
            write();
            return true;
        },
        hasKnowledge: (name: string) => save.knowledge.includes(name),
        /** Records an earn-only knowledge item. No stats. Returns true the first time. */
        grant(name: string) {
            if (!name || save.knowledge.includes(name)) return false;
            save = {...save, knowledge: [...save.knowledge, name]};
            write();
            return true;
        },
    };
}

export type DialogueJournal = ReturnType<typeof createDialogueJournal>;

function browserStorage(): DialogueStorage | null {
    try {
        if (typeof localStorage === 'undefined') return null;
        return localStorage;
    } catch {
        return null;
    }
}

let shared: DialogueJournal | null = null;
/** The journal the game uses. Tests pass their own storage to createDialogueJournal. */
export function gameDialogueJournal(): DialogueJournal {
    shared ??= createDialogueJournal(browserStorage());
    return shared;
}
