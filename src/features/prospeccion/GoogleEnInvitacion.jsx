/* «Su consultorio en Google»: la sección opcional de la invitación.
 *
 * Con el lugar que se vinculó en la ficha («Completar con Google»), consulta
 * Google y la revisión de su sitio, y propone los puntos ya redactados: uno
 * fuerte (su nota y sus reseñas, que le hablan de su prestigio) y los
 * pendientes de su sitio (lo que le cuesta a quien lo busca llegar a él).
 * Quien arma la invitación elige cuáles van y los puede reescribir.
 *
 * Se guardan solo los textos y la fecha de la consulta, que la invitación
 * muestra junto a la fuente. El rate y el ingreso estimado nunca pasan por aquí.
 */
import { useState } from 'react'
import clsx from 'clsx'
import { Loader2, MapPin, RefreshCw } from 'lucide-react'
import { pedirGoogle } from './CompletarGoogle'

const hoy = () => new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })

/** Los puntos que se proponen, con los que conviene marcar de entrada. */
export function puntosDe(g, s) {
  const fuertes = []
  const pendientes = []
  if (g.resenas >= 10 && g.nota >= 4.3) {
    fuertes.push(`Su consultorio tiene ${g.nota.toFixed(1)} de 5 en Google, con ${g.resenas} reseñas de sus pacientes.`)
  } else if (g.resenas > 0 && g.resenas < 20) {
    pendientes.push(`Tiene ${g.resenas} reseña${g.resenas === 1 ? '' : 's'} en Google. Antes de elegir médico, la mayoría de los pacientes compara reseñas.`)
  }
  if (!s?.tiene) {
    pendientes.push(s?.soloRedes
      ? `Quien busca su consultorio en Google llega a su ${/instagram/i.test(s.red) ? 'Instagram' : /facebook|fb/i.test(s.red) ? 'Facebook' : 'red social'}, sin un sitio propio donde ver sus servicios y agendar.`
      : s?.directorio
        ? 'Quien busca su consultorio en Google llega a un directorio de médicos, donde también aparecen otros especialistas.'
        : 'En Google no aparece un sitio propio de su consultorio.')
  } else if (!s.abre) {
    pendientes.push('Su sitio no abrió cuando lo revisamos: quien llega a él desde Google se queda sin verlo.')
  } else {
    if (!s.agenda) pendientes.push('En su sitio no se puede agendar una cita en línea.')
    if (!s.whatsapp) pendientes.push('Su sitio no tiene un botón para escribirle por WhatsApp.')
    if (s.https === false) pendientes.push('Su sitio no tiene candado de seguridad: el navegador lo marca como «no seguro».')
  }
  return [
    ...fuertes.map((texto, i) => ({ texto, tipo: 'fuerte', usar: i === 0 })),
    ...pendientes.map((texto, i) => ({ texto, tipo: 'pendiente', usar: i < 2 })),
  ]
}

const puntoDeVelocidad = (v) => (v && v.puntaje < 50 && v.segundos >= 3
  ? { texto: `En celular, su sitio tarda ${v.segundos} segundos en mostrarse. Buena parte de quien espera tanto se va antes.`, tipo: 'pendiente' }
  : null)

/** Consulta a Google y llena los puntos; la velocidad llega después y se agrega sola. */
async function consultarGoogle(orgId, placeId, cambiar) {
  const { lugar, sitio } = await pedirGoogle(orgId, 'detalle', { placeId })
  cambiar(g => ({ ...g, incluir: true, fecha: hoy(), puntos: puntosDe(lugar, sitio) }))
  if (!sitio?.abre) return
  pedirGoogle(orgId, 'velocidad', { sitio: lugar.sitio }).then(({ velocidad }) => {
    const x = puntoDeVelocidad(velocidad)
    if (x) cambiar(g => ({ ...g, puntos: [...(g?.puntos || []), { ...x, usar: (g?.puntos || []).filter(y => y.usar && y.tipo === 'pendiente').length < 2 }] }))
  }).catch(() => {})
}

/** El bloque del editor. `cambiar(fn)` recibe la `google` de la invitación y devuelve la nueva. */
export function EditorGoogle({ orgId, p, google, cambiar }) {
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const placeId = p.google?.placeId

  const consultar = async () => {
    setCargando(true); setError('')
    try {
      await consultarGoogle(orgId, placeId, cambiar)
    } catch (e) { setError(e.message) }
    setCargando(false)
  }

  if (!placeId) {
    return <p className="text-[12.5px] text-secondary">Primero vincula su consultorio con «Completar con Google» en la ficha del médico y guárdala.</p>
  }
  if (!google?.incluir) return null

  const puntos = google.puntos || []
  const cambiarPunto = (i, cambio) => cambiar(g => ({ ...g, puntos: g.puntos.map((x, j) => (j === i ? { ...x, ...cambio } : x)) }))

  return (
    <div className="space-y-2">
      {cargando && !puntos.length && <p className="text-[12.5px] text-secondary inline-flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Consultando a Google…</p>}
      {error && <p className="text-[12px] text-red-700">{error}</p>}
      {!cargando && !error && !puntos.length && <p className="text-[12.5px] text-secondary">Google no dio nada que valga la pena mostrar de este consultorio.</p>}
      {puntos.map((x, i) => (
        <div key={i} className="flex items-start gap-2">
          <input type="checkbox" className="mt-2.5 size-4" checked={!!x.usar} onChange={() => cambiarPunto(i, { usar: !x.usar })} aria-label="Incluir este punto" />
          <div className="flex-1">
            <span className={clsx('text-[10.5px] font-bold uppercase tracking-wide', x.tipo === 'fuerte' ? 'text-emerald-700' : 'text-amber-700')}>{x.tipo === 'fuerte' ? 'A su favor' : 'Pendiente'}</span>
            <textarea className="input min-h-[52px] text-[12.5px]" value={x.texto} onChange={e => cambiarPunto(i, { texto: e.target.value })} />
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between text-[11.5px] text-tertiary">
        <span>Consultado el {google.fecha}. Lo bueno primero: le habla de su prestigio.</span>
        <button type="button" onClick={consultar} disabled={cargando} className="inline-flex items-center gap-1 font-semibold text-accent-blue disabled:opacity-50">
          <RefreshCw size={12} className={cargando ? 'animate-spin' : ''} /> Volver a consultar
        </button>
      </div>
    </div>
  )
}

/** Enciende o apaga la sección; la primera vez consulta a Google. */
export function useInterruptorGoogle({ orgId, p, google, cambiar }) {
  const [consultando, setConsultando] = useState(false)
  const alternar = async (encender) => {
    if (!encender) return cambiar(g => ({ ...g, incluir: false }))
    if (google?.puntos?.length) return cambiar(g => ({ ...g, incluir: true }))
    if (!p.google?.placeId) return cambiar(g => ({ ...g, incluir: true }))
    setConsultando(true)
    cambiar(g => ({ ...g, incluir: true, puntos: [] }))
    try {
      await consultarGoogle(orgId, p.google.placeId, cambiar)
    } catch (e) {
      cambiar(g => ({ ...g, incluir: false }))
      throw e
    } finally { setConsultando(false) }
  }
  return { alternar, consultando }
}

/** La sección, tal como la ve el médico. Solo con puntos elegidos. */
export function SeccionGoogle({ google, Seccion, TITULAR }) {
  const puntos = (google?.puntos || []).filter(x => x.usar && x.texto?.trim())
  if (!google?.incluir || !puntos.length) return null
  const fuertes = puntos.filter(x => x.tipo === 'fuerte')
  const pendientes = puntos.filter(x => x.tipo !== 'fuerte')
  return (
    <Seccion Icono={MapPin} titulo="Su consultorio en Google">
      {fuertes.map(x => (
        <p key={x.texto} className="text-[19px] sm:text-[21px] font-extrabold leading-snug" style={TITULAR}>{x.texto}</p>
      ))}
      {pendientes.length > 0 && (
        <>
          <p className={clsx('text-[15px] font-semibold text-[#3a3a3c]', fuertes.length && 'mt-5')}>Lo que hoy le cuesta a quien busca su consultorio:</p>
          <ul className="mt-2 space-y-2">
            {pendientes.map(x => (
              <li key={x.texto} className="flex gap-3 text-[16px] leading-relaxed text-[#3a3a3c]">
                <span className="mt-[9px] size-2 shrink-0 rounded-full bg-[#0058db]" />{x.texto}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-[12.5px] text-[#6e6e73]">Según Google Maps y una revisión de su sitio, el {google.fecha}.</p>
    </Seccion>
  )
}
