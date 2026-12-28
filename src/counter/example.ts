import type { Point } from './stackCounter'

/** Foto de ejemplo: 32 chapas contadas a mano. */
export async function loadExample(): Promise<Blob> {
  const response = await fetch(`${import.meta.env.BASE_URL}ejemplo-pila.png`)
  if (!response.ok) throw new Error('No se ha podido cargar la foto de ejemplo.')
  return response.blob()
}
export const examplePoints: { top: Point; bottom: Point } = { top: { x: 190 / 522, y: 202 / 556 }, bottom: { x: 190 / 522, y: 467 / 556 } }
