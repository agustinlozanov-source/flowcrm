/* Lo que abre «Agendar mi demo»: el médico elige día y hora, deja su correo y
 * la cita queda hecha (ver netlify/functions/demo.js).
 *
 * Sin `invitacion` es la vista previa del editor: horarios de ejemplo y no se
 * guarda nada. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarCheck, Check, MessageCircle, Video, X } from 'lucide-react'

const TITULAR = { fontFamily: "'Plus Jakarta Sans', Inter, Arial, sans-serif" }
const URL_DEMO = '/.netlify/functions/demo'

const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const hora = (d) => d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true })
const largo = (d) => mayuscula(d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })).replace(',', '')
function diaCorto(d) {
  const faltan = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5)
  return faltan === 0 ? 'Hoy' : faltan === 1 ? 'Mañana'
    : mayuscula(d.toLocaleDateString('es-MX', faltan < 7 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })).replace(',', '')
}

function ejemplo() {
  const r = []
  for (let n = 1; n <= 9; n++) {
    const d = new Date()
    d.setDate(d.getDate() + n)
    if ([0, 6].includes(d.getDay())) continue
    for (const h of [9, 10, 12, 13, 16, 17, 18]) if ((h + n) % 4) { d.setHours(h, n % 2 ? 30 : 0, 0, 0); r.push(d.toISOString()) }
  }
  return { horarios: r, cita: null }
}

async function pedir(url, opciones) {
  const r = await fetch(url, opciones)
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(d.error || 'No pudimos abrir la agenda'), { estado: r.status })
  return d
}

export default function AgendarDemo({ invitacion, asesor, whatsapp, onCerrar }) {
  const [datos, setDatos] = useState(null) // { horarios, cita }
  const [dia, setDia] = useState('')
  const [elegido, setElegido] = useState(null)
  const [correo, setCorreo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [lista, setLista] = useState(null) // { cita, correoEnviado }
  const [cambiando, setCambiando] = useState(false)
  const entrada = useRef(null)
  const { orgId, id } = invitacion || {}

  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = '' }
  }, [onCerrar])

  const cargar = () => (id ? pedir(`${URL_DEMO}?o=${encodeURIComponent(orgId)}&i=${encodeURIComponent(id)}`) : Promise.resolve(ejemplo()))
    .then(setDatos).catch(() => setDatos({ horarios: [], cita: null }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar() }, [orgId, id])

  const dias = useMemo(() => {
    const m = new Map()
    for (const iso of datos?.horarios || []) {
      const d = new Date(iso)
      const k = d.toDateString()
      m.set(k, [...(m.get(k) || []), d])
    }
    return [...m.entries()]
  }, [datos])
  // Tres para decidir rápido: lo más pronto, una tarde y otra mañana.
  const sugeridos = dias.slice(0, 3).map(([, hs], n) => (n === 1 && hs.find(h => h.getHours() >= 15)) || hs[0])
  const delDia = (dias.find(([k]) => k === dia) || dias[0])?.[1] || []

  const elegir = (d) => {
    setElegido(d)
    setDia(d.toDateString())
    setError('')
    setTimeout(() => entrada.current?.focus(), 50)
  }

  const confirmar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      const r = id
        ? await pedir(URL_DEMO, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ o: orgId, i: id, inicio: elegido.toISOString(), correo, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }),
        })
        : { cita: { inicio: elegido.toISOString(), link: '' }, correoEnviado: true }
      setLista(r)
    } catch (x) {
      setError(x.message)
      // Se lo ganaron: se vuelven a leer los horarios.
      if (x.estado === 409) { setElegido(null); await cargar() }
    }
    setEnviando(false)
  }

  const cita = lista?.cita || (!cambiando && datos?.cita)
  const boton = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-[16px] font-bold no-underline'
  const porWhatsApp = whatsapp && (
    <a href={whatsapp} target="_blank" rel="noreferrer" className={`${boton} bg-[#070708] text-white`}><MessageCircle size={18} /> Escribir por WhatsApp</a>
  )

  return (
    <div role="dialog" aria-modal="true" aria-label="Agendar mi demo" className="no-imprimir fixed inset-0 z-[80] flex bg-black/60 sm:p-6">
      <div className="m-auto flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-[#070708] sm:h-auto sm:max-h-full sm:max-w-[640px] sm:rounded-3xl">
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-8 sm:pt-7">
          <div>
            <h2 className="text-[25px] font-extrabold leading-tight tracking-tight" style={TITULAR}>{cita ? 'Su demo está agendada' : 'Elija cuándo quiere su demo'}</h2>
            {!cita && <p className="mt-1 text-[15px] text-[#3a3a3c]">30 minutos por videollamada{asesor ? ` con ${asesor}` : ''}.</p>}
            {!id && <p className="mt-2 text-[13px] text-[#8a5a00]">Vista previa con horarios de ejemplo. El médico ve los que tengas libres.</p>}
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f0f0f3]"><X size={20} /></button>
        </div>

        {!datos ? (
          <p className="px-5 py-16 text-center text-[15px] text-[#6e6e73]">Buscando horarios libres…</p>
        ) : cita ? (
          <div className="overflow-y-auto px-5 pb-8 pt-2 sm:px-8">
            <div className="flex items-center gap-4 rounded-2xl bg-[#eef5ff] p-5">
              <CalendarCheck size={34} className="shrink-0 text-[#0058db]" />
              <p className="text-[19px] font-extrabold leading-snug">{largo(new Date(cita.inicio))}<br />{hora(new Date(cita.inicio))}</p>
            </div>
            {lista && (
              <p className="mt-4 flex gap-2 text-[15.5px] leading-relaxed text-[#3a3a3c]">
                {lista.correoEnviado
                  ? <><Check size={20} className="mt-0.5 shrink-0 text-[#0d7a6d]" /><span>Le enviamos la confirmación a <b>{correo}</b>. Si no la ve, revise su correo no deseado.</span></>
                  : 'Su cita quedó guardada, pero no pudimos enviarle el correo. Guarde el enlace de la videollamada.'}
              </p>
            )}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {cita.link && <a href={cita.link} target="_blank" rel="noreferrer" className={`${boton} bg-[#0058db] text-white`}><Video size={18} /> Enlace de la videollamada</a>}
              <button onClick={() => { setLista(null); setElegido(null); setCambiando(true); setDatos(null); cargar() }} className={`${boton} border border-[#d2d2d7]`}>Cambiar horario</button>
            </div>
          </div>
        ) : dias.length === 0 ? (
          <div className="px-5 pb-10 pt-4 sm:px-8">
            <p className="text-[16px] leading-relaxed text-[#3a3a3c]">En este momento no hay horarios en línea. Escríbanos y acordamos uno con usted.</p>
            <div className="mt-5">{porWhatsApp}</div>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-8">
              {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-[14.5px] text-red-800">{error}</p>}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {sugeridos.map(d => (
                  <button key={d.toISOString()} onClick={() => elegir(d)} aria-pressed={+elegido === +d}
                    className={`rounded-2xl border-2 px-2.5 py-3.5 text-left sm:px-4 ${+elegido === +d ? 'border-[#0058db] bg-[#0058db] text-white' : 'border-[#cfe0fb] bg-[#eef5ff]'}`}>
                    <span className="block text-[14px] font-semibold">{diaCorto(d)}</span>
                    <span className="mt-0.5 block whitespace-nowrap text-[15.5px] font-extrabold sm:text-[18px]">{hora(d)}</span>
                  </button>
                ))}
              </div>

              <h3 className="mb-2.5 mt-6 text-[15px] font-bold">O elija otro día</h3>
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
                {dias.map(([k, hs]) => {
                  const activo = hs === delDia
                  return (
                    <button key={k} onClick={() => { setDia(k); setElegido(null) }} aria-pressed={activo}
                      className={`shrink-0 rounded-2xl border px-4 py-2 text-center ${activo ? 'border-[#070708] bg-[#070708] text-white' : 'border-[#d2d2d7]'}`}>
                      <span className="block text-[13px]">{mayuscula(hs[0].toLocaleDateString('es-MX', { weekday: 'short' }))}</span>
                      <span className="block text-[18px] font-extrabold leading-tight">{hs[0].getDate()}</span>
                      <span className="block text-[12px]">{hs[0].toLocaleDateString('es-MX', { month: 'short' })}</span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {delDia.map(d => (
                  <button key={d.toISOString()} onClick={() => elegir(d)} aria-pressed={+elegido === +d}
                    className={`min-h-12 rounded-xl border text-[15.5px] font-semibold ${+elegido === +d ? 'border-[#0058db] bg-[#0058db] text-white' : 'border-[#d2d2d7]'}`}>{hora(d)}</button>
                ))}
              </div>
              <p className="mt-3 text-[13px] text-[#6e6e73]">Horarios en la hora de su ciudad.</p>
            </div>

            {elegido && (
              <form onSubmit={confirmar} className="shrink-0 border-t border-[#e8e8ed] bg-white px-5 py-4 sm:px-8 sm:pb-6">
                <p className="text-[16px] font-extrabold">{largo(elegido)}, {hora(elegido)}</p>
                <label className="mt-2 block text-[14px] text-[#3a3a3c]" htmlFor="correo-demo">¿A qué correo le enviamos el enlace?</label>
                <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                  <input id="correo-demo" ref={entrada} type="email" required autoComplete="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="su@correo.com"
                    className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#b8b8be] px-4 text-[16px] outline-none focus:border-[#0058db]" />
                  <button disabled={enviando} className={`${boton} bg-[#0058db] text-white disabled:opacity-60`}>{enviando ? 'Agendando…' : 'Confirmar mi demo'}</button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  )
}
