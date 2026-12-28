import { useEffect, useState, type MutableRefObject } from 'react'
import CountButton from '../counter/CountButton'
import { pileAt, positionCode } from '../data/labels'
import { suggestPositions, suggestRemnantPositions } from '../data/search'
import type { MaterialChoice, StockUnit, Store, UnitDetails, UnitType } from '../data/types'
import { type DetailsDraft, detailsOf, emptyDetails, LabelFields, MaterialPicker, newMaterialDraft, toChoice, toDetails, TypePicker, type MaterialDraft } from '../ui/MaterialForm'
import { Plate, Stepper } from '../ui/parts'
import Suggestions from './Suggestions'

export type RegisterDraft = { material: MaterialDraft; details: DetailsDraft; quantity: number }
type Props = { draft: MutableRefObject<RegisterDraft | undefined>; store: Store; positionId?: string; initialType?: UnitType; initialQuantity?: number; like?: StockUnit; onPosition: (positionId: string) => void; onCancel: () => void; onSubmit: (choice: MaterialChoice, details: UnitDetails) => string | null }

export default function RegisterPanel({ draft, store, positionId, initialType, initialQuantity, like, onPosition, onCancel, onSubmit }: Props) {
  const [material, setMaterial] = useState<MaterialDraft>(() => draft.current?.material ?? (like ? { mode: 'pick', materialId: like.materialId } : store.materials.length ? { mode: 'pick' } : newMaterialDraft()))
  const [details, setDetails] = useState(() => draft.current?.details ?? (like ? detailsOf(like) : emptyDetails(initialType)))
  const [quantity, setQuantity] = useState(draft.current?.quantity ?? initialQuantity ?? like?.quantity ?? 1)
  const [error, setError] = useState('')
  useEffect(() => { draft.current = { material, details, quantity } }, [draft, material, details, quantity])
  const pile = positionId ? pileAt(store, positionId).length : 0
  return <form className="move-panel" onSubmit={(event) => { event.preventDefault(); setError(positionId ? onSubmit(toChoice(material), toDetails(details, quantity)) ?? '' : 'Toca en el plano el hueco donde lo dejas.') }}>
    <header className="panel-head"><h2>{details.unitType === 'Sobrante' ? 'Registrar sobrante' : 'Registrar material'}</h2><button type="button" className="button button-small" onClick={onCancel}>Cancelar</button></header>
    <div className="move-scroll">
      <div className="route route-single"><span><small>Hueco</small>{positionId ? <Plate tone="go">{positionCode(store, positionId)}</Plate> : <em>Tócalo en el plano</em>}</span></div>
      {pile > 0 && <p className="notice">Ya hay {pile === 1 ? 'un paquete' : `${pile} paquetes`}. Este quedará encima.</p>}
      <MaterialPicker store={store} draft={material} onChange={setMaterial} />
      {like && <p className="notice">Copiado del paquete anterior. Cambia lo que sea distinto.</p>}
      <Suggestions store={store} options={details.unitType === 'Sobrante' ? suggestRemnantPositions(store) : suggestPositions(store, material.mode === 'pick' ? material.materialId : undefined)} chosen={positionId} onPick={onPosition} />
      <TypePicker draft={details} onChange={setDetails} />
      <div className="field">Cantidad<div className="quantity-row"><Stepper value={quantity} onChange={setQuantity} label="Cantidad" /><CountButton onUse={setQuantity} /></div></div>
      <details className="more" open><summary>Datos de la etiqueta</summary><LabelFields store={store} draft={details} onChange={setDetails} /></details>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
    <footer className="panel-foot"><button className="button button-primary button-wide">Registrar</button></footer>
  </form>
}
