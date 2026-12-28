import { countStack, type CountOptions, type Point, type StackCount } from './stackCounter'

/** La foto se queda en la memoria del navegador: no se guarda ni se envía. */
export type Photo = { canvas: HTMLCanvasElement; url: string; width: number; height: number }

const MAX_SIDE = 4096
/** Altura de la pila, en píxeles, que se entrega al contador. */
const TARGET_STACK_PIXELS = 1000
/** A lo ancho hace falta menos detalle, y leer menos píxeles acelera mucho. */
const HORIZONTAL_SQUEEZE = 2

export async function openPhoto(source: Blob): Promise<Photo> {
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(source) } catch { throw new Error('Este navegador no puede abrir esa foto. Prueba con una JPG o PNG.') }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', .92))
  if (!blob) throw new Error('No se ha podido preparar la foto. Prueba con otra más pequeña.')
  return { canvas, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height }
}
export function closePhoto(photo: Photo) {
  URL.revokeObjectURL(photo.url)
  photo.canvas.width = 0
}

/** Recorta la zona de la pila y la cuenta. Los puntos van de 0 a 1. */
export async function countPhoto(photo: Photo, top: Point, bottom: Point, options: CountOptions = {}): Promise<StackCount> {
  const a = { x: top.x * photo.width, y: top.y * photo.height }
  const b = { x: bottom.x * photo.width, y: bottom.y * photo.height }
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const margin = Math.max(12, length * .17)
  const left = Math.max(0, Math.floor(Math.min(a.x, b.x) - margin))
  const upper = Math.max(0, Math.floor(Math.min(a.y, b.y) - margin))
  const width = Math.min(photo.width, Math.ceil(Math.max(a.x, b.x) + margin)) - left
  const height = Math.min(photo.height, Math.ceil(Math.max(a.y, b.y) + margin)) - upper
  const scale = Math.min(1, TARGET_STACK_PIXELS / Math.max(1, length))
  const upright = Math.abs(b.x - a.x) < Math.abs(b.y - a.y) * .5
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(8, Math.round(width * scale / (upright ? HORIZONTAL_SQUEEZE : 1)))
  canvas.height = Math.max(8, Math.round(height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  context.drawImage(photo.canvas, left, upper, width, height, 0, 0, canvas.width, canvas.height)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const gray = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0; i < gray.length; i += 1) gray[i] = .299 * data[i * 4] + .587 * data[i * 4 + 1] + .114 * data[i * 4 + 2]
  const real = canvas.height / height
  return countStack({ data: gray, width: canvas.width, height: canvas.height, scaleX: canvas.width / (width * real) },
    { x: (a.x - left) * real, y: (a.y - upper) * real }, { x: (b.x - left) * real, y: (b.y - upper) * real }, options)
}
