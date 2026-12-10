/* El editor de la invitación: los datos a la izquierda y la invitación en vivo
 * a la derecha, como «Mi firma». Sale de la ficha del médico en Prospección.
 *
 * Al guardar queda una página con enlace propio (la que abre el médico), de
 * la que salen el PDF y el mensaje de WhatsApp. Cada invitación guarda qué
 * gancho llevó y si el médico respondió: esa es la estadística con la que se
 * sugiere el gancho de las siguientes.
 */
import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { X, Copy, ExternalLink, FileDown, MessageCircle, Plus, Trash2, Lightbulb } from 'lucide-react'
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import {
  HALLAZGOS, GANCHOS, gancho as armarGancho, sugerirGancho, hallazgosDe, OPORTUNIDAD_BASE, nuevoCodigo,
  mensajeWhatsApp, waLink, PRUEBA_BASE, PROPUESTA_BASE, afirmaAlgo, PRUEBA_VIEJA,
  ENTREGAS, asignarEntrega, mensajePrevio, mensajeSeguimiento, pasoDeEntrega,
} from '@/lib/invitacion'
import { subirFotoPersona } from '@/lib/fotoPersona'
import { guardarFoto } from './useProspectos'
import FotoMedico from './FotoMedico'
import InvitacionDoc from './InvitacionDoc'
import { EditorGoogle, useInterruptorGoogle } from './GoogleEnInvitacion'
import EstadoInvitacion, { cambiarEstado } from './EstadoInvitacion'
import { cerrarTareas } from './tareas'

const idAleatorio = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), b => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 57]).join('')

function Campo({ etiqueta, ayuda, children }) {
  return (
    <label className="block">
      <span className="block text-[11.5px] font-semibold text-secondary mb-1">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-[11px] text-tertiary mt-1">{ayuda}</span>}
    </label>
  )
}

function Bloque({ titulo, children, interruptor }) {
  return (
    <section className="border-t border-border pt-4 mt-4 first:border-0 first:pt-0 first:mt-0 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-[14px] font-extrabold text-primary">{titulo}</h3>
        {interruptor}
      </div>
      {children}
    </section>
  )
}

function Interruptor({ valor, cambiar, texto }) {
  return (
    <button type="button" onClick={() => cambiar(!valor)} className="flex items-center gap-2 text-[12px] text-secondary">
      {texto}
      <span className={clsx('relative h-5 w-9 rounded-full transition-colors', valor ? 'bg-primary' : 'bg-gray-300')}>
        <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', valor ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  )
}

const CONTENIDO = ['entrega', 'codigo', 'fecha', 'medico', 'gancho', 'google', 'costo', 'propuesta', 'prueba', 'cotizacion', 'ctas', 'asesor', 'video']

// `foto` es de las primeras invitaciones, cuando se pegaba un enlace.
const fotoDe = (m) => m?.photoURL || m?.foto || ''

export default function EditorInvitacion({ orgId, uid, prospecto: p, alCambiarFoto, cerrar }) {
  const [inv, setInv] = useState(null)
  const [id, setId] = useState(null)
  const [hallazgos, setHallazgos] = useState(() => hallazgosDe(p))
  const [stats, setStats] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [estado, setEstado] = useState({ enviada: false, respondio: false, vistas: 0, clics: {} })

  /* Carga: la invitación más reciente de este médico si ya hay una; si no, una
   * nueva con la tarjeta del asesor, el número del asistente y el gancho
   * sugerido. También la estadística de todas, para sugerir. */
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const [yo, ajustes, previas, todas] = await Promise.all([
        getDoc(doc(db, 'organizations', orgId, 'members', uid)),
        getDoc(doc(db, 'organizations', orgId, 'settings', 'prospeccion')),
        // Sin orderBy a propósito: con el filtro pediría un índice compuesto.
        // Son pocas por médico; se ordenan aquí.
        getDocs(query(collection(db, 'organizations', orgId, 'invitaciones'), where('prospectoId', '==', p.id), limit(20))),
        getDocs(query(collection(db, 'organizations', orgId, 'invitaciones'), limit(1000))),
      ])
      if (!vivo) return
      const porGancho = new Map()
      todas.docs.forEach(d => {
        const x = d.data()
        if (!x.enviada) return
        const k = `${x.especialidad}|${x.gancho?.id}`
        const s = porGancho.get(k) || { especialidad: x.especialidad, gancho: x.gancho?.id, enviadas: 0, respondieron: 0 }
        s.enviadas++
        if (x.respondio) s.respondieron++
        porGancho.set(k, s)
      })
      setStats([...porGancho.values()])
      const conEntrega = todas.docs.map(d => d.data()).filter(x => x.entrega)

      if (!previas.empty) {
        const t = (x) => x.data().creadaEn?.toMillis?.() || 0
        const d = [...previas.docs].sort((a, b) => t(b) - t(a))[0]
        const x = d.data()
        setId(d.id)
        setHallazgos([...new Set([...(x.hallazgos || []), ...hallazgosDe(p)])])
        setEstado({ enviada: !!x.enviada, respondio: !!x.respondio, vistas: x.vistas || 0, clics: x.clics || {}, enviadaEn: x.enviadaEn, seguimientoEn: x.seguimientoEn, llamadaEn: x.llamadaEn })
        // Las que se armaron antes de la prueba y no se han mandado entran a ella.
        let entrega = x.entrega
        if (!entrega && !x.enviada) {
          entrega = asignarEntrega(conEntrega)
          updateDoc(d.ref, { entrega }).catch(() => {})
        }
        // Las primeras llevaban el ingreso del médico en el texto, y una prueba
        // que decía de más: se cambian. Si se hizo sin foto, toma la de quien
        // la manda.
        const autor = !x.creadaPor || x.creadaPor === uid ? yo : await getDoc(doc(db, 'organizations', orgId, 'members', x.creadaPor))
        if (!vivo) return
        setInv({
          ...x,
          costo: /ingreso estimado/i.test(x.costo || '') ? OPORTUNIDAD_BASE : x.costo,
          prueba: PRUEBA_VIEJA.test(x.prueba || '') ? PRUEBA_BASE : x.prueba,
          ...(entrega ? { entrega } : {}),
          asesor: { ...x.asesor, foto: x.asesor?.foto || fotoDe(autor.data()) },
        })
        return
      }
      const m = yo.data() || {}
      const sugerido = sugerirGancho(p, hallazgosDe(p), [...porGancho.values()])
      setInv({
        entrega: asignarEntrega(conEntrega),
        codigo: nuevoCodigo(),
        fecha: new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }),
        medico: { nombre: p.nombre, foto: p.foto || '', tratamiento: p.tratamiento || '', especialidad: p.especialidad, especialidadNombre: p.especialidadNombre || '', atiende: p.atiende || '', ciudad: p.ciudad || '', estado: p.estado || '' },
        gancho: armarGancho(sugerido.id, p),
        costo: OPORTUNIDAD_BASE,
        propuesta: PROPUESTA_BASE,
        video: ajustes.data()?.videoInvitacion || '',
        prueba: PRUEBA_BASE,
        cotizacion: { incluir: false, partidas: [{ concepto: '', detalle: '', precio: '' }], moneda: 'MXN', vigencia: '30 días', nota: '' },
        ctas: { agente: ajustes.data()?.whatsappAgente || '', asesor: m.whatsapp || '' },
        asesor: {
          nombre: m.name || '', puesto: m.puesto || '', correo: m.correoContacto || '',
          whatsapp: m.whatsapp || '', linkedin: m.linkedin || '', foto: fotoDe(m),
        },
      })
    })().catch(e => { console.error(e); toast.error('No se pudo abrir el editor') })
    return () => { vivo = false }
    // Por médico y no por `p`: la lista en vivo manda un objeto nuevo cada vez, y
    // recargar borraba lo que se estuviera escribiendo.
  }, [orgId, uid, p.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const sugerencia = useMemo(() => sugerirGancho(p, hallazgos, stats), [p, hallazgos, stats])
  const cambiarGoogle = (fn) => setInv(x => ({ ...x, google: fn(x.google) }))
  const interruptorGoogle = useInterruptorGoogle({ orgId, p, google: inv?.google, cambiar: cambiarGoogle })

  if (!inv) {
    return <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 text-white text-[14px]">Preparando la invitación…</div>
  }

  const set = (ruta, valor) => setInv(x => {
    const y = structuredClone(x)
    const partes = ruta.split('.')
    let o = y
    partes.slice(0, -1).forEach(k => { o[k] = o[k] ?? {}; o = o[k] })
    o[partes[partes.length - 1]] = valor
    return y
  })
  const campo = (ruta) => (e) => set(ruta, e.target.value)
  const elegirGancho = (gid) => set('gancho', armarGancho(gid, p))
  const marcarHallazgo = (h) => setHallazgos(xs => xs.includes(h) ? xs.filter(x => x !== h) : [...xs, h])

  const enlace = id ? `${window.location.origin}/invitacion/${orgId}/${id}` : ''

  const guardar = async () => {
    if (!inv.gancho?.titulo?.trim()) return toast.error('Falta el gancho')
    if (!inv.ctas?.agente && !inv.ctas?.asesor) return toast.error('Pon al menos un WhatsApp para los botones')
    setGuardando(true)
    try {
      const nuevo = !id
      const docId = id || idAleatorio()
      // Solo el contenido: los conteos que trae `inv` son los de cuando se abrió
      // el editor y borrarían lo que el médico haya hecho desde entonces.
      const contenido = Object.fromEntries(CONTENIDO.filter(k => inv[k] !== undefined).map(k => [k, inv[k]]))
      const { creadaPor } = inv
      await setDoc(doc(db, 'organizations', orgId, 'invitaciones', docId), {
        ...contenido,
        orgId, prospectoId: p.id, especialidad: p.especialidad, hallazgos,
        actualizadaEn: serverTimestamp(),
        ...(nuevo ? { creadaEn: serverTimestamp(), creadaPor: uid, vistas: 0, clics: {}, enviada: false, respondio: false } : {}),
      }, { merge: true })
      // La tarjeta y el número del asistente se recuerdan para la siguiente
      // invitación. Solo la propia: en la de un compañero, la tarjeta es suya.
      const a = inv.asesor || {}
      if (!creadaPor || creadaPor === uid) {
        await updateDoc(doc(db, 'organizations', orgId, 'members', uid), {
          puesto: a.puesto || '', correoContacto: a.correo || '', whatsapp: a.whatsapp || '', linkedin: a.linkedin || '',
          ...(a.foto ? { photoURL: a.foto } : {}),
        }).catch(() => {})
      }
      const recordar = { ...(inv.ctas?.agente ? { whatsappAgente: inv.ctas.agente } : {}), ...(inv.video ? { videoInvitacion: inv.video } : {}) }
      if (Object.keys(recordar).length) await setDoc(doc(db, 'organizations', orgId, 'settings', 'prospeccion'), recordar, { merge: true })
      setId(docId)
      toast.success(nuevo ? 'Invitación lista' : 'Invitación guardada')
    } catch (e) {
      toast.error(`No se pudo guardar: ${e.message}`)
    }
    setGuardando(false)
  }

  const cambiarFoto = async (file) => {
    if (!file) return
    setSubiendo(true)
    try { set('asesor.foto', await subirFotoPersona(orgId, inv.creadaPor || uid, file)) }
    catch (e) { toast.error(`No se pudo subir la foto: ${e.message}`) }
    setSubiendo(false)
  }

  const cambiarFotoMedico = async (foto) => {
    set('medico.foto', foto)
    alCambiarFoto?.(foto)
    await guardarFoto(orgId, p.id, foto)
  }

  const marcarEnviada = () => {
    if (estado.enviada) return
    setEstado(s => ({ ...s, enviada: true }))
    cambiarEstado({ orgId, uid, inv: { id, ...estado }, prospecto: p, estado: 'enviada' })
  }

  const marcar = (campo) => {
    setEstado(s => ({ ...s, [campo]: Date.now() }))
    updateDoc(doc(db, 'organizations', orgId, 'invitaciones', id), { [campo]: serverTimestamp() }).catch(() => {})
    // Lo mismo que cerrarla desde Actividad.
    const hecho = campo === 'seguimientoEn'
      ? [['seguimiento'], 'Se le mandó el seguimiento por WhatsApp']
      : [['llamada', 'interes'], 'Se le llamó']
    cerrarTareas(orgId, id, hecho[0], { estado: 'hecha', resumen: hecho[1] }).catch(e => console.error('[invitacion] tareas:', e))
  }

  const mensaje = enlace ? mensajeWhatsApp(inv, enlace) : ''
  const forma = ENTREGAS[inv.entrega]
  // En B el primer mensaje es la pregunta; la invitación va cuando contestan.
  const primero = inv.entrega === 'previo' && !estado.respondio ? mensajePrevio(inv) : mensaje
  const paso = pasoDeEntrega({ ...estado, entrega: inv.entrega })
  const telMedico = p.whatsapp || p.telefono || ''
  const copiar = (t, ok) => navigator.clipboard.writeText(t).then(() => toast.success(ok))

  const partidas = inv.cotizacion?.partidas || []

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex">
      <div className="m-auto flex h-[94vh] w-[min(1400px,97vw)] flex-col overflow-hidden rounded-card bg-surface shadow-card-md">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-extrabold text-primary truncate">Invitación para {p.nombre}</h2>
            <p className="text-[12px] text-tertiary">
              {id ? `Ref. ${inv.codigo} · ${estado.vistas} ${estado.vistas === 1 ? 'vista' : 'vistas'}` : 'Sin guardar todavía'}
            </p>
            {forma && (
              <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-0.5 text-[12px] text-secondary">
                <b className="text-primary">Prueba {forma.letra} · {forma.nombre}.</b> {forma.explica}
              </p>
            )}
          </div>
          <button onClick={cerrar} aria-label="Cerrar" className="p-1.5 text-tertiary hover:text-primary"><X size={20} /></button>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
          {/* Datos */}
          <div className="min-h-0 overflow-y-auto border-r border-border p-5">
            <FotoMedico orgId={orgId} id={p.id} valor={inv.medico?.foto} cambiar={cambiarFotoMedico} />
            <Bloque titulo="1. Lo que encontraste">
              <div className="space-y-1.5">
                {HALLAZGOS.map(h => (
                  <label key={h.id} className="flex items-start gap-2 text-[13px] text-secondary">
                    <input type="checkbox" className="mt-0.5 size-4" checked={hallazgos.includes(h.id)} onChange={() => marcarHallazgo(h.id)} />
                    {h.texto}
                  </label>
                ))}
              </div>
              <div className="rounded-card bg-surface-2 px-3 py-2.5 text-[12.5px]">
                <div className="flex items-start gap-2">
                  <Lightbulb size={15} className="mt-0.5 shrink-0 text-accent-amber" />
                  <span>
                    <b>Gancho sugerido:</b> {GANCHOS.find(g => g.id === sugerencia.id)?.titulo}
                    <span className="text-tertiary"> · {sugerencia.por}</span>
                  </span>
                </div>
                {inv.gancho?.id !== sugerencia.id && (
                  <button onClick={() => elegirGancho(sugerencia.id)} className="mt-1.5 text-[12px] font-semibold text-accent-blue">Usar el sugerido</button>
                )}
              </div>
            </Bloque>

            <Bloque titulo="2. El gancho">
              <Campo etiqueta="Gancho">
                <select className="input" value={inv.gancho?.id} onChange={e => elegirGancho(e.target.value)}>
                  {GANCHOS.map(g => <option key={g.id} value={g.id}>{g.titulo}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Título (va grande)"><textarea className="input min-h-[56px]" value={inv.gancho?.titulo || ''} onChange={campo('gancho.titulo')} /></Campo>
              <Campo etiqueta="Explicación" ayuda="Ajústala con lo que viste de este consultorio: entre más concreto, más pega.">
                <textarea className="input min-h-[96px]" value={inv.gancho?.texto || ''} onChange={campo('gancho.texto')} />
              </Campo>
              {afirmaAlgo(inv.gancho?.id) && !hallazgos.includes(inv.gancho.id) && (
                <p className="rounded-card bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900">
                  Este gancho afirma algo de su consultorio y no está marcado en el paso 1. Compruébalo antes de mandarlo, o usa el sugerido.
                </p>
              )}
              <Campo etiqueta="La oportunidad (opcional)" ayuda="Nunca pongas aquí su ingreso: es un dato interno para saber si es candidato. Déjalo vacío para no mostrarlo.">
                <textarea className="input min-h-[64px]" value={inv.costo || ''} onChange={campo('costo')} />
              </Campo>
            </Bloque>

            <Bloque titulo="Su consultorio en Google (opcional)" interruptor={
              <Interruptor texto={interruptorGoogle.consultando ? 'Consultando…' : 'Incluir'} valor={!!inv.google?.incluir}
                cambiar={v => interruptorGoogle.alternar(v).catch(e => toast.error(e.message))} />
            }>
              <EditorGoogle orgId={orgId} p={p} google={inv.google} cambiar={cambiarGoogle} />
            </Bloque>

            <Bloque titulo="3. La propuesta y la prueba">
              <Campo etiqueta="Lo que proponemos"><textarea className="input min-h-[110px]" value={inv.propuesta || ''} onChange={campo('propuesta')} /></Campo>
              <Campo etiqueta="En la industria médica (opcional)" ayuda="Sin nombres de clientes. Déjalo vacío para no mostrarlo.">
                <textarea className="input min-h-[96px]" value={inv.prueba || ''} onChange={campo('prueba')} />
              </Campo>
            </Bloque>

            <Bloque titulo="4. Cotización" interruptor={<Interruptor texto="Incluir precio" valor={!!inv.cotizacion?.incluir} cambiar={v => set('cotizacion.incluir', v)} />}>
              {inv.cotizacion?.incluir ? (
                <>
                  {partidas.map((x, i) => (
                    <div key={i} className="rounded-card border border-border p-2.5 space-y-2">
                      <div className="flex gap-2">
                        <input className="input flex-1" placeholder="Concepto" value={x.concepto} onChange={e => set(`cotizacion.partidas.${i}.concepto`, e.target.value)} />
                        <input className="input w-32" inputMode="numeric" placeholder="Precio" value={x.precio} onChange={e => set(`cotizacion.partidas.${i}.precio`, e.target.value.replace(/[^\d]/g, ''))} />
                        <button onClick={() => set('cotizacion.partidas', partidas.filter((_, k) => k !== i))} className="p-1.5 text-tertiary hover:text-red-600" aria-label="Quitar partida"><Trash2 size={15} /></button>
                      </div>
                      <input className="input" placeholder="Detalle (opcional)" value={x.detalle} onChange={e => set(`cotizacion.partidas.${i}.detalle`, e.target.value)} />
                    </div>
                  ))}
                  <button onClick={() => set('cotizacion.partidas', [...partidas, { concepto: '', detalle: '', precio: '' }])} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-blue"><Plus size={14} /> Agregar partida</button>
                  <div className="grid grid-cols-2 gap-2">
                    <Campo etiqueta="Moneda">
                      <select className="input" value={inv.cotizacion.moneda} onChange={campo('cotizacion.moneda')}><option>MXN</option><option>USD</option></select>
                    </Campo>
                    <Campo etiqueta="Vigencia"><input className="input" value={inv.cotizacion.vigencia} onChange={campo('cotizacion.vigencia')} /></Campo>
                  </div>
                  <Campo etiqueta="Nota (opcional)"><input className="input" placeholder="Ej. Precios más IVA" value={inv.cotizacion.nota} onChange={campo('cotizacion.nota')} /></Campo>
                </>
              ) : <p className="text-[12.5px] text-tertiary">Va como invitación a la demo. Préndelo cuando el médico ya pidió algo concreto.</p>}
            </Bloque>

            <Bloque titulo="5. Los botones">
              <p className="text-[12.5px] text-secondary">«Agendar mi demo» abre los horarios libres de tu Google Calendar. El médico elige uno y la confirmación le llega por correo.</p>
              <Campo etiqueta="WhatsApp de respaldo" ayuda="Sale en lugar de los horarios cuando no hay ninguno libre. Se recuerda para todas.">
                <input className="input" value={inv.ctas?.agente || ''} onChange={campo('ctas.agente')} placeholder="+1 502 660 0025" />
              </Campo>
              <Campo etiqueta="Tu WhatsApp (botón «Hablar con…»)">
                <input className="input" value={inv.ctas?.asesor || ''} onChange={campo('ctas.asesor')} />
              </Campo>
              <Campo etiqueta="Video (botón «Vea cómo funciona»)" ayuda="Los dos videos de Flow Hub ya vienen incluidos. Llénalo solo si quieres mostrar otro aquí: un enlace de YouTube o a un archivo MP4. Se recuerda para todas.">
                <input className="input" value={inv.video || ''} onChange={campo('video')} placeholder="https://…" />
              </Campo>
            </Bloque>

            <Bloque titulo="6. Tu tarjeta">
              <p className="text-[12px] text-tertiary -mt-1">Se guarda para tus siguientes invitaciones.</p>
              <div className="grid grid-cols-2 gap-2">
                <Campo etiqueta="Nombre"><input className="input" value={inv.asesor?.nombre || ''} onChange={campo('asesor.nombre')} /></Campo>
                <Campo etiqueta="Puesto"><input className="input" value={inv.asesor?.puesto || ''} onChange={campo('asesor.puesto')} /></Campo>
              </div>
              <Campo etiqueta="Correo"><input className="input" value={inv.asesor?.correo || ''} onChange={campo('asesor.correo')} placeholder="nombre.apellido@flowhub.team" /></Campo>
              <Campo etiqueta="WhatsApp"><input className="input" value={inv.asesor?.whatsapp || ''} onChange={campo('asesor.whatsapp')} /></Campo>
              <Campo etiqueta="LinkedIn"><input className="input" value={inv.asesor?.linkedin || ''} onChange={campo('asesor.linkedin')} placeholder="https://www.linkedin.com/in/…" /></Campo>
              <label className="flex items-center gap-3 cursor-pointer">
                {inv.asesor?.foto
                  ? <img src={inv.asesor.foto} alt="" className="size-12 rounded-full object-cover" />
                  : <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-tertiary"><Plus size={16} /></span>}
                <span>
                  <span className="block text-[12.5px] font-semibold text-primary">{subiendo ? 'Subiendo…' : inv.asesor?.foto ? 'Cambiar foto' : 'Subir foto'}</span>
                  <span className="block text-[11px] text-tertiary">Es la de tu ficha en Equipo. Sin foto salen tus iniciales.</span>
                </span>
                <input type="file" accept="image/*" className="hidden" disabled={subiendo}
                  onChange={e => { cambiarFoto(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            </Bloque>
          </div>

          {/* Vista previa */}
          <div className="min-h-0 overflow-y-auto bg-[#f5f5f7] p-4 md:p-8">
            <div className="mx-auto max-w-[820px] overflow-hidden rounded-3xl shadow-[0_8px_40px_rgba(0,0,0,0.08)]">
              <InvitacionDoc inv={inv} />
            </div>
          </div>
        </div>

        {/* Acciones */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
          <button onClick={guardar} disabled={guardando} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold disabled:opacity-40">
            {guardando ? 'Guardando…' : id ? 'Guardar cambios' : 'Guardar y crear enlace'}
          </button>
          {id && (
            <>
              <button onClick={() => copiar(enlace, 'Enlace copiado')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold"><Copy size={14} /> Enlace</button>
              <button onClick={() => copiar(`${enlace}?revision=1`, 'Enlace para el equipo copiado')} title="Para revisarla entre ustedes: no cuenta como abierta" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold"><Copy size={14} /> Enlace para revisar</button>
              <a href={enlace} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold"><ExternalLink size={14} /> Ver</a>
              <a href={`${enlace}?imprimir=1`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold"><FileDown size={14} /> PDF</a>
              <button onClick={() => copiar(primero, 'Mensaje copiado')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold"><Copy size={14} /> {primero === mensaje ? 'Mensaje de WhatsApp' : 'Mensaje previo'}</button>
              {telMedico && (
                <a href={waLink(telMedico, primero)} target="_blank" rel="noreferrer" onClick={marcarEnviada}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn bg-[#25D366] text-white text-[13px] font-bold">
                  <MessageCircle size={14} /> {inv.entrega === 'previo' ? (estado.respondio ? 'Mandar la invitación' : 'Mandar mensaje previo') : 'Mandar por WhatsApp'}
                </a>
              )}
              {paso === 'seguimiento' && (telMedico
                ? <a href={waLink(telMedico, mensajeSeguimiento(inv, enlace))} target="_blank" rel="noreferrer" onClick={() => marcar('seguimientoEn')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-amber-300 bg-amber-50 text-amber-900 text-[13px] font-bold"><MessageCircle size={14} /> Toca seguimiento</a>
                : <button onClick={() => { copiar(mensajeSeguimiento(inv, enlace), 'Seguimiento copiado'); marcar('seguimientoEn') }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-amber-300 bg-amber-50 text-amber-900 text-[13px] font-bold"><Copy size={14} /> Toca seguimiento</button>)}
              {paso === 'llamada' && (
                <button onClick={() => marcar('llamadaEn')} title="Márcalo cuando ya le hayas llamado, conteste o no"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-red-200 bg-red-50 text-red-700 text-[13px] font-bold">Toca llamar{telMedico ? ` · ${telMedico}` : ''} · Ya llamé</button>
              )}
              <span className="flex-1" />
              <EstadoInvitacion orgId={orgId} uid={uid} inv={{ id, ...estado }} prospecto={p} alCambiar={x => setEstado(s => ({ ...s, ...x }))} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
