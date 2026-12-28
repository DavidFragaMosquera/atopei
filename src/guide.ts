import './data/storage'
import type { Store } from './data/types'

/** Guía paso a paso. Avanza sola cuando la persona hace lo que se le pide, o con «Siguiente». */
export type GuideKind = 'demo' | 'create'
export type GuideState = { kind: GuideKind; step: number; hidden: boolean; lastMovement?: string }
export type GuideContext = { store: Store; design: boolean; searching: boolean; panel: string; lastMovement?: string }
type Target = 'search' | 'results' | 'move' | 'map' | 'tool-zone' | 'tool-rack' | 'tool-machine' | 'fields' | 'finish' | 'register' | 'confirm'
export type GuideStep = { title: string; text: string; target?: Target; done?: (context: GuideContext) => boolean; action?: 'search' | 'zone' | 'rack' | 'machine' | 'design' | 'register'; actionLabel?: string }

export const guides: Record<GuideKind, GuideStep[]> = {
  demo: [
    { title: 'Esto es un taller visto desde arriba', text: 'Las zonas llevan una letra y dentro están las estanterías. Cada hueco enseña qué chapa hay y cuánta queda.' },
    { title: 'Busca una chapa', text: 'Escribe calidad y espesor, como lo dirías en el taller. Por ejemplo: s275 5.', target: 'search', done: (c) => c.searching, action: 'search', actionLabel: 'Escribirlo por mí' },
    { title: 'Mira dónde está', text: 'En naranja, los sitios donde la hay. Pulsa un resultado o un hueco del plano para ver qué contiene.', target: 'results', done: (c) => c.panel === 'place' || c.panel === 'move' },
    { title: 'Ahora muévela', text: 'Pulsa «Mover» en el paquete.', target: 'move', done: (c) => c.panel === 'move' },
    { title: 'Elige el destino y confirma', text: 'Toca un hueco o una máquina en el plano. Puedes mover todo o solo una parte.', target: 'map', done: (c) => c.store.movements[0]?.id !== c.lastMovement },
    { title: 'Ya sabes lo básico', text: 'Buscar, ver y mover. El siguiente paso es dibujar tu propio taller.' },
  ],
  create: [
    { title: 'Dibuja la primera zona', text: 'Una zona es una parte de tu taller. Elige «Zona» y arrastra sobre el plano.', target: 'tool-zone', done: (c) => c.store.zones.length > 0, action: 'zone', actionLabel: 'Elegir «Zona»' },
    { title: 'Ponle nombre', text: 'El código corto sirve para localizar. El nombre es libre: «Chapa gorda», «Junto al puente grúa»…', target: 'fields' },
    { title: 'Añade una estantería', text: 'Dibújala dentro de la zona. Después eliges cuántos huecos tiene. Para material en el suelo, usa «Suelo».', target: 'tool-rack', done: (c) => c.store.racks.length > 0, action: 'rack', actionLabel: 'Elegir «Estantería»' },
    { title: 'Coloca tus máquinas', text: 'Serán destinos a los que enviar material. Si no quieres ninguna, sigue adelante.', target: 'tool-machine', done: (c) => c.store.machines.length > 0, action: 'machine', actionLabel: 'Elegir «Máquina»' },
    { title: 'Coloca todo a tu gusto', text: 'Arrastra para mover y tira de la esquina para cambiar el tamaño. Cuando lo tengas, pulsa «Terminar».', target: 'finish', done: (c) => !c.design },
    { title: 'Registra tu primer material', text: 'Pulsa «Registrar» y copia los datos de la etiqueta. Si no sabes cuántas hay, usa «Contar chapas» con una foto.', target: 'register', done: (c) => c.store.stock.length > 0, action: 'register', actionLabel: 'Registrar material' },
    { title: 'Tu taller ya funciona', text: 'Busca, mueve y registra. Para cambiar el plano tienes «Editar plano» siempre a la vista.' },
  ],
}

const KEY = 'atopei-guide'
export function loadGuide(): GuideState | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GuideState | null
    return value && guides[value.kind]?.[value.step] ? value : null
  } catch { return null }
}
export function saveGuide(guide: GuideState | null) {
  try { if (guide) localStorage.setItem(KEY, JSON.stringify(guide)); else localStorage.removeItem(KEY) } catch { /* La guía sigue en esta visita. */ }
}
/** Salta los pasos que ya están hechos. */
export function advance(guide: GuideState, context: GuideContext): GuideState {
  let step = guide.step
  while (step < guides[guide.kind].length - 1 && guides[guide.kind][step].done?.({ ...context, lastMovement: guide.lastMovement })) step += 1
  return step === guide.step ? guide : { ...guide, step }
}
