import { pileAt, positionCode } from '../data/labels'
import type { PositionHint } from '../data/search'
import type { Store } from '../data/types'
import { Plate } from '../ui/parts'

/** Ahorra buscar sitio: primero donde ya hay lo mismo, después huecos libres de su familia. */
export default function Suggestions({ store, options, chosen, onPick }: { store: Store; options: PositionHint[]; chosen?: string; onPick: (positionId: string) => void }) {
  if (!options.length) return null
  return <div className="field">Huecos sugeridos<div className="suggestions">{options.map(({ position, same }) => <button type="button" key={position.id} aria-pressed={chosen === position.id} onClick={() => onPick(position.id)}>
    <Plate tone={chosen === position.id ? 'go' : 'dark'}>{positionCode(store, position.id)}</Plate><small>{same ? 'mismo material' : pileAt(store, position.id).length ? 'con retales' : 'libre'}</small>
  </button>)}</div></div>
}
