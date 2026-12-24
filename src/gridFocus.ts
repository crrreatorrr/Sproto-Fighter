import type { MenuDirection } from './gamepad';

/**
 * Arrow keys and controllers inside a grid of buttons (an element with `data-grid`) go by rows and columns. At its top
 * and bottom edge the focus leaves for the control before or after the grid. False when the focus is in no grid.
 */
export function stepInGrid(dialog: HTMLElement, direction: MenuDirection): boolean {
  const active = document.activeElement;
  const grid = active instanceof HTMLElement && dialog.contains(active) ? active.closest<HTMLElement>('[data-grid]') : null;
  if (!grid || !direction) return false;
  const stops = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')).filter(stop => stop.offsetParent !== null && stop.tabIndex >= 0);
  const cells = stops.filter(stop => grid.contains(stop)), at = cells.indexOf(active as HTMLElement);
  if (at < 0) return false;
  const top = cells[0].getBoundingClientRect().top;
  const columns = Math.max(1, cells.filter(cell => Math.abs(cell.getBoundingClientRect().top - top) < 5).length);
  if (direction === 'left' || direction === 'right') { cells[(at + (direction === 'left' ? -1 : 1) + cells.length) % cells.length].focus(); return true; }
  const next = at + (direction === 'up' ? -columns : columns), row = (index: number) => Math.floor(index / columns);
  if (cells[next]) { cells[next].focus(); return true; }
  // A last row that is not full: down from the row above it still reaches its end.
  if (direction === 'down' && row(at) < row(cells.length - 1)) { cells[cells.length - 1].focus(); return true; }
  const outside = direction === 'up' ? stops.slice(0, stops.indexOf(cells[0])).at(-1) : stops[stops.indexOf(cells[cells.length - 1]) + 1];
  outside?.focus();
  return true;
}
