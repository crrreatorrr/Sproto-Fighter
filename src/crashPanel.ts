import type { CrashReport } from './crash';

/**
 * The small "Something broke" panel, in the pixel overlay style. It opens when the game pauses
 * after repeated errors (Reload) or when the first fighter art fails to load (Retry). Every error
 * string is set as text, never as markup.
 */
export function showCrashPanel(
  report: CrashReport,
  opts: {
    parent?: HTMLElement;
    reload?: () => void;
    /** Defaults to `navigator.getGamepads` and `requestAnimationFrame`; tests pass their own. */
    getGamepads?: () => ArrayLike<{ buttons: ArrayLike<{ pressed: boolean }> } | null>;
    nextFrame?: (fn: () => void) => void;
  } = {},
): HTMLElement {
  const parent = opts.parent ?? document.body;
  const doc = parent.ownerDocument;
  parent.querySelector(':scope > .crash-overlay')?.remove();
  // A dialog opened with showModal() (Settings, Story) sits in the top layer above any z-index and
  // makes the rest of the page inert, which would hide the panel and its button: close it first.
  for (const open of Array.from(doc.querySelectorAll<HTMLDialogElement>('dialog[open]'))) {
    try {
      open.close();
    } catch {
      open.removeAttribute('open');
    }
  }
  const boot = report.source === 'boot';

  const overlay = doc.createElement('div');
  overlay.className = 'overlay crash-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-labelledby', 'crash-title');
  const box = doc.createElement('div');

  const kicker = doc.createElement('div');
  kicker.className = 'eyebrow';
  kicker.textContent = boot ? 'LOADING STOPPED' : 'GAME PAUSED';
  const title = doc.createElement('h2');
  title.id = 'crash-title';
  title.textContent = 'Something broke';
  const note = doc.createElement('p');
  note.textContent = boot
    ? 'The game could not finish loading. Retry to load it again.'
    : 'The game hit an error and paused. Reload to keep playing.';
  const details = doc.createElement('details');
  const summary = doc.createElement('summary');
  summary.textContent = 'Details';
  const pre = doc.createElement('pre');
  pre.textContent = report.stack && report.stack.includes(report.message)
    ? report.stack
    : [report.message, report.stack].filter(Boolean).join('\n');
  details.append(summary, pre);

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'primary';
  button.textContent = boot ? 'Retry' : 'Reload';
  button.addEventListener('click', opts.reload ?? (() => location.reload()));

  box.append(kicker, title, note, details, button);
  overlay.append(box);
  parent.append(overlay);
  if (doc.pointerLockElement) doc.exitPointerLock?.();
  button.focus();
  pollControllers(overlay, button, opts.getGamepads, opts.nextFrame);
  return overlay;
}

/** Standard-mapping A and Start. */
const CONFIRM_BUTTONS = [0, 9];

/**
 * The game's own controller polling stops with the paused frame loop, so the panel watches the
 * controllers itself: a fresh A or Start press (after everything held when it opened is released)
 * presses its button. Polling ends when the panel leaves the page.
 */
function pollControllers(
  overlay: HTMLElement,
  button: HTMLButtonElement,
  getGamepads: (() => ArrayLike<{ buttons: ArrayLike<{ pressed: boolean }> } | null>) | undefined =
    typeof navigator !== 'undefined' && navigator.getGamepads ? () => navigator.getGamepads() : undefined,
  nextFrame = typeof requestAnimationFrame === 'function' ? (fn: () => void) => { requestAnimationFrame(fn); } : undefined,
): void {
  if (!getGamepads || !nextFrame) return;
  let armed = false;
  const tick = () => {
    if (!overlay.isConnected) return;
    let confirm = false;
    try {
      for (const pad of Array.from(getGamepads())) if (pad) for (const i of CONFIRM_BUTTONS) confirm ||= !!pad.buttons[i]?.pressed;
    } catch { /* no controller access */ }
    if (!confirm) armed = true;
    else if (armed) { armed = false; button.click(); }
    nextFrame(tick);
  };
  nextFrame(tick);
}
