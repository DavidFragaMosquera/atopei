import type { Point, SheetSpan } from './stackCounter';

/** Posición de un toque a lo largo de la pila: 0 arriba, 1 abajo. */
export function positionOnStack(
  point: Point,
  top: Point,
  bottom: Point,
  aspectRatio: number,
): number {
  const dx = (bottom.x - top.x) * aspectRatio;
  const dy = bottom.y - top.y;
  return (
    ((point.x - top.x) * aspectRatio * dx + (point.y - top.y) * dy) /
    (dx * dx + dy * dy)
  );
}

export function addSheet(sheets: SheetSpan[], at: number): SheetSpan[] {
  if (at < 0 || at > 1) return sheets;
  const sizes = sheets.map(({ from, to }) => to - from).sort((a, b) => a - b);
  const size = (sizes[Math.floor(sizes.length / 2)] ?? 0.03) * 0.8;
  return [...sheets, { from: at - size / 2, to: at + size / 2 }].sort(
    (a, b) => a.from + a.to - b.from - b.to,
  );
}

export function removeNearestSheet(sheets: SheetSpan[], at: number): SheetSpan[] {
  if (at < -0.02 || at > 1.02 || sheets.length === 0) return sheets;
  let nearest = 0;
  const distance = ({ from, to }: SheetSpan) => Math.abs((from + to) / 2 - at);
  sheets.forEach((sheet, index) => {
    if (distance(sheet) < distance(sheets[nearest])) nearest = index;
  });
  return sheets.filter((_, index) => index !== nearest);
}
