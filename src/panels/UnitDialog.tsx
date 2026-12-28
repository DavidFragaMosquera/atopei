import { useState } from 'react'
import CountButton from '../counter/CountButton'
import { formatDate, sheets, unitFormat, unitMaterialName } from '../data/labels'
import { unitHistory } from '../data/stock'
import type { MaterialChoice, StockUnit, Store, UnitDetails } from '../data/types'
import { detailsOf, LabelFields, MaterialPicker, toChoice, toDetails, TypePicker, type DetailsDraft, type MaterialDraft } from '../ui/MaterialForm'
import Icon from '../ui/Icon'
import { Dialog, movementTime, Stepper, unitPlate } from '../ui/parts'

type Props = { store: Store; unit: StockUnit; initialCount?: number; onClose: () => void; onMove: () => void; onFinish: () => void; onLocate: () => void; onSave: (choice: MaterialChoice, details: UnitDetails, reason: string) => string | null }

export default function UnitDialog({ store, unit, initialCount, onClose, onMove, onFinish, onLocate, onSave }: Props) {
  const [counted, setCounted] = useState(initialCount)
  const [editing, setEditing] = useState(initialCount !== undefined)
  const consumed = unit.status === 'consumed'
  const parent = store.stock.find((item) => item.id === unit.parentId)
  return <Dialog side title={editing ? 'Corregir paquete' : unitMaterialName(store, unit)} onClose={onClose}>
    {editing ? <EditForm store={store} unit={unit} counted={counted} onCancel={() => { setEditing(false); setCounted(undefined) }} onSave={(...args) => { const error = onSave(...args); if (!error) { setEditing(false); setCounted(undefined) } return error }} /> : <>
      <div className="unit-hero">{unitPlate(store, unit, unit.locationType === 'physical' ? 'found' : undefined)}<strong>{consumed ? 'Gastado' : sheets(unit.quantity)}</strong></div>
      {!consumed && <div className="button-row">{unit.status === 'active' && unit.locationType === 'machine' && <button className="button button-primary" onClick={onFinish}><Icon name="check" size={18} />Terminar trabajo</button>}<button className={`button ${unit.locationType === 'machine' ? '' : 'button-primary'}`} onClick={onMove}><Icon name="move" size={18} />{unit.status === 'out' ? 'Devolver' : 'Mover'}</button><button className="button" onClick={onLocate}><Icon name="map" size={18} />Ver en el plano</button><button className="button" onClick={() => setEditing(true)}><Icon name="edit" size={18} />Corregir</button>{unit.status === 'active' && <CountButton registered={unit.quantity} onUse={(count) => { setCounted(count); setEditing(true) }} />}</div>}
      <dl className="facts">
        <div><dt>Código interno</dt><dd>{unit.internalCode}</dd></div>
        <div><dt>Formato</dt><dd>{unitFormat(store, unit)} mm</dd></div>
        <div><dt>Tipo</dt><dd>{unit.unitType === 'Cliente' ? 'De cliente' : unit.unitType}</dd></div>
        {unit.batch && <div><dt>Lote</dt><dd>{unit.batch}</dd></div>}
        {unit.supplier && <div><dt>Proveedor</dt><dd>{unit.supplier}</dd></div>}
        {unit.entryDate && <div><dt>Fecha de entrada</dt><dd>{formatDate(unit.entryDate)}</dd></div>}
        {unit.labelReference && <div><dt>Referencia</dt><dd>{unit.labelReference}</dd></div>}
        {unit.heat && <div><dt>Colada</dt><dd>{unit.heat}</dd></div>}
        {unit.observations && <div><dt>Observaciones</dt><dd>{unit.observations}</dd></div>}
        {parent && <div><dt>Separado de</dt><dd>{parent.internalCode}</dd></div>}
      </dl>
      <h3>Recorrido</h3>
      <ol className="trail">{unitHistory(store, unit.id).map((movement) => <li key={movement.id}>
        <strong>{movement.movementType}</strong><time dateTime={movement.createdAt}>{movementTime(movement.createdAt)}</time>
        <span>{movement.movementType === 'Ajuste de cantidad' ? movement.notes : movement.movementType === 'Consumo' ? `${sheets(movement.quantity)} en ${movement.source}` : `${sheets(movement.quantity)} de ${movement.source} a ${movement.destination}${movement.parentUnitId === unit.id ? `, como ${movement.unitCode}` : ''}`}</span>
      </li>)}</ol>
    </>}
  </Dialog>
}

function EditForm({ store, unit, counted, onCancel, onSave }: { store: Store; unit: StockUnit; counted?: number; onCancel: () => void; onSave: Props['onSave'] }) {
  const [material, setMaterial] = useState<MaterialDraft>({ mode: 'pick', materialId: unit.materialId })
  const [details, setDetails] = useState<DetailsDraft>(() => detailsOf(unit))
  const [quantity, setQuantity] = useState(counted ?? unit.quantity)
  const [reason, setReason] = useState(counted === undefined ? '' : 'Conteo con foto')
  const [error, setError] = useState('')
  return <form onSubmit={(event) => { event.preventDefault(); setError(onSave(toChoice(material), toDetails(details, quantity), reason) ?? '') }}>
    <p>Los cambios afectan solo a este paquete.</p>
    <MaterialPicker store={store} draft={material} onChange={setMaterial} />
    <TypePicker draft={details} onChange={setDetails} />
    <div className="field">Cantidad<Stepper value={quantity} onChange={setQuantity} label="Cantidad" /></div>
    {quantity !== unit.quantity && <label className="field">Motivo del cambio de cantidad<input value={reason} maxLength={120} onChange={(event) => setReason(event.target.value)} placeholder="Recuento, chapa dañada…" /></label>}
    <LabelFields store={store} draft={details} onChange={setDetails} />
    {error && <p className="error" role="alert">{error}</p>}
    <div className="button-row"><button className="button button-primary">Guardar cambios</button><button type="button" className="button" onClick={onCancel}>Cancelar</button></div>
  </form>
}
