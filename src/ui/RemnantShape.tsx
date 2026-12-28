import type { Family } from '../data/labels'

/** Un sobrante a escala, con la pieza que se quiere sacar dibujada dentro. */
export default function RemnantShape({ family, size, piece, scale }: { family: Family; size: [number, number]; piece?: [number, number]; scale: number }) {
  const [long, short] = [...size].sort((a, b) => b - a).map((value) => value * scale)
  const [pieceLong, pieceShort] = [...piece ?? [0, 0]].sort((a, b) => b - a)
  return <svg viewBox="0 0 140 90" className={`remnant-shape fam-${family}`} aria-hidden="true">
    <rect x={5} y={85 - short} width={long} height={short} />
    {pieceLong > 0 && <rect className="piece" x={5} y={85 - (pieceShort || 20) * scale} width={pieceLong * scale} height={(pieceShort || 20) * scale} />}
  </svg>
}
export const remnantScale = (sizes: number[]) => 130 / Math.max(1, ...sizes)
