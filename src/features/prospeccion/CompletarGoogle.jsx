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
import { Search, MapPin, Star, ExternalLink, Loader2, Check, X, Globe, Images } from 'lucide-react'
import { auth } from '@/lib/firebase'
import { useEncuadre } from './EncuadrarFoto'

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

/** @param ponerFoto  (archivo) => Promise · la guarda como foto del médico, igual que si se subiera a mano */
export default function CompletarGoogle({ orgId, p, especialidad, aplicar, ponerFoto }) {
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

      {detalle && <Detalle orgId={orgId} detalle={detalle} vel={vel} p={p} usar={usar} ponerFoto={ponerFoto} otro={() => { setDetalle(null); if (!lugares) buscar() }} />}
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

function Detalle({ orgId, detalle: { lugar: g, sitio: s }, vel, p, usar, ponerFoto, otro }) {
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

      {g.fotos?.length > 0 && ponerFoto && <Fotos orgId={orgId} fotos={g.fotos} ponerFoto={ponerFoto} />}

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

/* Las fotos de su ficha en Maps. Las miniaturas se piden solo al tocar «Ver
 * fotos»: cada una cuesta una consulta a Google. La elegida se baja entera y
 * se guarda como la foto del médico. */
function Fotos({ orgId, fotos, ponerFoto }) {
  const [urls, setUrls] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [elegida, setElegida] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [puesta, setPuesta] = useState(null)
  const { encuadrar, ventana } = useEncuadre()

  const ver = async () => {
    setCargando(true)
    try { setUrls((await pedirGoogle(orgId, 'miniaturas', { nombres: fotos.map(f => f.nombre) })).urls) }
    catch (e) { toast.error(e.message) }
    setCargando(false)
  }

  const usarFoto = async () => {
    setGuardando(true)
    try {
      const { tipo, base64 } = await pedirGoogle(orgId, 'foto', { nombre: fotos[elegida].nombre })
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
      const archivo = await encuadrar(new File([bytes], `google-${Date.now()}.jpg`, { type: tipo }))
      if (!archivo) { setGuardando(false); return }
      await ponerFoto(archivo)
      setPuesta(elegida)
      toast.success('Foto del médico guardada')
    } catch (e) { toast.error(`No se pudo poner la foto: ${e.message}`) }
    setGuardando(false)
  }

  return (
    <div className="rounded-btn border border-border bg-surface px-3 py-2.5 text-[12.5px]">
      {ventana}
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-primary inline-flex items-center gap-1.5"><Images size={13} /> Fotos en Google Maps <span className="font-normal text-tertiary">· {fotos.length}</span></p>
        {!urls && (
          <button type="button" onClick={ver} disabled={cargando} className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent-blue disabled:opacity-50">
            {cargando ? <Loader2 size={12} className="animate-spin" /> : null} Ver fotos
          </button>
        )}
      </div>
      {urls && (
        <>
          <p className="mt-1 text-[11.5px] text-tertiary">Elige la que irá como foto del médico. Muchas son del consultorio o las subieron pacientes: busca una donde salga él.</p>
          <div className="mt-2 grid grid-cols-4 sm:grid-cols-5 gap-1.5">
            {urls.map((u, i) => u && (
              <button key={i} type="button" onClick={() => setElegida(i)} title={fotos[i].autor ? `Foto de ${fotos[i].autor}` : ''}
                className={clsx('relative aspect-square overflow-hidden rounded-md border-2', elegida === i ? 'border-accent-blue' : 'border-transparent')}>
                <img src={u} alt="" className="size-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
                {puesta === i && <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-emerald-600 text-white"><Check size={12} /></span>}
              </button>
            ))}
          </div>
          {elegida != null && (
            <div className="mt-2 flex items-center gap-2">
              <button type="button" onClick={usarFoto} disabled={guardando || puesta === elegida} className="btn-primary inline-flex items-center gap-1.5 px-3 disabled:opacity-50">
                {guardando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {puesta === elegida ? 'Es su foto' : 'Usar como foto del médico'}
              </button>
              {fotos[elegida].autor && <span className="text-[11px] text-tertiary">Foto de {fotos[elegida].autor}, en Google Maps</span>}
            </div>
          )}
        </>
      )}
    </div>
  )
}
