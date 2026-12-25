// "Your party is going to X": a small card on the menu that is in front. It never takes the focus. Keys and the
// controller reach its two buttons on the way through that menu.
import '../online.css';

/** The menu that is in front: the fighter select, the pause and result screen, or the map of the story. */
export type CardPlace = 'select' | 'overlay' | 'story';
export interface PartyCardHooks {
  go(): void;
  stay(): void;
  /** It has just come up, and what stood in its place has moved. */
  shown(): void;
}

export function createPartyCard({ go, stay, shown }: PartyCardHooks, page: Document = document) {
  const card = page.createElement('div'), text = page.createElement('p'), row = page.createElement('div');
  const button = (id: string, words: string, kind: string, press: () => void) => {
    const made = page.createElement('button');
    made.type = 'button'; made.id = id; made.className = kind; made.textContent = words; made.onclick = press;
    return made;
  };
  card.id = 'party-card'; card.hidden = true;
  text.setAttribute('role', 'status');
  row.append(button('party-go', 'Go', 'primary', go), button('party-stay', 'Stay here', 'quiet', stay));
  card.append(text, row);
  const homes: Record<CardPlace, (() => void)> = {
    // On a row of its own: the fighter select gets shorter, and none of its controls lie under the card.
    select: () => page.getElementById('selection-view')?.before(card),
    // Above the rest of its menu, and inside the panel that scrolls on a small screen.
    overlay: () => page.getElementById('start')?.before(card),
    story: () => page.querySelector('#journey-dialog .dialog-top')?.after(card),
  };
  let at: CardPlace | null = null;
  return {
    /** What it says and where, or null for nowhere. Called every frame. */
    show(words: string | null, place: CardPlace | null) {
      const next = words ? place : null;
      if (next !== at) {
        at = next;
        card.hidden = true;
        if (next) { homes[next](); card.dataset.place = next; }
      }
      if (!next) return;
      if (text.textContent !== words) text.textContent = words;
      if (card.hidden) { card.hidden = false; shown(); }
    },
  };
}
