/* «Completar con Google», dentro de la ficha del médico.
 *
 * Busca su consultorio en Google Maps, una persona elige cuál es, y enseña lo
 * que Google y su propio sitio dicen de él: nota, reseñas, horario, si su sitio
 * abre, si tiene WhatsApp o agenda en línea, y qué tan rápido carga en celular.
 *
 * «Usar estos datos» llena solo lo que la ficha tiene vacío (no pisa lo que el
 * equipo ya escribió) y pone la señal de Google del rate. Se guarda con el botón
 * «Guardar» de la ficha, como todo lo demás.
 *
 * Lo que se ve aquí es para el equipo: la nota de Google y la revisión del sitio
 * nunca van en la invitación.
 *
 * El servidor es netlify/functions/prospecto-google.js.
 */
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { Search, MapPin, Star, ExternalLink, Loader2, Check, X, Globe } from 'lucide-react'
import { auth } from '@/lib/firebase'

export async function pedirGoogle(orgId, accion, datos) {
  const u = auth.currentUser
  if (!u) throw new Error('No hay sesión iniciada')
  const token = await u.getIdToken()
  const res = await fetch('/.netlify/functions/prospecto-google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orgId, accion, ...datos }),
  })
  const r = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(r.error || `Falló con HTTP ${res.status}`)
  return r
}

/** La señal «Google» del rate, con los mismos cortes que dice la ficha. */
export function senalGoogle(nota, resenas) {
  if (resenas >= 50 && nota >= 4.7) return 2
  if (resenas >= 20 && nota >= 4.3) return 1
  return 0
}

const vacio = (v) => !String(v ?? '').trim()

export default function CompletarGoogle({ orgId, p, especialidad, aplicar }) {
  const [abierto, setAbierto] = useState(false)
  const consultaInicial = [p.tratamiento, p.nombre, especialidad !== '—' ? especialidad : '', p.ciudad, p.estado].filter(Boolean).join(' ')
  const [consulta, setConsulta] = useState(consultaInicial)
  const [lugares, setLugares] = useState(null)
  const [buscando, setBuscando] = useState(false)
  const [detalle, setDetalle] = useState(null) // { lugar, sitio }
  const [cargando, setCargando] = useState(false)
  const [vel, setVel] = useState(undefined) // undefined: midiendo · null: no se pudo
  const [error, setError] = useState('')

  const buscar = async () => {
    setBuscando(true); setError(''); setDetalle(null)
    try { setLugares((await pedirGoogle(orgId, 'buscar', { consulta })).lugares) } catch (e) { setError(e.message) }
    setBuscando(false)
  }

  const elegir = async (placeId) => {
    setCargando(true); setError(''); setVel(undefined)
    try {
      const d = await pedirGoogle(orgId, 'detalle', { placeId })
      setDetalle(d)
      if (d.sitio?.abre) {
        pedirGoogle(orgId, 'velocidad', { sitio: d.lugar.sitio }).then(r => setVel(r.velocidad)).catch(() => setVel(null))
      } else setVel(null)
    } catch (e) { setError(e.message) }
    setCargando(false)
  }

  // Si ya se vinculó antes, se vuelve a consultar al abrir: Google pide no
  // guardar la nota ni las reseñas, solo el id del lugar.
  useEffect(() => {
    if (abierto && p.google?.placeId && !detalle && !lugares) elegir(p.google.placeId)
    else if (abierto && !p.google?.placeId && !lugares && consulta.trim().length >= 4) buscar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto])

  const usar = () => {
    const { lugar: g, sitio: s } = detalle
    const cambio = { google: { placeId: g.placeId, consultadoEn: new Date().toISOString() } }
    const llenados = []
    const llenar = (k, v, nombre) => { if (v && vacio(p[k])) { cambio[k] = v; llenados.push(nombre) } }
    llenar('atiende', [g.nombre, g.direccion].filter(Boolean).join(' · '), 'dónde atiende')
    llenar('telefonoClinica', g.telefono, 'teléfono de la clínica')
    llenar('sitio', s?.tiene ? g.sitio : '', 'sitio')
    llenar('fuenteMaps', g.maps, 'Google Maps')
    llenar('instagram', s?.instagram || (/instagram\.com/i.test(g.sitio) ? g.sitio : ''), 'Instagram')
    llenar('facebook', s?.facebook || (/facebook\.com/i.test(g.sitio) ? g.sitio : ''), 'Facebook')
    const senal = senalGoogle(g.nota ?? 0, g.resenas ?? 0)
    cambio.senales = { ...(p.senales || {}), google: senal }
    aplicar(cambio)
    toast.success(`${llenados.length ? `Se llenó: ${llenados.join(', ')}.` : 'No había campos vacíos que llenar.'} Señal de Google: ${senal}. Falta «Guardar».`, { duration: 5000 })
    setAbierto(false)
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)}
        className="inline-flex items-center gap-1.5 rounded-btn border border-border px-3 py-1.5 text-[12.5px] font-semibold text-secondary hover:bg-surface-2 hover:text-primary">
        <MapPin size={14} /> {p.google?.placeId ? 'Ver lo que dice Google' : 'Completar con Google'}
      </button>
    )
  }

  return (
    <section className="rounded-card border border-border bg-surface-2/50 p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-semibold text-secondary inline-flex items-center gap-1.5"><MapPin size={14} /> Su consultorio en Google <span className="font-normal text-tertiary">· solo para el equipo, no va en la invitación</span></p>
        <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="p-1 text-tertiary hover:text-primary"><X size={15} /></button>
      </div>

      <div className="flex gap-1.5">
        <input className="input flex-1" value={consulta} onChange={e => setConsulta(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); buscar() } }} placeholder="Nombre, especialidad y ciudad" />
        <button type="button" onClick={buscar} disabled={buscando || consulta.trim().length < 4} className="btn-primary inline-flex items-center gap-1.5 px-3 disabled:opacity-50">
          {buscando ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Buscar
        </button>
      </div>

      {error && <p className="text-[12px] text-red-700">{error}</p>}

      {!detalle && lugares && (
        lugares.length === 0
          ? <p className="text-[12.5px] text-secondary">Google no encontró nada con esa búsqueda. Prueba con el nombre de su clínica o quita la especialidad.</p>
          : <div className="space-y-1.5">
              <p className="text-[11.5px] text-tertiary">¿Cuál es su consultorio? A veces sale el hospital o alguien con el mismo nombre.</p>
              {lugares.map(l => (
                <div key={l.placeId} className={clsx('flex items-start gap-3 rounded-btn border border-border bg-surface px-3 py-2', l.cerrado && 'opacity-60')}>
                  <div className="flex-1 min-w-0 text-[12.5px]">
                    <div className="font-semibold text-primary">{l.nombre} {l.cerrado && <span className="text-red-700 font-normal">· cerrado</span>}</div>
                    <div className="text-tertiary truncate">{[l.tipo, l.direccion].filter(Boolean).join(' · ')}</div>
                    <Nota nota={l.nota} resenas={l.resenas} />
                  </div>
                  <button type="button" onClick={() => elegir(l.placeId)} disabled={cargando}
                    className="shrink-0 inline-flex items-center gap-1 rounded-btn border border-border px-2.5 py-1.5 text-[12px] font-semibold text-accent-blue hover:bg-surface-2 disabled:opacity-50">
                    {cargando ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Es este
                  </button>
                </div>
              ))}
            </div>
      )}

      {cargando && !lugares && <p className="text-[12.5px] text-secondary inline-flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Consultando a Google…</p>}

      {detalle && <Detalle detalle={detalle} vel={vel} p={p} usar={usar} otro={() => { setDetalle(null); if (!lugares) buscar() }} />}
    </section>
  )
}

function Nota({ nota, resenas }) {
  if (!resenas) return <div className="text-[12px] text-tertiary">Sin reseñas en Google</div>
  return (
    <div className="text-[12px] text-secondary inline-flex items-center gap-1">
      <Star size={12} className="text-amber-500 fill-amber-500" /> <b>{nota?.toFixed(1)}</b> · {resenas} reseña{resenas === 1 ? '' : 's'}
    </div>
  )
}

const Si = ({ ok, si, no }) => (
  <li className={clsx('flex items-center gap-1.5', ok ? 'text-emerald-700' : 'text-secondary')}>
    {ok ? <Check size={13} /> : <X size={13} className="text-red-500" />} {ok ? si : no}
  </li>
)

function Detalle({ detalle: { lugar: g, sitio: s }, vel, p, usar, otro }) {
  const senal = senalGoogle(g.nota ?? 0, g.resenas ?? 0)
  return (
    <div className="space-y-3">
      <div className="rounded-btn border border-border bg-surface px-3 py-2.5 text-[12.5px] space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="font-semibold text-primary">{g.nombre} {g.cerrado && <span className="text-red-700 font-normal">· Google lo marca cerrado</span>}</div>
          {g.maps && <a href={g.maps} target="_blank" rel="noreferrer" className="shrink-0 text-accent-blue inline-flex items-center gap-0.5 text-[12px] font-semibold">Abrir en Maps <ExternalLink size={11} /></a>}
        </div>
        <div className="text-tertiary">{[g.tipo, g.direccion].filter(Boolean).join(' · ')}</div>
        {g.telefono && <div className="text-secondary">Tel. {g.telefono}</div>}
        <Nota nota={g.nota} resenas={g.resenas} />
        <div className="text-[11.5px] text-tertiary">Señal de Google para el rate: <b className="text-secondary">{senal}</b> de 2{p.senales?.google != null && p.senales.google !== senal ? ` (hoy la ficha dice ${p.senales.google})` : ''}</div>
        {g.horario.length > 0 && (
          <details className="text-[12px] text-secondary">
            <summary className="cursor-pointer text-tertiary">Horario</summary>
            <ul className="mt-1 space-y-0.5">{g.horario.map(h => <li key={h}>{h}</li>)}</ul>
          </details>
        )}
      </div>

      <div className="rounded-btn border border-border bg-surface px-3 py-2.5 text-[12.5px]">
        <p className="font-semibold text-primary inline-flex items-center gap-1.5 mb-1.5"><Globe size={13} /> Su sitio</p>
        {!s.tiene ? (
          <p className="text-secondary">
            {s.soloRedes ? `En Google puso su red social (${s.red}) en lugar de un sitio propio.`
              : s.directorio ? `En Google puso su perfil de ${s.directorio} en lugar de un sitio propio.`
              : 'No tiene sitio en Google.'}
          </p>
        ) : !s.abre ? (
          <p className="text-red-700">Su sitio no abre ({s.codigo === 'tiempo' ? 'tardó demasiado' : s.codigo === 'error' ? 'no responde' : `error ${s.codigo}`}). <a href={g.sitio} target="_blank" rel="noreferrer" className="text-accent-blue underline">Probarlo</a></p>
        ) : (
          <>
            <a href={g.sitio} target="_blank" rel="noreferrer" className="text-accent-blue text-[12px] break-all">{g.sitio}</a>
            <ul className="mt-1.5 grid gap-1 sm:grid-cols-2 text-[12px]">
              <Si ok={s.whatsapp} si="Botón de WhatsApp" no="Sin botón de WhatsApp" />
              <Si ok={s.agenda} si="Se puede agendar en línea" no="No se agenda en línea" />
              <Si ok={s.formulario} si="Tiene formulario" no="Sin formulario" />
              <Si ok={s.medicion} si="Mide sus visitas (Meta o Google)" no="No mide sus visitas" />
              <Si ok={s.https} si="Candado de seguridad" no="Sin candado de seguridad" />
              <Si ok={!s.gratuito} si="Dominio propio" no="Sitio en plataforma gratuita" />
            </ul>
            <div className="mt-1.5 text-[12px] text-secondary">
              {vel === undefined ? <span className="inline-flex items-center gap-1 text-tertiary"><Loader2 size={12} className="animate-spin" /> Midiendo la velocidad en celular…</span>
                : vel === null ? <span className="text-tertiary">No se pudo medir la velocidad.</span>
                : <>Velocidad en celular: <b className={vel.puntaje >= 90 ? 'text-emerald-700' : vel.puntaje >= 50 ? 'text-amber-700' : 'text-red-700'}>{vel.puntaje}</b> de 100{vel.segundos ? ` · se ve en ${vel.segundos} s` : ''}</>}
            </div>
            {s.anio && s.anio < new Date().getFullYear() - 1 && <p className="mt-1 text-[12px] text-amber-800">El pie de página dice {s.anio}: puede que no lo actualice.</p>}
            {(s.instagram || s.facebook) && (
              <p className="mt-1 text-[12px] text-secondary">Redes en su sitio: {[s.instagram, s.facebook].filter(Boolean).map(u => <a key={u} href={u} target="_blank" rel="noreferrer" className="text-accent-blue mr-2 break-all">{u.replace(/^https?:\/\/(www\.)?/, '')}</a>)}</p>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={usar} className="btn-primary inline-flex items-center gap-1.5 px-3"><Check size={14} /> Usar estos datos</button>
        <button type="button" onClick={otro} className="text-[12.5px] font-semibold text-secondary hover:text-primary">No es este</button>
        <span className="text-[11px] text-tertiary">Llena solo lo vacío; no pisa lo que ya escribiste.</span>
      </div>
    </div>
  )
}
