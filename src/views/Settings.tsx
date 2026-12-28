import { useRef, useState } from 'react'
import { createBackup, formatBackupFilename, MAX_BACKUP_BYTES, summarizeBackup, validateBackup, type AppBackup } from '../data/backup'
import { cleanName, NAME_LENGTH } from '../data/storage'
import { FamilyPicker } from '../ui/MaterialForm'
import { families, familyOf, isAvailable, materialName, packages } from '../data/labels'
import { editMaterial } from '../data/stock'
import type { Material, Store } from '../data/types'
import { Dialog, FamilyMark } from '../ui/parts'
import Icon from '../ui/Icon'

type Props = { store: Store; demo: boolean; onHome: () => void; onRename: (name: string) => void; onDesign: () => void; onRestore: (store: Store) => void; onResetDemo: () => void; onChange: (store: Store, message: string) => void; onNotify: (message: string) => void }

export default function Settings({ store, demo, onHome, onRename, onDesign, onRestore, onResetDemo, onChange, onNotify }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ backup: AppBackup; name: string } | null>(null)
  const [name, setName] = useState(store.name ?? '')
  const [reset, setReset] = useState(false)
  const [error, setError] = useState('')
  const [material, setMaterial] = useState<Material | null>(null)
  const count = (id: string) => store.stock.filter((unit) => isAvailable(unit) && unit.materialId === id).length
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(createBackup(store), null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = formatBackupFilename()
    link.click()
    URL.revokeObjectURL(url)
    onNotify('Copia descargada')
  }
  const read = async (selected?: File) => {
    if (!selected) return
    setError('')
    try {
      if (selected.size > MAX_BACKUP_BYTES) throw new Error('El archivo supera el límite de 10 MB.')
      const text = await selected.text()
      let json: unknown
      try { json = JSON.parse(text) } catch { throw new Error('El archivo no es una copia de Atopei.') }
      setPending({ backup: validateBackup(json), name: selected.name })
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se ha podido leer el archivo.') }
    if (file.current) file.current.value = ''
  }
  return <div className="view view-narrow">
    <h1>Ajustes</h1>
    <section className="setting"><div><h2>{demo ? 'Estás en la demo' : store.name ?? 'Mi taller'}</h2><p>La demo y tu taller se guardan por separado. Lo que hagas en uno no cambia el otro.</p></div><button className="button" onClick={onHome}>Cambiar de taller</button></section>
    {!demo && <section className="setting"><div><h2>Nombre del taller</h2><p>Se ve arriba, en todas las pantallas.</p></div><form className="rename" onSubmit={(event) => { event.preventDefault(); onRename(name) }}><input aria-label="Nombre del taller" value={name} maxLength={NAME_LENGTH} placeholder="Mi taller" onChange={(event) => setName(event.target.value)} /><button className="button" disabled={(cleanName(name) ?? '') === (store.name ?? '')}>Guardar nombre</button></form></section>}
    <section className="setting"><div><h2>Plano del taller</h2><p>Dibuja zonas, estanterías, máquinas y accesos, o cambia los que hay.</p></div><button className="button button-primary" onClick={onDesign}><Icon name="edit" size={18} />Editar el plano</button></section>
    <section className="setting setting-stack"><div><h2>Catálogo de materiales</h2><p>Cambiar una ficha afecta a todos los paquetes de ese material.</p></div>
      {!store.materials.length && <p>Todavía no hay materiales. Se añaden al registrar el primero.</p>}
      <ul className="catalog">{[...store.materials].sort((a, b) => a.name.localeCompare(b.name) || a.thickness - b.thickness).map((item) => <li key={item.id}><button onClick={() => setMaterial(item)}><strong><FamilyMark family={familyOf(item)} />{materialName(item)}</strong><span>{item.length} × {item.width}</span><small>{count(item.id) ? packages(count(item.id)) : 'Sin stock'}</small></button></li>)}</ul>
    </section>
    <section className="setting"><div><h2>Copia de seguridad</h2><p>Los datos se guardan solo en este navegador. La copia incluye el plano, el stock y el historial.</p>{error && <p className="error" role="alert">{error}</p>}</div>
      <div className="button-row"><button className="button" onClick={download}>Descargar copia</button><button className="button" onClick={() => file.current?.click()}>Restaurar copia</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={(event) => void read(event.target.files?.[0])} /></div></section>
    {demo && <section className="setting"><div><h2>Datos de demostración</h2><p>Vuelve al taller ficticio inicial. Se pierden los cambios que hayas hecho.</p></div><button className="button button-danger" onClick={() => setReset(true)}>Restaurar demo</button></section>}

    {pending && <Dialog title="¿Restaurar esta copia?" onClose={() => setPending(null)}><p><b>{pending.name}</b>, del {new Date(pending.backup.exportedAt).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}.</p><p>{summarizeBackup(pending.backup)}</p><p>Sustituye todos los datos actuales.</p><div className="button-row"><button className="button button-primary" onClick={() => { onRestore(pending.backup.data); setPending(null) }}>Restaurar copia</button><button className="button" onClick={() => setPending(null)}>Cancelar</button></div></Dialog>}
    {reset && <Dialog title="¿Restaurar la demo?" onClose={() => setReset(false)}><p>Se pierden los cambios que hayas hecho en la demo. Tu taller no se toca.</p><div className="button-row"><button className="button button-danger" onClick={() => { onResetDemo(); setReset(false) }}>Restaurar demo</button><button className="button" onClick={() => setReset(false)}>Cancelar</button></div></Dialog>}
    {material && <MaterialDialog material={material} used={count(material.id)} onClose={() => setMaterial(null)} onSave={(changes) => { const result = editMaterial(store, material.id, changes); if (!result.ok) return result.error; onChange(result.store, 'Material actualizado'); setMaterial(null); return null }} />}
  </div>
}

function MaterialDialog({ material, used, onClose, onSave }: { material: Material; used: number; onClose: () => void; onSave: (changes: Omit<Material, 'id' | 'active'>) => string | null }) {
  const [draft, setDraft] = useState({ name: material.name, category: material.category, reference: material.reference, thickness: String(material.thickness), length: String(material.length), width: String(material.width) })
  const [error, setError] = useState('')
  const field = (key: keyof typeof draft, label: string, numeric = false) => <label className="field">{label}<input inputMode={numeric ? 'decimal' : undefined} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>
  return <Dialog title="Editar material" onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); setError(onSave({ ...draft, thickness: Number(draft.thickness.replace(',', '.')), length: Number(draft.length), width: Number(draft.width) }) ?? '') }}>
    {used > 0 && <p className="notice">El cambio se aplicará a {packages(used)}. Para corregir solo uno, hazlo desde su ficha.</p>}
    {field('name', 'Calidad')}<div className="field">Familia<FamilyPicker value={families[familyOf(material.category === draft.category ? material : { ...material, category: draft.category })]} onChange={(category) => setDraft({ ...draft, category })} /></div><div className="field-row">{field('thickness', 'Espesor (mm)', true)}{field('length', 'Largo (mm)', true)}{field('width', 'Ancho (mm)', true)}</div>{field('reference', 'Referencia')}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="button-row"><button className="button button-primary">Guardar cambios</button><button type="button" className="button" onClick={onClose}>Cancelar</button></div>
  </form></Dialog>
}
