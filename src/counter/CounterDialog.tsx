import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSweep } from '../ui/useSweep'
import { sheets as sheetsText } from '../data/labels'
import Icon from '../ui/Icon'
import { Dialog } from '../ui/parts'
import { closePhoto, countPhoto, openPhoto, type Photo } from './photo'
import { examplePoints, loadExample } from './example'
import { Loupe, PhotoView } from './PhotoView'
import { addSheet, positionOnStack, removeNearestSheet } from './sheetMarks'
import type { Point, SheetSpan, StackCount } from './stackCounter'

type Status = { text: string; good?: boolean }
function describe(result: StackCount): Status {
  if (result.pixelsPerSheet < 5) return { text: 'Las chapas salen muy pequeñas. Acércate más o repasa las marcas.' }
  if (!result.regular) return { text: 'La pila es irregular. Repasa las marcas una a una.' }
  if (result.reliability === 'high') return { text: 'Fiabilidad alta. Echa un vistazo a las marcas.', good: true }
  return { text: result.reliability === 'medium' ? 'Fiabilidad media. Repasa las marcas.' : 'Fiabilidad baja. Repasa las marcas o prueba en una zona más clara.' }
}

type Props = { /** Abre la foto de ejemplo y la cuenta sola. */ autoExample?: boolean; registered?: number; useLabel?: (count: number) => string; onUse: (count: number) => void; onClose: () => void }
export default function CounterDialog({ autoExample, registered, useLabel, onUse, onClose }: Props) {
  const [photo, setPhoto] = useState<Photo>()
  const [top, setTop] = useState<Point>()
  const [bottom, setBottom] = useState<Point>()
  const [sheets, setSheets] = useState<SheetSpan[]>([])
  const [status, setStatus] = useState<Status>()
  const [progress, setProgress] = useState<number>()
  const [mode, setMode] = useState<'add' | 'remove'>()
  const [edited, setEdited] = useState(false)
  const [error, setError] = useState('')
  const [run, setRun] = useState(0)
  const { shown, sweeping } = useSweep(sheets.length, edited ? 0 : run)
  const camera = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  // Si se mueve un punto mientras cuenta, el resultado anterior se descarta.
  const request = useRef(0)
  const latest = useRef<Photo>()
  latest.current = photo
  useEffect(() => () => { request.current += 1; if (latest.current) closePhoto(latest.current) }, [])

  useEffect(() => { if (autoExample) void example() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Un toque al terminar: en el taller no siempre se está mirando la pantalla.
  useEffect(() => { if (run && !sweeping && !edited) navigator.vibrate?.(40) }, [run, sweeping, edited])

  const reset = () => { request.current += 1; setTop(undefined); setBottom(undefined); setSheets([]); setStatus(undefined); setProgress(undefined); setMode(undefined) }
  const load = async (source?: Blob | null) => {
    if (!source) return undefined
    setError('')
    try {
      const next = await openPhoto(source)
      if (latest.current) closePhoto(latest.current)
      reset()
      setPhoto(next)
      return next
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se ha podido abrir la foto.') }
  }
  // El ejemplo se marca y se cuenta solo: enseña el resultado antes que las instrucciones.
  const example = async () => {
    try {
      const next = await load(await loadExample())
      if (!next) return
      setTop(examplePoints.top)
      await new Promise((resolve) => setTimeout(resolve, 450))
      if (latest.current !== next) return
      setBottom(examplePoints.bottom)
      void count(examplePoints.top, examplePoints.bottom, next)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se ha podido cargar la foto de ejemplo.') }
  }
  const count = async (from: Point, to: Point, source = photo) => {
    if (!source) return
    const current = ++request.current
    setSheets([]); setStatus(undefined); setMode(undefined); setEdited(false); setProgress(0)
    try {
      const result = await countPhoto(source, from, to, { onProgress: (value) => { if (request.current === current) setProgress(value) }, isCancelled: () => request.current !== current })
      if (request.current !== current) return
      setSheets(result.sheets); setStatus(describe(result)); setRun((now) => now + 1)
    } catch (reason) {
      if (request.current === current) setStatus({ text: reason instanceof Error ? reason.message : 'No se ha podido contar.' })
    } finally { if (request.current === current) setProgress(undefined) }
  }
  const tap = (point: Point) => {
    if (!photo || progress !== undefined) return
    if (!top) setTop(point)
    else if (!bottom) {
      const [first, last] = point.y < top.y ? [point, top] : [top, point]
      setTop(first); setBottom(last); void count(first, last)
    } else if (mode) {
      const at = positionOnStack(point, top, bottom, photo.width / photo.height)
      setEdited(true)
      setSheets((now) => mode === 'add' ? addSheet(now, at) : removeNearestSheet(now, at))
      setStatus({ text: 'Corregido a mano. Repasa que no falte ni sobre ninguna.' })
    }
  }
  const moving = (which: 'top' | 'bottom', point: Point) => { request.current += 1; setProgress(undefined); setSheets([]); setStatus(undefined); if (which === 'top') setTop(point); else setBottom(point) }
  const counting = progress !== undefined
  const zoomHeight = top && bottom ? Math.min(.2, Math.max(.02, Math.abs(bottom.y - top.y) * .16)) : .1

  return createPortal(<Dialog wide title="Contar chapas" onClose={onClose}>
    {/* `capture` abre la cámara trasera en móvil y tablet; en PC se comporta como elegir archivo. */}
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(event) => { void load(event.target.files?.[0]); event.target.value = '' }} />
    <input ref={file} type="file" accept="image/*" hidden onChange={(event) => { void load(event.target.files?.[0]); event.target.value = '' }} />
    {!photo ? <div className="counter-start">
      <p>Haz una foto de frente a los cantos, con la pila llenando la imagen de arriba abajo. La foto no sale de este dispositivo.</p>
      <div className="button-row">
        <button type="button" className="button button-primary touch-only" onClick={() => camera.current?.click()}>Hacer una foto</button>
        <button type="button" className="button" onClick={() => file.current?.click()}>Elegir una foto</button>
        <button type="button" className="button" onClick={() => void example()}>Probar con un ejemplo</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div> : <div className="counter">
      <PhotoView photo={photo} top={top} bottom={bottom} sheets={sheets.slice(0, shown)} total={sheets.length} onTap={tap} onDrag={(which, point) => moving(which, point)} onDrop={(which, point) => { moving(which, point); void count(which === 'top' ? point : top!, which === 'top' ? bottom! : point) }} />
      <div className="counter-side">
        {!top || !bottom ? <div className="counter-step"><strong>{top ? 'Ahora, el borde de abajo de la última chapa' : 'Toca el borde de arriba de la primera chapa'}</strong><p>Elige una zona nítida y sin reflejos. Puedes ampliar la foto.</p></div> : <>
          <div className="loupes">
            <Loupe label="Arriba" photo={photo} point={top} zoomHeight={zoomHeight} onMove={(point) => moving('top', point)} onRelease={(point) => { moving('top', point); void count(point, bottom) }} />
            <Loupe label="Abajo" photo={photo} point={bottom} zoomHeight={zoomHeight} onMove={(point) => moving('bottom', point)} onRelease={(point) => { moving('bottom', point); void count(top, point) }} />
          </div>
          <div className={`counter-result ${sweeping ? 'is-sweeping' : ''}`} data-ready={!counting && !sweeping && sheets.length > 0}><b aria-hidden={sweeping}>{counting ? '…' : shown || '—'}</b><p role="status" className={status?.good && !sweeping ? 'is-good' : ''}>{sweeping ? 'Marcando cada chapa…' : counting ? `Contando, ${Math.round(progress * 100)} %` : mode === 'add' ? 'Toca en la foto la chapa que falta.' : mode === 'remove' ? 'Toca en la foto la marca que sobra.' : status?.text ?? 'Arrastra los extremos en la foto o en las lupas.'}</p></div>
          {!counting && !sweeping && registered !== undefined && sheets.length > 0 && <p className={sheets.length === registered ? 'notice notice-good' : 'notice'}>{sheets.length === registered ? `Cuadra con lo registrado: ${sheetsText(registered)}.` : `Constan ${registered}: hay ${Math.abs(sheets.length - registered)} ${sheets.length > registered ? 'más' : 'menos'}.`}</p>}
          <div className="segmented"><button type="button" aria-pressed={mode === 'add'} disabled={counting} onClick={() => setMode(mode === 'add' ? undefined : 'add')}>Añadir chapa</button><button type="button" aria-pressed={mode === 'remove'} disabled={counting || !sheets.length} onClick={() => setMode(mode === 'remove' ? undefined : 'remove')}>Quitar chapa</button></div>
          {registered !== undefined && sheets.length === registered
            ? <button type="button" className="button button-primary button-wide" onClick={onClose}>Listo</button>
            : <button type="button" className="button button-primary button-wide" disabled={counting || !sheets.length} onClick={() => onUse(sheets.length)}>{registered !== undefined ? 'Corregir la cantidad' : sheets.length ? useLabel?.(sheets.length) ?? `Usar ${sheetsText(sheets.length)}` : 'Usar este número'}</button>}
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="button-row">{top && <button type="button" className="button button-small" onClick={reset}><Icon name="undo" size={18} />Marcar otra zona</button>}<button type="button" className="button button-small" onClick={() => file.current?.click()}>Otra foto</button></div>
      </div>
    </div>}
  </Dialog>, document.body)
}
