import { agoText, lineDetail, lineTitle, recordText, type DuelRecord } from './net/duelRecord';
import type { createPressGuard } from './pressGuard';

export interface RecordHooks {
  /** What is known: the record of the last answer, whether the last read failed, and whether one runs. */
  state(): { record: DuelRecord | null; failed: boolean; loading: boolean };
  load(): void;
  onClose(): void;
  guard: ReturnType<typeof createPressGuard>;
}

/** The player's online record: the totals, and the last ten duels, newest first. */
export function createRecordDialog(dialog: HTMLDialogElement, hooks: RecordHooks) {
  dialog.innerHTML = `<div class="dialog-top"><div><div class="eyebrow">YOUR ONLINE DUELS</div><h2 id="record-title" data-part="title" tabindex="-1"></h2></div><button type="button" class="quiet" data-part="close">Close</button></div>
<p data-part="copy" role="status"></p><ul class="record-list" data-part="list"></ul><button type="button" class="quiet" data-part="again" hidden>Try again</button>`;
  dialog.setAttribute('aria-labelledby', 'record-title');
  const part = (name: string) => dialog.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
  let drawn: DuelRecord | null = null;

  function draw() {
    if (!dialog.open) return;
    const { record, failed, loading } = hooks.state();
    part('title').textContent = record ? recordText(record) : failed && !loading ? 'Record not loaded' : 'Loading…';
    part('copy').textContent = failed && !loading ? (record ? 'The hub did not answer. This is what it said before.' : 'The hub did not answer. Your wins and losses are safe there.')
      : !record ? '' : record.last.length ? `Your last ${record.last.length === 1 ? 'duel' : `${record.last.length} duels`}, newest first.` : 'Your wins and losses against other players will be here.';
    if (record !== drawn) {
      drawn = record;
      const now = Date.now();
      part('list').replaceChildren(...(record?.last ?? []).map(line => {
        const row = document.createElement('li'), title = document.createElement('strong'), detail = document.createElement('span'), when = document.createElement('em');
        row.dataset.result = line.result;
        // Something to stop at, so that the arrows and a controller can reach every line.
        row.tabIndex = 0;
        title.textContent = lineTitle(line); detail.textContent = lineDetail(line); when.textContent = agoText(line.at, now);
        row.append(title, detail, when);
        return row;
      }));
    }
    const again = part('again'), retry = failed && !loading;
    if (!retry && again === document.activeElement) part('title').focus();
    again.hidden = !retry;
  }
  const close = () => { hooks.guard.hold(); dialog.close(); };
  part('close').onclick = close;
  part('again').onclick = () => hooks.load();
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (hooks.guard.held()) return; hooks.onClose(); close(); });
  return {
    draw,
    open() {
      drawn = null;
      hooks.guard.hold();
      dialog.showModal();
      draw();
      dialog.scrollTop = 0;
      part('title').focus();
    },
  };
}
