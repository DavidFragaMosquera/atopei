import { useEffect, useRef, useState } from 'react'
import { useSweep } from '../ui/useSweep'
import { examplePoints, loadExample } from './example'
import { closePhoto, countPhoto, openPhoto, type Photo } from './photo'
import type { SheetSpan } from './stackCounter'

/** Cuenta de verdad la foto de ejemplo cuando entra en pantalla, y lo repite al pulsarla. */
export default function CountShowcase() {
  const ref = useRef<HTMLButtonElement>(null)
  const [photo, setPhoto] = useState<Photo>()
  const [spans, setSpans] = useState<SheetSpan[]>([])
  const [run, setRun] = useState(0)
  const { shown, sweeping } = useSweep(spans.length, run)
  useEffect(() => {
    let gone = false
    let opened: Photo | undefined
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      try {
        opened = await openPhoto(await loadExample())
        if (gone) { closePhoto(opened); return }
        setPhoto(opened)
        const result = await countPhoto(opened, examplePoints.top, examplePoints.bottom, { isCancelled: () => gone })
        if (!gone) { setSpans(result.sheets); setRun(1) }
      } catch { /* Sin foto, el apartado se queda con su texto. */ }
    }, { threshold: .35 })
    observer.observe(ref.current!)
    return () => { gone = true; observer.disconnect(); if (opened) closePhoto(opened) }
  }, [])
  const { top, bottom } = examplePoints
  return <button className="showcase" ref={ref} onClick={() => setRun((now) => now && now + 1)} aria-label={`Foto de una pila con ${spans.length || 32} chapas marcadas. Repetir el conteo`}>
    {photo && <><img src={photo.url} alt="" />
      <svg viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true">
        {spans.slice(0, shown).map(({ from, to }, index) => {
          const y = (top.y + (bottom.y - top.y) * (from + to) / 2) * photo.height
          return <line key={index} x1={top.x * photo.width - 26} x2={top.x * photo.width + 26} y1={y} y2={y - 2} className={index % 2 ? 'mark-odd' : 'mark-even'} />
        })}
      </svg>
      <span className={`showcase-count ${sweeping ? 'is-sweeping' : ''}`}><b>{shown}</b>chapas</span></>}
  </button>
}
