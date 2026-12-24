import { ITEM_TEXT } from '@metaverse/hub-sdk';
import { SESSION_OVER, type ItemRow, type createSharedItems } from './hub/sharedItems';

/** The Items dialog: what the hub account owns that counts in this game, and what it wears at its name. */
export function createItemsDialog(dialog: HTMLDialogElement, items: ReturnType<typeof createSharedItems>, onClose: () => void) {
  const part = (name: string) => dialog.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
  const title = part('title'), copy = part('copy'), list = part('list'), again = part('again') as HTMLButtonElement;
  /** What the hub said to the last change, until the next one. */
  let answer = '', sending = false;

  function row(item: ItemRow): HTMLLIElement {
    const line = document.createElement('li'), words = document.createElement('div'), name = document.createElement('strong'), text = document.createElement('span');
    line.classList.toggle('owned', item.owned);
    name.textContent = item.name;
    text.textContent = item.text;
    words.append(name, text);
    line.append(words);
    if (item.wearable) {
      const button = document.createElement('button');
      button.className = 'quiet';
      button.dataset.item = item.id;
      button.textContent = item.worn ? 'Take off' : 'Wear';
      button.setAttribute('aria-label', `${button.textContent}: ${item.name}`);
      button.onclick = () => void wear(item.worn ? null : item.id);
      line.append(button);
    } else {
      // Something to stop at, so that the arrows and a controller can reach every row of a long list.
      line.tabIndex = 0;
      line.dataset.item = item.id;
      const state = document.createElement('em');
      state.textContent = item.worn ? ITEM_TEXT.worn : item.owned ? ITEM_TEXT.owned : ITEM_TEXT.locked;
      line.append(state);
    }
    return line;
  }
  function draw() {
    if (!dialog.open) return;
    // The rows are made anew: the focus goes back to the button it was on.
    const active = document.activeElement, at = active instanceof HTMLElement && list.contains(active) ? active.dataset.item : undefined;
    const rows = items.rows();
    list.replaceChildren(...rows.map(row));
    if (at) (list.querySelector<HTMLElement>(`[data-item="${CSS.escape(at)}"]`) ?? title).focus();
    const problem = rows.length ? 'The hub did not answer. This is what it said before.' : ITEM_TEXT.failed;
    copy.textContent = answer || (items.over ? SESSION_OVER : items.failed ? problem : rows.length ? 'Looks only: they never change a fight. Opponents do not see them.' : ITEM_TEXT.loading);
    const retry = items.failed && !items.busy && !items.over;
    if (!retry && again === document.activeElement) title.focus();
    again.hidden = !retry;
  }
  async function wear(id: string | null) {
    if (sending) return;
    sending = true;
    answer = await items.wear(id) ?? '';
    sending = false;
    draw();
  }
  const close = () => dialog.close();
  part('close').onclick = close;
  again.onclick = () => { answer = ''; void items.load(); draw(); };
  dialog.addEventListener('cancel', event => { event.preventDefault(); onClose(); close(); });
  return {
    /** Something about the items changed. */
    draw,
    close,
    open() {
      answer = '';
      dialog.showModal();
      draw();
      title.focus();
      void items.load();
    },
  };
}
