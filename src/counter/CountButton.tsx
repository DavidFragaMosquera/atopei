import { lazy, Suspense, useState } from 'react'
import Icon from '../ui/Icon'

// El contador se descarga solo cuando alguien lo abre.
const CounterDialog = lazy(() => import('./CounterDialog'))

type Props = {
  /** Cantidad anotada, si se cuenta para comprobar un paquete. */
  registered?: number
  /** Texto del botón final. */
  useLabel?: (count: number) => string
  onUse: (count: number) => void
  className?: string
}
/** Abre el contador. Nunca cambia el stock: devuelve el número a quien lo pidió. */
export default function CountButton({ registered, useLabel, onUse, className = '' }: Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className={`button ${className}`} onClick={() => setOpen(true)}><Icon name="camera" size={18} />Contar chapas</button>
    {open && <Suspense fallback={null}><CounterDialog registered={registered} useLabel={useLabel} onClose={() => setOpen(false)} onUse={(count) => { setOpen(false); onUse(count) }} /></Suspense>}
  </>
}
