import { IMPORT_TEXT, SESSION_ENDED_TEXT, type ImportOffer } from '@metaverse/hub-sdk';

/** One question or notice about the player's hub account, shown in a dialog. Closing it without an answer does nothing. */
export interface AccountPrompt {
  title: string;
  copy: string;
  yes: string;
  no: string;
  /** A third button that only closes the prompt. Without it, `no` is the one that changes nothing. */
  later?: string;
  accept(): void;
  decline(): void;
}
/** Where the game stands: the fighter select, a finished round's result, or null for anywhere it must not be interrupted. */
export type PromptMoment = 'select' | 'result' | null;
export interface PromptHooks {
  signIn(): void;
  notify(title: string, sub: string): void;
}

/** The store's offer to import, asked for just before it is shown. Null instead of a promise: too early, ask again later. */
export type ImportSource = () => Promise<ImportOffer | null> | null;

/** Holds what the hub has to ask or say until the player is not fighting. Each is shown once per page load. */
export function createAccountPrompts(hooks: PromptHooks) {
  let ended: string | null = null, last = '', over = false;
  let source: ImportSource | null = null, asking = false, offer: ImportOffer | null = null;
  async function add(from: ImportOffer) {
    // The hub is asked first, which can take seconds.
    hooks.notify('Progress on this device', 'Adding…');
    hooks.notify('Progress on this device', IMPORT_TEXT[await from.accept()]);
  }
  return {
    importFrom(next: ImportSource) { if (!over) source = next; },
    /**
     * The import question goes: the next sign-in asks it again. `lastSave` tells whether the hub got this visit's last
     * save. Without it the text would call progress saved that is only on this device.
     */
    sessionEnded(text: string, lastSave?: Promise<boolean>) {
      last = text; over = true; source = offer = null;
      if (!lastSave) { ended = text; return; }
      void lastSave.catch(() => false).then(arrived => { if (last === text) ended = arrived ? text : SESSION_ENDED_TEXT.device; });
    },
    /** What to show now, or null. Called every frame; taking a prompt counts as showing it. */
    take(moment: PromptMoment): AccountPrompt | null {
      if (moment && ended) {
        const copy = ended;
        ended = null;
        return { title: 'Hub session ended', copy, yes: 'Sign in', no: 'Not now', accept: () => hooks.signIn(), decline() {} };
      }
      // An answer that came in a fight is old by its end: a win there can be one of the wins it counts.
      if (moment !== 'select') { offer = null; return null; }
      if (offer) {
        const asked = offer;
        source = offer = null;
        return { title: 'Progress on this device', copy: IMPORT_TEXT.question(asked), yes: IMPORT_TEXT.accept, no: IMPORT_TEXT.decline, later: IMPORT_TEXT.later, accept: () => void add(asked), decline: () => void asked.decline() };
      }
      const answer = asking ? null : source?.();
      if (answer) {
        asking = true;
        void answer.then(found => {
          asking = false;
          if (over) return;
          offer = found;
          if (!found) source = null;
        });
      }
      return null;
    },
  };
}

/** A prompt opens unasked, and what it does cannot always be undone: a press meant for the game must not answer it. */
const DEAF_MS = 500;

/** Shows one prompt. The focus goes to the button that changes nothing. `onCancel` runs for Escape and the controller's B. */
export function showAccountPrompt(dialog: HTMLDialogElement, prompt: AccountPrompt, onCancel: () => void) {
  const part = (name: string) => dialog.querySelector<HTMLElement>(`[data-part="${name}"]`)!, actions = part('actions');
  part('title').textContent = prompt.title;
  part('copy').textContent = prompt.copy;
  for (const [name, answer] of [['yes', prompt.accept], ['no', prompt.decline], ['later', () => {}]] as const) {
    part(name).textContent = prompt[name] ?? '';
    part(name).hidden = !prompt[name];
    part(name).onclick = () => { dialog.close(); answer(); };
  }
  dialog.oncancel = event => { event.preventDefault(); if (actions.inert) return; onCancel(); dialog.close(); };
  // Keys as well: a second Escape closes a dialog without asking the page, and a key held since before would press the new
  // focus or move it on. The page's own key handling listens on the window.
  dialog.onkeydown = event => { if (actions.inert || event.repeat) { event.preventDefault(); event.stopPropagation(); } };
  actions.inert = true;
  dialog.showModal();
  part('title').focus();
  window.setTimeout(() => { actions.inert = false; part(prompt.later ? 'later' : 'no').focus(); }, DEAF_MS);
}
