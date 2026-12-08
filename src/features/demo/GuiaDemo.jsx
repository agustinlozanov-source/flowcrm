/* La guía del modo demo: explica la pantalla real que está enfrente.
 *
 * Vive debajo de la pantalla y no encima, para que nada quede tapado y todo
 * se pueda seguir usando. El marco señala de qué se está hablando y deja
 * pasar los clics. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/store/authStore'
import { useDemo } from './useDemo'
import { RECORRIDO } from './recorrido'
import { prepararEjemplos } from './pacientes'
import { usePresentacion } from './usePresentacion'

/** Sigue al elemento señalado. Se mide en cada cuadro porque las columnas se
 *  desplazan, la lista llega tarde y los paneles se abren. */
function Marco({ objetivo }) {
  const marco = useRef(null)
  useEffect(() => {
    let cuadro
    let visto = null
    const medir = () => {
      const el = document.querySelector(objetivo)
      const m = marco.current
      if (m) {
        if (el && el !== visto) { visto = el; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
        const r = el?.getBoundingClientRect()
        m.style.display = r?.width ? 'block' : 'none'
        if (r) {
          // Sin salirse de la pantalla, o el borde de ese lado no se ve.
          const x = Math.max(4, r.left - 4)
          const y = Math.max(4, r.top - 4)
          m.style.transform = `translate(${x}px, ${y}px)`
          m.style.width = `${Math.min(window.innerWidth - 4, r.right + 4) - x}px`
          m.style.height = `${r.bottom + 4 - y}px`
        }
      }
      cuadro = requestAnimationFrame(medir)
    }
    medir()
    return () => cancelAnimationFrame(cuadro)
  }, [objetivo])
  return createPortal(<div ref={marco} className="demo-marco" aria-hidden="true" />, document.body)
}

export default function GuiaDemo() {
  const { org, user } = useAuthStore()
  const { punto, irA, poner, recien } = useDemo()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [preparando, setPreparando] = useState(true)

  const preparar = async (forzar) => {
    setPreparando(true)
    try {
      const nuevos = await prepararEjemplos(org.id, user.uid, { forzar })
      if (forzar && nuevos) toast.success('Pacientes de ejemplo como nuevos')
    } catch (e) {
      console.error('[demo]', e)
      toast.error(e.message || 'No se pudieron preparar los pacientes de ejemplo')
      poner(false)
      return false
    }
    setPreparando(false)
    return true
  }

  const n = Math.min(punto, RECORRIDO.length - 1)
  const p = RECORRIDO[n]
  const abrir = (i) => { irA(i); navigate(RECORRIDO[i].ruta + (RECORRIDO[i].busca || '')) }
  /* Durante la presentación, los botones de la guía mueven la presentación:
   * así se puede avanzar desde la pestaña que se comparte, y después del
   * último punto siguen las láminas del cierre. */
  const presentando = usePresentacion(s => s.activa)
  const moverPresentacion = usePresentacion(s => s.mover)

  useEffect(() => {
    if (!org?.id || !user?.uid) return
    preparar(false).then(ok => { if (ok && (recien || pathname === p.ruta)) abrir(n) })
    // Solo al encender: cambiar de punto no vuelve a preparar nada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.id, user?.uid])

  /* Quien explora por su cuenta cambia de pantalla desde la barra lateral: la
   * guía lo sigue al primer punto de esa pantalla. */
  useEffect(() => {
    if (preparando || pathname === p.ruta) return
    const i = RECORRIDO.findIndex(x => x.ruta === pathname)
    if (i >= 0) irA(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  if (preparando) {
    return <section className="demo-guia demo-guia--corta">Preparando los pacientes de ejemplo…</section>
  }
  if (pathname !== p.ruta) {
    return (
      <section className="demo-guia demo-guia--corta">
        Esta pantalla todavía no tiene guía. Puede explorarla con calma.
        <button className="pv2-btn" onClick={() => abrir(n)}>Volver al recorrido</button>
      </section>
    )
  }

  const ultimo = n === RECORRIDO.length - 1
  return (
    <section className="demo-guia" aria-label="Guía del demo">
      <Marco objetivo={p.objetivo} />
      <div className="demo-guia__titulo">
        <span>{p.pantalla} · {n + 1} de {RECORRIDO.length}</span>
        <h2 aria-live="polite">{p.titulo}</h2>
      </div>
      <div><h3>Qué está viendo</h3><p>{p.ve}</p></div>
      <div>
        <h3>Por qué le importa</h3><p>{p.importa}</p>
        {p.prueba && <p className="demo-guia__prueba">{p.prueba}</p>}
      </div>
      <div className="demo-guia__nav">
        <button className="pv2-btn pv2-btn--primary" onClick={() => (presentando ? moverPresentacion(1) : abrir(ultimo ? 0 : n + 1))}>
          {ultimo && !presentando ? 'Volver a empezar' : 'Siguiente'}
        </button>
        <div>
          <button className="pv2-btn" disabled={n === 0 && !presentando} onClick={() => (presentando ? moverPresentacion(-1) : abrir(n - 1))}>Atrás</button>
          <button className="pv2-btn" onClick={() => preparar(true)} title="Dejar los pacientes de ejemplo como al principio" aria-label="Reiniciar los pacientes de ejemplo">
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    </section>
  )
}
