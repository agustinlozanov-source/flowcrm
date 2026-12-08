/* Lo que ve el médico durante la presentación, en la pestaña que se comparte.
 *
 * Si el paso es una lámina, la pinta a pantalla completa encima de la app. Si
 * es un punto del recorrido, quita la lámina y lleva la app a esa pantalla,
 * con la guía del modo demo. Quien presenta lo mueve desde /presentar; aquí
 * también se avanza con las flechas o con un presentador de diapositivas. */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { usePresentacion } from './usePresentacion'
import { useDemo } from './useDemo'
import { PASOS, contexto } from './secuencia'
import { RECORRIDO } from './recorrido'
import Lamina, { Escenario } from './Laminas'
import './presentacion.css'

export default function Presentacion() {
  const { activa, paso, medico, respuestas, mover, responder, terminar } = usePresentacion()
  const irA = useDemo(s => s.irA)
  const navigate = useNavigate()
  const p = PASOS[paso]

  /* Al llegar a un punto del recorrido, la app va a esa pantalla. Solo cuando
   * cambia el paso: si quien presenta se mueve a mano, no se le regresa. */
  useEffect(() => {
    if (!activa || p?.recorrido == null || p.recorrido < 0) return
    const r = RECORRIDO[p.recorrido]
    irA(p.recorrido)
    navigate(r.ruta + (r.busca || ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activa, paso])

  const hayLamina = activa && !!p?.lamina
  useEffect(() => {
    if (!hayLamina) return
    const tecla = (e) => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); mover(1) }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); mover(-1) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [hayLamina, mover])

  if (!hayLamina) return null
  return (
    <div className="pres-pantalla" role="dialog" aria-label="Presentación">
      <Escenario>
        <Lamina
          tipo={p.lamina} eligiendo={p.eligiendo}
          d={contexto(medico || {}, respuestas)} r={respuestas}
          onElegirFase={(n) => responder('fase', n)}
        />
      </Escenario>
      <div className="pres-pantalla__nav">
        <button type="button" onClick={() => mover(-1)} disabled={paso === 0} aria-label="Lámina anterior"><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => mover(1)} aria-label="Siguiente"><ChevronRight size={18} /></button>
        {/* Por si se cerró la pestaña de quien presenta sin terminar. */}
        <button type="button" onClick={() => { if (window.confirm('¿Salir de la presentación?')) terminar() }} aria-label="Salir de la presentación" title="Salir de la presentación"><X size={16} /></button>
      </div>
    </div>
  )
}
