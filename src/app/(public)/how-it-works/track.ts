export type Cell = readonly [x: number, y: number];

/** Every cell crossed when walking in straight lines through the corners. */
export function walk(corners: readonly Cell[]): Cell[] {
  const cells: Cell[] = [corners[0]];
  for (const [toX, toY] of corners.slice(1)) {
    let [x, y] = cells[cells.length - 1];
    while (x !== toX || y !== toY) {
      x += Math.sign(toX - x);
      y += Math.sign(toY - y);
      cells.push([x, y]);
    }
  }
  return cells;
}
