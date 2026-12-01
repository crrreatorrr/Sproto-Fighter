import type {SpokenLine} from './storyDialogue';

/** A readable stack of lines. The fight button stays available, so this never gates play. */
export function storyLineList(lines: readonly SpokenLine[], cards: readonly string[] = []): HTMLElement {
    const list = document.createElement('div');
    list.className = 'story-lines';
    for (const line of lines) {
        if (!line.text) continue;
        const row = document.createElement('p');
        if (line.speaker && typeof document.createTextNode === 'function') {
            const who = document.createElement('strong');
            who.textContent = line.speaker;
            row.append(who, document.createTextNode(' ' + line.text));
        } else row.textContent = line.speaker ? `${line.speaker}: ${line.text}` : line.text;
        list.append(row);
    }
    for (const card of cards) {
        const row = document.createElement('p');
        row.className = 'story-card';
        row.textContent = card;
        list.append(row);
    }
    return list;
}

/** One in-fight bark. It does not pause combat and dismisses on its own or on input. */
export function createFightBark(host: HTMLElement) {
    const line = document.createElement('p');
    line.className = 'story-bark';
    line.hidden = true;
    host.append(line);
    let timer = 0;
    let key = '';
    const hide = () => { line.hidden = true; };
    return {
        show(next: SpokenLine | null, barkKey: string) {
            if (!next?.text || key === barkKey) return;
            key = barkKey;
            line.hidden = false;
            line.textContent = next.speaker ? `${next.speaker}: ${next.text}` : next.text;
            window.clearTimeout(timer);
            timer = window.setTimeout(hide, 2800);
        },
        dismiss: hide,
        reset() { key = ''; hide(); },
    };
}
