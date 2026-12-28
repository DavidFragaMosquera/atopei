import CountButton from '../counter/CountButton'
import { packages, pileAt, positionCode, sheets } from '../data/labels'
import type { StockUnit, Store } from '../data/types'
import { DRAG_TYPE, type PlaceRef } from '../map/MapCanvas'
import { unitsAtElement } from '../map/shapes'
import Icon from '../ui/Icon'
import { Plate, Quantity, UnitSummary } from '../ui/parts'

type Props = { store: Store; place: PlaceRef; focusId?: string; backLabel: string; justAdded?: boolean; onBack: () => void; onMove: (unit: StockUnit) => void; onDetails: (unit: StockUnit) => void; onCounted: (unit: StockUnit, count: number) => void; onRegister: (positionId: string) => void; onRepeat: (unit: StockUnit) => void; onFinish: (unit: StockUnit) => void }

export default function PlacePanel({ store, place, focusId, justAdded, backLabel, onBack, onMove, onDetails, onCounted, onRegister, onRepeat, onFinish }: Props) {
  const position = store.positions.find((item) => item.id === place.positionId)
  const element = store.mapElements.find((item) => item.id === place.elementId)
  const units = position ? pileAt(store, position.id) : element ? unitsAtElement(store, element) : []
  const isExit = element?.role === 'exit' && !position
  const rack = store.racks.find((item) => item.id === position?.rackId)
  const name = position && position.description !== `Posición ${position.number}` ? position.description : rack?.description
  return <>
    <header className="panel-head"><button className="icon-button" onClick={onBack} aria-label={backLabel}><Icon name="back" /></button>
      {position ? <><Plate tone="found">{positionCode(store, position.id)}</Plate><span>{name}</span></> : <h2>{element?.title}</h2>}
    </header>
    <p className="panel-count">{units.length ? isExit ? `${packages(units.length)} fuera del taller` : <><b>{sheets(units.reduce((sum, unit) => sum + unit.quantity, 0))}</b> en {packages(units.length)}{position && units.length > 1 ? ', de arriba abajo' : ''}</> : position ? 'Hueco vacío' : 'Sin material ahora mismo'}</p>
    {justAdded && units.some((unit) => unit.id === focusId) && <div className="panel-pad repeat"><p>¿Llegan más palets del mismo material?</p><button className="button button-primary button-wide" onClick={() => onRepeat(units.find((unit) => unit.id === focusId)!)}><Icon name="copy" size={18} />Registrar otro igual</button></div>}
    <ul className="pile-list">{units.map((unit) => <li key={unit.id} className={unit.id === focusId ? 'is-focus' : ''} draggable={!isExit} onDragStart={(event) => { event.dataTransfer.setData(DRAG_TYPE, unit.id); event.dataTransfer.effectAllowed = 'move' }}>
      <button className="pile-unit" onClick={() => onDetails(unit)}><UnitSummary store={store} unit={unit} /><Quantity value={unit.quantity} /></button>
      <p className="unit-code">{unit.internalCode}{isExit ? `, ${unit.destinationName?.toLowerCase()}` : unit.observations ? `, ${unit.observations}` : ''}</p>
      <div className="button-row">{unit.locationType === 'machine' && <button className="button button-primary" onClick={() => onFinish(unit)}><Icon name="check" size={18} />Terminar trabajo</button>}<button className={`button ${unit.locationType === 'machine' ? '' : 'button-primary'}`} onClick={() => onMove(unit)}><Icon name="move" size={18} />{isExit ? 'Devolver al taller' : 'Mover'}</button><button className="button" onClick={() => onDetails(unit)}>Ver ficha</button>{!isExit && <CountButton className="grow" registered={unit.quantity} onUse={(count) => onCounted(unit, count)} />}</div>
    </li>)}</ul>
    {position && <div className="panel-pad"><button className={`button button-wide ${units.length ? '' : 'button-primary'}`} onClick={() => onRegister(position.id)}><Icon name="plus" size={18} />{units.length ? 'Añadir material encima' : 'Registrar material aquí'}</button></div>}
  </>
}
