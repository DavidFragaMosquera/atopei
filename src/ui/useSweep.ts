import { useEffect, useState } from 'react'

/** Cuenta de 0 a `total` en poco más de un segundo. Vuelve a empezar cuando cambia `run`; con `run` 0 no anima. */
export function useSweep(total: number, run: number) {
  const [state, setState] = useState({ run: 0, value: 0 })
  useEffect(() => {
    if (!run || !total) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setState({ run, value: total }); return }
    const duration = Math.min(1700, 350 + total * 32)
    const start = performance.now()
    let frame = 0
    const tick = (time: number) => {
      const value = Math.min(total, Math.ceil(Math.max(0, time - start) / duration * total))
      setState({ run, value })
      if (value < total) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [run]) // eslint-disable-line react-hooks/exhaustive-deps
  const sweeping = run > 0 && total > 0 && (state.run !== run || state.value < total)
  return { shown: sweeping ? (state.run === run ? state.value : 0) : total, sweeping }
}
