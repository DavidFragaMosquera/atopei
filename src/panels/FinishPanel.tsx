import { useState } from 'react'
import { findMaterial, pileAt, positionCode, sheets, unitLocation } from '../data/labels'
import { suggestPositions, suggestRemnantPositions } from '../data/search'
import type { JobResult, StockUnit, Store } from '../data/types'
import { Plate, Stepper, UnitSummary } from '../ui/parts'
import Suggestions from './Suggestions'

export type FinishTarget = 'rest' | 'remnant'
type Props = {
  store: Store; unit: StockUnit
  restId?: string; remnantId?: string; target: FinishTarget
  onTarget: (target: FinishTarget) => void; onPlace: (target: FinishTarget, positionId?: string) => void
  onCancel: () => void; onConfirm: (result: JobResult) => string | null
}

/** Cierra lo que hay en una máquina: lo gastado, lo que vuelve y el retal que se guarda. */
export default function FinishPanel({ store, unit, restId, remnantId, target, onTarget, onPlace, onCancel, onConfirm }: Props) {
  const [used, setUsed] = useState(unit.quantity)
  const [stays, setStays] = useState(false)
  const [keeps, setKeeps] = useState(false)
  const [size, setSize] = useState({ length: '', width: '' })
  const [error, setError] = useState('')
  const material = findMaterial(store, unit)
  const valid = Number.isInteger(used) && used >= 0 && used <= unit.quantity
  const rest = valid ? unit.quantity - used : 0
  const place = (which: FinishTarget, id?: string) => <button type="button" className="place-pick" aria-pressed={target === which} onClick={() => onTarget(which)}>{id ? <><Plate tone="go">{positionCode(store, id)}</Plate>{pileAt(store, id).length > 0 && <small>encima de lo que hay</small>}</> : <em>{target === which ? 'Toca un hueco en el plano' : 'Elegir hueco'}</em>}</button>
  return <form className="move-panel" onSubmit={(event) => {
    event.preventDefault()
    setError(onConfirm({ used, ...(rest && !stays ? { restPositionId: restId ?? '' } : {}), ...(keeps ? { remnant: { length: Number(size.length), width: Number(size.width), positionId: remnantId ?? '' } } : {}) }) ?? '')
  }}>
    <header className="panel-head"><h2>Terminar trabajo</h2><button type="button" className="button button-small" onClick={onCancel}>Cancelar</button></header>
    <div className="move-scroll">
      <div className="move-unit"><UnitSummary store={store} unit={unit} /><p className="hint">{sheets(unit.quantity)} en {unitLocation(store, unit)}</p></div>
      <div className="field">¿Cuántas chapas se han gastado?
        <div className="quantity-row"><Stepper min={0} value={used} max={unit.quantity} onChange={setUsed} label="Chapas gastadas" />{unit.quantity > 1 && <div className="segmented"><button type="button" aria-pressed={used === unit.quantity} onClick={() => setUsed(unit.quantity)}>Todas, {unit.quantity}</button></div>}</div>
        {!valid && <p className="error" role="alert">Escribe un número entre 0 y {unit.quantity}.</p>}
      </div>
      {rest > 0 && <div className="finish-block">
        <h3>{rest === 1 ? 'Queda 1 chapa entera' : `Quedan ${rest} chapas enteras`}</h3>
        <div className="segmented"><button type="button" aria-pressed={!stays} onClick={() => { setStays(false); onTarget('rest') }}>Vuelven a un hueco</button><button type="button" aria-pressed={stays} onClick={() => { setStays(true); if (keeps) onTarget('remnant') }}>Siguen en la máquina</button></div>
        {!stays && <>{place('rest', restId)}<Suggestions store={store} options={suggestPositions(store, unit.materialId)} chosen={restId} onPick={(id) => onPlace('rest', id)} /></>}
      </div>}
      <label className="check"><input type="checkbox" checked={keeps} disabled={used === 0} onChange={(event) => { setKeeps(event.target.checked); onTarget(event.target.checked ? 'remnant' : 'rest') }} />Guardar un retal que se pueda aprovechar</label>
      {keeps && used > 0 && <div className="finish-block">
        <div className="field-row">
          <label className="field">Largo (mm)<input inputMode="numeric" value={size.length} placeholder={`máx. ${material?.length ?? ''}`} onChange={(event) => setSize({ ...size, length: event.target.value.replace(/\D/g, '') })} /></label>
          <label className="field">Ancho (mm)<input inputMode="numeric" value={size.width} placeholder={`máx. ${material?.width ?? ''}`} onChange={(event) => setSize({ ...size, width: event.target.value.replace(/\D/g, '') })} /></label>
        </div>
        {place('remnant', remnantId)}<Suggestions store={store} options={suggestRemnantPositions(store)} chosen={remnantId} onPick={(id) => onPlace('remnant', id)} />
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
    <footer className="panel-foot"><button className="button button-primary button-wide" disabled={!valid || (used === 0 && (rest === 0 || stays))}>{used === unit.quantity ? 'Dar por gastadas' : used === 0 ? 'Devolver todas' : `Gastar ${used} y dejar ${rest}`}</button></footer>
  </form>
}
