/**
 * The scale of the placement layout. The layout multiplies each centre of the source by one factor, so the positions
 * keep their proportions. The factor is the smallest one that separates the boxes of each two nodes.
 */

/** A box of the placement layout: its centre in the units of the source, and its estimated size in points. */
export interface PlacedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The longest side of a placement drawing, in points, before the margins of the nodes. */
export const MAX_DRAWING_SIDE = 20000;

/**
 * The factor of a list of boxes, in points for each unit of the source. Two boxes are separate when their centres are
 * apart by half the sum of their widths, or of their heights. The factor is the largest need of each two boxes, and 1
 * when no two boxes give a need. `overlap` is true when two boxes have one centre, and when the bound of the drawing
 * side cuts the factor.
 */
export function placementFactor(boxes: readonly PlacedBox[]): { factor: number; overlap: boolean } {
  let factor = 0;
  let overlap = false;
  for (let i = 0; i < boxes.length; i += 1) {
    const a = boxes[i]!;
    for (let j = i + 1; j < boxes.length; j += 1) {
      const b = boxes[j]!;
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      const need = Math.min(dx > 0 ? (a.width + b.width) / 2 / dx : Infinity, dy > 0 ? (a.height + b.height) / 2 / dy : Infinity);
      if (need === Infinity) overlap = true;
      else factor = Math.max(factor, need);
    }
  }
  if (factor === 0) factor = 1;
  const xs = boxes.map((box) => box.x);
  const ys = boxes.map((box) => box.y);
  const spread = boxes.length === 0 ? 0 : Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (spread * factor > MAX_DRAWING_SIDE) return { factor: MAX_DRAWING_SIDE / spread, overlap: true };
  return { factor, overlap };
}
