/**
 * The browser's own question before a page is closed or reloaded while `live()`: a live online fight counts as lost
 * then. The listener is there only that long, because some browsers keep no page with one for the Back button.
 */
export function createLeaveWarning(live: () => boolean, target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window) {
  let on = false;
  const ask = (event: BeforeUnloadEvent) => {
    if (!live()) return;
    event.preventDefault();
    // Older browsers ask only when this is set.
    event.returnValue = true;
  };
  const set = (next: boolean) => {
    if (next === on) return;
    on = next;
    if (on) target.addEventListener('beforeunload', ask); else target.removeEventListener('beforeunload', ask);
  };
  return {
    /** The online match has changed: look whether a fight is live. */
    update() { set(live()); },
    /** The player has already said yes to leaving: no second question. */
    stop() { set(false); },
  };
}
