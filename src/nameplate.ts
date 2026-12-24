import type { Nameplate } from './hub/sharedItems';

type Draw = (c: CanvasRenderingContext2D) => void;
const shape = (c: CanvasRenderingContext2D, color: string, ...points: [number, number][]) => {
  c.fillStyle = color; c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath(); c.fill();
};
const diamond = (c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number) => shape(c, color, [x, y - r], [x + r, y], [x, y + r], [x - r, y]);

/** The Gavel: head up, its block under it. */
const gavel: Draw = c => {
  shape(c, '#a86a3c', [2, 9], [20, 9], [20, 12], [2, 12]);
  c.save();
  c.translate(13, -1); c.rotate(-.6);
  shape(c, '#a86a3c', [-2, 0], [2, 0], [2, 17], [-2, 17]);
  shape(c, '#8a5430', [-10, -7], [10, -7], [10, 2], [-10, 2]);
  shape(c, '#f2c45c', [-7, -7], [-4, -7], [-4, 2], [-7, 2]);
  shape(c, '#f2c45c', [4, -7], [7, -7], [7, 2], [4, 2]);
  c.restore();
};
/** The Speed Trail: three stripes that run away from the name. */
const trail: Draw = c => {
  shape(c, '#5cd6ff', [0, -8], [58, -6], [0, -4]);
  shape(c, '#eafaff', [0, -2], [72, 0], [0, 2]);
  shape(c, '#ff9c4a', [0, 4], [48, 6], [0, 8]);
};
/** The Warlock Robe: a strip of its cloth. */
const robe: Draw = c => {
  shape(c, '#3d1f6b', [0, -10], [62, -10], [56, 10], [0, 10]);
  shape(c, '#f2c45c', [0, -10], [62, -10], [61.4, -8], [0, -8]);
  shape(c, '#f2c45c', [0, 8], [56.6, 8], [56, 10], [0, 10]);
  for (const x of [10, 26, 42]) { diamond(c, '#b48bff', x, 0, 6); diamond(c, '#3d1f6b', x, 0, 2.5); }
};
/** Any item this version does not know yet. */
const plain: Draw = c => { diamond(c, '#f2c45c', 10, 0, 10); diamond(c, '#17202b', 10, 0, 7); diamond(c, '#f2c45c', 10, 0, 3.5); };
const LOOKS: Readonly<Record<string, Draw>> = { pb_gavel: gavel, hpos_speed_trail: trail, duel_warlock_robe: robe };

/** Whose name carries it: 0 on the left, 1 on the right. */
export interface LocalNameplate extends Nameplate { seat: 0 | 1 }

/** Puts what is worn on the local player's side: the left one, except in the right seat of an online match. */
export function nameplateAt(worn: Nameplate | null, onlineStart: { seat: number } | null | undefined): LocalNameplate | null {
  return worn && { ...worn, seat: onlineStart?.seat === 1 ? 1 : 0 };
}

/**
 * The worn item, drawn beside the name it starts from: `x` is where the name ends and `y` its middle. On the right
 * side it runs to the left. `Object.hasOwn`: the id comes from the hub.
 */
export function drawNameplateItem(c: CanvasRenderingContext2D, id: string, x: number, y: number, right: boolean): void {
  c.save();
  c.translate(x, y);
  if (right) c.scale(-1, 1);
  (Object.hasOwn(LOOKS, id) ? LOOKS[id] : plain)(c);
  c.restore();
}
