/* Prospección · Área médica.
 *
 * La base de médicos que el equipo investiga: cada especialidad con su
 * responsable, la cédula como llave para que nadie repita a nadie, y los tres
 * resultados del diagrama del equipo (Aceptado, Pendiente, Descartado) siempre
 * con su motivo. Nada de aquí toca un embudo hasta que alguien aprieta «Pasar a
 * embudo». Ver src/lib/prospeccion.js.
 */
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { Plus, Upload, Search, Users, CheckCircle2, Clock, XCircle, ArrowRightCircle, X, Download, ExternalLink, AlertTriangle, Mail } from 'lucide-react'
import EditorInvitacion from '@/features/prospeccion/EditorInvitacion'
import { useAuthStore } from '@/store/authStore'
import { useTeam } from '@/hooks/useTeam'
import { partirCSV, armarCSV, descargarTexto, normalizar } from '@/lib/csv'
import {
  ESPECIALIDADES, REVISION, ESTADOS_MX, PROSPECTO_VACIO, UMBRAL_INGRESO, COLUMNAS_PROSPECTOS,
  nombreEspecialidad, nombreRevision, pideMotivo, faltantes, cedulaValida, filaAProspecto,
} from '@/lib/prospeccion'
import {
  useProspectos, useResponsables, useEmbudos, buscarRepetidos, crearProspecto,
  actualizarProspecto, pasarAEmbudo, Repetido,
} from '@/features/prospeccion/useProspectos'

const TONO = {
  verde: 'bg-green-50 text-green-700 border-green-200',
  ambar: 'bg-amber-50 text-amber-800 border-amber-200',
  rojo: 'bg-red-50 text-red-700 border-red-200',
}
const tonoDe = (rev) => TONO[REVISION.find(r => r.id === rev)?.tono] || TONO.ambar
const pesos = (n) => (Number(n) ? '$' + Math.round(Number(n)).toLocaleString('es-MX') : '—')
const ms = (t) => (t?.toMillis ? t.toMillis() : 0)
const esHoy = (t) => { const m = ms(t); return m && new Date(m).toDateString() === new Date().toDateString() }

export default function Prospeccion() {
  const { org, user } = useAuthStore()
  const orgId = org?.id
  const { members } = useTeam()
  const { lista, error } = useProspectos(orgId)
  const { mapa: responsables, guardar: guardarResponsables } = useResponsables(orgId)
  const embudos = useEmbudos(orgId)

  const [buscar, setBuscar] = useState('')
  const [fEsp, setFEsp] = useState('')
  const [fRev, setFRev] = useState('')
  const [fResp, setFResp] = useState('')
  const [fEstado, setFEstado] = useState('')
  const [abierto, setAbierto] = useState(null) // prospecto | 'nuevo'
  const [importando, setImportando] = useState(false)
  const [configurando, setConfigurando] = useState(false)

  const nombreDe = (uid) => members.find(m => m.id === uid)?.name || (uid ? 'Alguien que ya no está' : 'Sin responsable')

  const visibles = useMemo(() => {
    const q = normalizar(buscar)
    return (lista || []).filter(p =>
      (!fEsp || p.especialidad === fEsp) &&
      (!fRev || p.revision === fRev) &&
      (!fResp || p.responsable === fResp) &&
      (!fEstado || p.estado === fEstado) &&
      (!q || normalizar([p.nombre, p.cedula, p.ciudad, p.atiende].join(' ')).includes(q)))
  }, [lista, buscar, fEsp, fRev, fResp, fEstado])

  const conteo = useMemo(() => {
    const c = { total: lista?.length || 0, aceptado: 0, pendiente: 0, descartado: 0, enEmbudo: 0 }
    for (const p of lista || []) { c[p.revision] = (c[p.revision] || 0) + 1; if (p.leadId) c.enEmbudo++ }
    return c
  }, [lista])

  /* El avance del día por persona: lo que dio de alta hoy y lo que aceptó. Es
   * lo que deja ver si la búsqueda se está moviendo sin preguntarle a nadie. */
  const hoy = useMemo(() => {
    const por = new Map()
    for (const p of lista || []) {
      const quien = p.responsable || p.creadoPor || ''
      if (!por.has(quien)) por.set(quien, { quien, nuevos: 0, aceptados: 0, total: 0 })
      const x = por.get(quien)
      x.total++
      if (esHoy(p.creadoEn)) x.nuevos++
      if (p.revision === 'aceptado') x.aceptados++
    }
    return [...por.values()].sort((a, b) => b.nuevos - a.nuevos || b.total - a.total)
  }, [lista])

  if (!orgId) return null

  return (
    <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display text-[24px] font-extrabold text-primary">Prospección · Área médica</h1>
          <p className="text-[13px] text-secondary">Médicos investigados y validados. Nadie entra a un embudo hasta que alguien lo pasa a propósito.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setConfigurando(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold hover:bg-surface-2">
            <Users size={15} /> Responsables
          </button>
          <button onClick={() => setImportando(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold hover:bg-surface-2">
            <Upload size={15} /> Importar
          </button>
          <button onClick={() => setAbierto('nuevo')} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-btn bg-primary text-white text-[13px] font-bold">
            <Plus size={15} /> Nuevo médico
          </button>
        </div>
      </div>

      {/* Números */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        {[
          ['En la base', conteo.total, null],
          ['Aceptados', conteo.aceptado, 'aceptado'],
          ['Pendientes', conteo.pendiente, 'pendiente'],
          ['Descartados', conteo.descartado, 'descartado'],
          ['Ya en un embudo', conteo.enEmbudo, null],
        ].map(([t, n, rev]) => (
          <button key={t} onClick={() => rev && setFRev(fRev === rev ? '' : rev)}
            className={clsx('text-left bg-surface border rounded-card p-3.5 shadow-card', fRev && fRev === rev ? 'border-primary' : 'border-border', !rev && 'cursor-default')}>
            <div className="text-[11.5px] font-semibold text-secondary">{t}</div>
            <div className="font-display text-[26px] font-extrabold text-primary leading-tight">{n.toLocaleString('es-MX')}</div>
          </button>
        ))}
      </div>

      {/* Avance por persona */}
      {hoy.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-4">
          {hoy.map(x => (
            <button key={x.quien} onClick={() => setFResp(fResp === x.quien ? '' : x.quien)}
              className={clsx('shrink-0 text-left bg-surface border rounded-card px-3.5 py-2.5', fResp === x.quien ? 'border-primary' : 'border-border')}>
              <div className="text-[12.5px] font-semibold text-primary">{nombreDe(x.quien)}</div>
              <div className="text-[11.5px] text-secondary"><b className="text-primary">{x.nuevos}</b> hoy · {x.aceptados} aceptados · {x.total} en total</div>
            </button>
          ))}
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <label className="flex items-center gap-2 flex-1 min-w-[220px] bg-surface border border-border rounded-btn px-3 py-2">
          <Search size={15} className="text-tertiary" />
          <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por nombre, cédula, ciudad o clínica" className="flex-1 bg-transparent text-[13px] outline-none" />
        </label>
        <select value={fEsp} onChange={e => setFEsp(e.target.value)} className="input !w-auto text-[13px]" aria-label="Especialidad">
          <option value="">Todas las especialidades</option>
          {ESPECIALIDADES.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
        </select>
        <select value={fEstado} onChange={e => setFEstado(e.target.value)} className="input !w-auto text-[13px]" aria-label="Estado">
          <option value="">Todo México</option>
          {ESTADOS_MX.map(e => <option key={e} value={e}>{e}</option>)}
        </select>
        <select value={fResp} onChange={e => setFResp(e.target.value)} className="input !w-auto text-[13px]" aria-label="Responsable">
          <option value="">Todo el equipo</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
        </select>
      </div>

      {error && <p className="mb-3 rounded-card bg-red-50 text-red-700 text-[13px] px-3 py-2">No se pudo leer la base: {error}</p>}

      {/* Lista */}
      <div className="bg-surface border border-border rounded-card shadow-card overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11.5px] text-secondary border-b border-border">
              {['Médico', 'Especialidad', 'Ciudad', 'Cédula', 'Ingreso estimado', 'Revisión', 'Responsable', ''].map(h => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {lista === null ? (
              <tr><td colSpan={8} className="px-3 py-10 text-center text-tertiary">Cargando…</td></tr>
            ) : visibles.length === 0 ? (
              <tr><td colSpan={8} className="px-3 py-10 text-center text-tertiary">{lista.length ? 'Nadie coincide con los filtros.' : 'La base está vacía. Da de alta al primer médico o importa un archivo.'}</td></tr>
            ) : visibles.map(p => (
              <tr key={p.id} onClick={() => setAbierto(p)} className="border-b border-border last:border-0 hover:bg-surface-2 cursor-pointer">
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-primary">{p.nombre}</div>
                  {p.atiende && <div className="text-[11.5px] text-tertiary truncate max-w-[260px]">{p.atiende}</div>}
                </td>
                <td className="px-3 py-2.5 text-secondary">{nombreEspecialidad(p.especialidad)}</td>
                <td className="px-3 py-2.5 text-secondary">{[p.ciudad, p.estado].filter(Boolean).join(', ') || '—'}</td>
                <td className="px-3 py-2.5 text-secondary whitespace-nowrap">
                  {p.cedula || '—'}{p.cedula && (p.cedulaValidada ? <CheckCircle2 size={13} className="inline ml-1 text-green-600" aria-label="Validada en la SEP" /> : <Clock size={13} className="inline ml-1 text-amber-600" aria-label="Sin validar" />)}
                </td>
                <td className={clsx('px-3 py-2.5 whitespace-nowrap', Number(p.ingresoMensual) >= UMBRAL_INGRESO ? 'text-green-700 font-semibold' : 'text-secondary')}>{pesos(p.ingresoMensual)}</td>
                <td className="px-3 py-2.5">
                  <span className={clsx('inline-block border rounded-full px-2 py-0.5 text-[11.5px] font-semibold', tonoDe(p.revision))}>{nombreRevision(p.revision)}</span>
                  {p.leadId && <span className="ml-1.5 text-[11px] text-accent-blue font-semibold">en embudo</span>}
                </td>
                <td className="px-3 py-2.5 text-secondary whitespace-nowrap">{nombreDe(p.responsable)}</td>
                <td className="px-3 py-2.5 text-right text-tertiary">›</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lista && <p className="mt-2 text-[11.5px] text-tertiary">{visibles.length.toLocaleString('es-MX')} de {lista.length.toLocaleString('es-MX')}</p>}

      {abierto && (
        <Ficha
          orgId={orgId} uid={user?.uid} members={members} responsables={responsables} embudos={embudos}
          prospecto={abierto === 'nuevo' ? null : abierto}
          cerrar={() => setAbierto(null)}
        />
      )}
      {importando && <Importar orgId={orgId} uid={user?.uid} members={members} responsables={responsables} cerrar={() => setImportando(false)} />}
      {configurando && <Responsables members={members} mapa={responsables} guardar={guardarResponsables} cerrar={() => setConfigurando(false)} />}
    </div>
  )
}

/* ── Ficha ─────────────────────────────────────────────────────────────── */

function Modal({ titulo, cerrar, children, ancho = 'max-w-3xl' }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-4 pt-[5vh]" onClick={cerrar}>
      <div className={clsx('w-full bg-surface rounded-card shadow-card-md', ancho)} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
          <h2 className="font-display text-[17px] font-extrabold text-primary">{titulo}</h2>
          <button onClick={cerrar} aria-label="Cerrar" className="p-1 text-tertiary hover:text-primary"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Campo({ etiqueta, ayuda, children, ancho }) {
  return (
    <label className={clsx('block', ancho)}>
      <span className="block text-[11.5px] font-semibold text-secondary mb-1">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-[11px] text-tertiary mt-1">{ayuda}</span>}
    </label>
  )
}

function Ficha({ orgId, uid, members, responsables, embudos, prospecto, cerrar }) {
  const nuevo = !prospecto
  const [p, setP] = useState(() => prospecto
    ? { ...PROSPECTO_VACIO, ...prospecto, ingresoMensual: prospecto.ingresoMensual ?? '' }
    : { ...PROSPECTO_VACIO, responsable: responsables[PROSPECTO_VACIO.especialidad] || uid || '' })
  const [repetidos, setRepetidos] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [embudo, setEmbudo] = useState('')
  const [invitando, setInvitando] = useState(false)
  const espera = useRef()

  const set = (k) => (e) => {
    const v = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e
    setP(x => {
      const y = { ...x, [k]: v }
      // Al cambiar la especialidad de un alta nueva, el responsable sigue al
      // de esa especialidad, salvo que ya lo hayan cambiado a mano.
      if (k === 'especialidad' && nuevo && (!x.responsable || x.responsable === responsables[x.especialidad])) {
        y.responsable = responsables[v] || x.responsable
      }
      return y
    })
    if (k === 'cedula' || k === 'nombre') {
      clearTimeout(espera.current)
      espera.current = setTimeout(async () => {
        const datos = { cedula: k === 'cedula' ? v : p.cedula, nombre: k === 'nombre' ? v : p.nombre, excepto: prospecto?.id }
        try { setRepetidos(await buscarRepetidos(orgId, datos)) } catch { /* el aviso es ayuda, no bloqueo */ }
      }, 500)
    }
  }

  const falta = faltantes(p)
  const repetidoPorCedula = repetidos.find(r => r.por === 'cedula')

  const guardar = async () => {
    if (!p.nombre.trim()) return toast.error('Falta el nombre')
    if (p.cedula && !cedulaValida(p.cedula)) return toast.error('La cédula tiene que ser de 7 u 8 dígitos')
    if (p.revision === 'aceptado' && falta.length) return toast.error(`Para aceptarlo falta: ${falta.join(', ')}`)
    if (pideMotivo(p.revision) && !p.motivo.trim()) return toast.error(`Escribe el motivo de «${nombreRevision(p.revision)}»`)
    setGuardando(true)
    try {
      const { id, leadId, pipelineId, pasadoEn, pasadoPor, ...datos } = p
      if (nuevo) await crearProspecto(orgId, datos, uid)
      else await actualizarProspecto(orgId, prospecto.id, datos)
      toast.success(nuevo ? 'Médico registrado' : 'Ficha guardada')
      cerrar()
    } catch (e) {
      toast.error(e instanceof Repetido ? e.message : `No se pudo guardar: ${e.message}`)
      setGuardando(false)
    }
  }

  const aEmbudo = async () => {
    if (!embudo) return toast.error('Elige el embudo')
    if (p.revision !== 'aceptado' && !window.confirm('Este médico no está Aceptado. ¿Pasarlo al embudo de todos modos?')) return
    setGuardando(true)
    try {
      await pasarAEmbudo(orgId, { ...p, id: prospecto.id }, embudo, uid)
      toast.success('Ya es lead en el embudo')
      cerrar()
    } catch (e) {
      toast.error(e.message)
      setGuardando(false)
    }
  }

  return (
    <Modal titulo={nuevo ? 'Nuevo médico' : p.nombre} cerrar={cerrar}>
      <div className="p-5 space-y-5">
        {repetidos.length > 0 && (
          <div className={clsx('rounded-card border px-3.5 py-2.5 text-[12.5px]', repetidoPorCedula ? 'bg-red-50 border-red-200 text-red-800' : 'bg-amber-50 border-amber-200 text-amber-900')}>
            <div className="flex items-center gap-1.5 font-semibold mb-1"><AlertTriangle size={14} /> {repetidoPorCedula ? 'Esta cédula ya está registrada' : 'Puede que ya esté registrado'}</div>
            {repetidos.map(r => (
              <div key={r.id}>{r.nombre} · {nombreEspecialidad(r.especialidad)} · {[r.ciudad, r.estado].filter(Boolean).join(', ') || 'sin ciudad'} · {nombreRevision(r.revision)}</div>
            ))}
          </div>
        )}

        <section className="grid gap-3 md:grid-cols-2">
          <Campo etiqueta="Nombre completo"><input className="input" value={p.nombre} onChange={set('nombre')} placeholder="Como aparece en la SEP" /></Campo>
          <Campo etiqueta="Especialidad">
            <select className="input" value={p.especialidad} onChange={set('especialidad')}>
              {ESPECIALIDADES.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Estado">
            <select className="input" value={p.estado} onChange={set('estado')}>
              <option value="">Elige el estado</option>
              {ESTADOS_MX.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Ciudad o municipio"><input className="input" value={p.ciudad} onChange={set('ciudad')} /></Campo>
          <Campo etiqueta="Cédula profesional" ayuda="La llave de la base: no se puede registrar dos veces la misma.">
            <input className="input" inputMode="numeric" value={p.cedula} onChange={set('cedula')} placeholder="7 u 8 dígitos" />
          </Campo>
          <Campo etiqueta="Validación">
            <label className="flex items-center gap-2 h-[38px] text-[13px]">
              <input type="checkbox" checked={!!p.cedulaValidada} onChange={set('cedulaValidada')} className="size-4" />
              Validé la cédula y la especialidad en la SEP
              <a href="https://www.cedulaprofesional.sep.gob.mx/" target="_blank" rel="noreferrer" className="text-accent-blue inline-flex items-center gap-0.5 text-[12px]">abrir <ExternalLink size={11} /></a>
            </label>
          </Campo>
        </section>

        <section className="grid gap-3 md:grid-cols-2">
          <Campo etiqueta="Dónde atiende" ayuda="Clínica, hospital o consultorio." ancho="md:col-span-2"><input className="input" value={p.atiende} onChange={set('atiende')} /></Campo>
          <Campo etiqueta="Teléfono directo"><input className="input" value={p.telefono} onChange={set('telefono')} /></Campo>
          <Campo etiqueta="WhatsApp"><input className="input" value={p.whatsapp} onChange={set('whatsapp')} /></Campo>
          <Campo etiqueta="Correo"><input className="input" type="email" value={p.email} onChange={set('email')} /></Campo>
          <Campo etiqueta="Teléfono de la clínica" ayuda="Cuando no hay contacto directo."><input className="input" value={p.telefonoClinica} onChange={set('telefonoClinica')} /></Campo>
          <Campo etiqueta="Sitio web"><input className="input" value={p.sitio} onChange={set('sitio')} placeholder="https://" /></Campo>
          <Campo etiqueta="Doctoralia"><input className="input" value={p.doctoralia} onChange={set('doctoralia')} placeholder="https://www.doctoralia.com.mx/…" /></Campo>
          <Campo etiqueta="Instagram"><input className="input" value={p.instagram} onChange={set('instagram')} /></Campo>
          <Campo etiqueta="Facebook"><input className="input" value={p.facebook} onChange={set('facebook')} /></Campo>
          <Campo etiqueta="LinkedIn" ancho="md:col-span-2"><input className="input" value={p.linkedin} onChange={set('linkedin')} /></Campo>
        </section>

        <section className="grid gap-3 md:grid-cols-2">
          <Campo etiqueta="Ingreso mensual estimado (MXN)" ayuda={`El filtro del equipo: ${pesos(UMBRAL_INGRESO)} al mes.`}>
            <input className="input" inputMode="numeric" value={p.ingresoMensual} onChange={e => set('ingresoMensual')(e.target.value.replace(/[^\d]/g, ''))} />
          </Campo>
          <Campo etiqueta="Cómo se estimó"><input className="input" value={p.ingresoComo} onChange={set('ingresoComo')} placeholder="Ej. 3 médicos × 15 consultas × $1,200 × 22 días" /></Campo>
          <Campo etiqueta="Fuentes" ayuda="Los enlaces que respaldan la ficha, uno por renglón." ancho="md:col-span-2">
            <textarea className="input min-h-[64px]" value={p.fuentes} onChange={set('fuentes')} />
          </Campo>
        </section>

        <section className="grid gap-3 md:grid-cols-2">
          <Campo etiqueta="Revisión">
            <div className="flex gap-1.5">
              {REVISION.map(r => (
                <button key={r.id} type="button" onClick={() => set('revision')(r.id)}
                  className={clsx('flex-1 border rounded-btn px-2 py-2 text-[12.5px] font-semibold', p.revision === r.id ? tonoDe(r.id) : 'border-border text-secondary')}>
                  {r.id === 'aceptado' ? <CheckCircle2 size={13} className="inline mr-1" /> : r.id === 'pendiente' ? <Clock size={13} className="inline mr-1" /> : <XCircle size={13} className="inline mr-1" />}
                  {r.nombre}
                </button>
              ))}
            </div>
            {p.revision !== 'aceptado' && falta.length > 0 && <span className="block text-[11px] text-tertiary mt-1">Para aceptarlo falta: {falta.join(', ')}.</span>}
          </Campo>
          <Campo etiqueta="Responsable" ayuda="Sale del equipo. Por omisión, el de la especialidad.">
            <select className="input" value={p.responsable} onChange={set('responsable')}>
              <option value="">Sin responsable</option>
              {members.map(m => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            </select>
          </Campo>
          {pideMotivo(p.revision) && (
            <Campo etiqueta={p.revision === 'pendiente' ? 'Qué falta (motivo)' : 'Por qué se descarta (motivo)'} ancho="md:col-span-2">
              <input className="input" value={p.motivo} onChange={set('motivo')} placeholder={p.revision === 'pendiente' ? 'Ej. No encontré su teléfono directo' : 'Ej. Ingreso estimado debajo de $3M'} />
            </Campo>
          )}
          <Campo etiqueta="Notas" ancho="md:col-span-2"><textarea className="input min-h-[64px]" value={p.notas} onChange={set('notas')} /></Campo>
        </section>

        {!nuevo && (
          <section className="rounded-card border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-primary">Invitación personalizada</p>
              <p className="text-[12px] text-tertiary">Diagnóstico con su gancho, botones para agendar, PDF y mensaje de WhatsApp.</p>
            </div>
            <button onClick={() => setInvitando(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-btn bg-primary text-white text-[13px] font-bold">
              <Mail size={15} /> Armar invitación
            </button>
          </section>
        )}

        {!nuevo && (
          <section className="rounded-card border border-border bg-surface-2 px-4 py-3">
            {prospecto.leadId ? (
              <p className="text-[13px] text-secondary">Ya está en un embudo como lead. Lo que pase con él se ve en el Pipeline.</p>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <Campo etiqueta="Pasar a embudo" ayuda="Aquí se vuelve lead, con toda esta investigación en una nota." ancho="flex-1 min-w-[220px]">
                  <select className="input" value={embudo} onChange={e => setEmbudo(e.target.value)}>
                    <option value="">Elige el embudo</option>
                    {embudos.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </Campo>
                <button onClick={aEmbudo} disabled={guardando || !embudo} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-btn bg-accent-blue text-white text-[13px] font-bold disabled:opacity-40 mb-[18px]">
                  <ArrowRightCircle size={15} /> Pasar a embudo
                </button>
              </div>
            )}
          </section>
        )}
      </div>
      <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-border">
        <button onClick={cerrar} className="px-3.5 py-2 rounded-btn border border-border text-[13px] font-semibold">Cancelar</button>
        <button onClick={guardar} disabled={guardando || !!repetidoPorCedula} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold disabled:opacity-40">
          {guardando ? 'Guardando…' : nuevo ? 'Registrar' : 'Guardar'}
        </button>
      </div>
      {invitando && <EditorInvitacion orgId={orgId} uid={uid} prospecto={{ ...prospecto, ...p, id: prospecto.id }} cerrar={() => setInvitando(false)} />}
    </Modal>
  )
}

/* ── Responsables por especialidad ─────────────────────────────────────── */

function Responsables({ members, mapa, guardar, cerrar }) {
  const [m, setM] = useState({ ...mapa })
  return (
    <Modal titulo="Responsables por especialidad" cerrar={cerrar} ancho="max-w-lg">
      <div className="p-5 space-y-3">
        <p className="text-[12.5px] text-secondary">Cada alta nueva se le asigna sola a la persona de su especialidad. Se puede cambiar en cada ficha.</p>
        {ESPECIALIDADES.filter(e => e.id !== 'otra').map(e => (
          <Campo key={e.id} etiqueta={e.nombre}>
            <select className="input" value={m[e.id] || ''} onChange={ev => setM(x => ({ ...x, [e.id]: ev.target.value }))}>
              <option value="">Sin responsable</option>
              {members.map(x => <option key={x.id} value={x.id}>{x.name || x.email}</option>)}
            </select>
          </Campo>
        ))}
      </div>
      <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-border">
        <button onClick={cerrar} className="px-3.5 py-2 rounded-btn border border-border text-[13px] font-semibold">Cancelar</button>
        <button onClick={async () => { await guardar(m); toast.success('Responsables guardados'); cerrar() }} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold">Guardar</button>
      </div>
    </Modal>
  )
}

/* ── Importar ──────────────────────────────────────────────────────────── */

function Importar({ orgId, uid, members, responsables, cerrar }) {
  const [filas, setFilas] = useState(null)
  const [avance, setAvance] = useState(null)

  const plantilla = () => descargarTexto('prospectos-plantilla.csv', armarCSV(COLUMNAS_PROSPECTOS.map(c => c[0]), [[
    'Dra. Ana López Ruiz', 'Oftalmología', 'Nuevo León', 'Monterrey', '12345678', 'sí', 'Hospital Ejemplo',
    '', '81 0000 0000', '', '81 1111 1111', 'https://ejemplo.com', '', '', '', 'https://www.doctoralia.com.mx/…',
    '3500000', '4 médicos × 18 consultas × $1,500 × 22 días', 'https://…', 'aceptado', '', '',
  ]]))

  const leer = async (archivo) => {
    const texto = await archivo.text()
    const [enc, ...resto] = partirCSV(texto)
    const claves = (enc || []).map(h => {
      const n = normalizar(h).replace(/\s+/g, '_')
      return COLUMNAS_PROSPECTOS.find(([k, t]) => k === n || normalizar(t).replace(/\s+/g, '_') === n)?.[0] || n
    })
    const leidas = resto.filter(f => f.some(c => String(c).trim())).map(f => {
      const fila = Object.fromEntries(claves.map((k, i) => [k, f[i]]))
      const r = filaAProspecto(fila, members)
      if (!r.p.responsable) r.p.responsable = responsables[r.p.especialidad] || ''
      return r
    })
    setFilas(leidas)
  }

  const importar = async () => {
    const res = { creados: 0, repetidos: [], errores: [] }
    setAvance({ hechos: 0, ...res })
    for (const [i, { p, problemas }] of filas.entries()) {
      if (problemas.length) res.errores.push(`Fila ${i + 2}: ${problemas.join(', ')}`)
      else {
        try { await crearProspecto(orgId, p, uid); res.creados++ }
        catch (e) { if (e instanceof Repetido) res.repetidos.push(`Fila ${i + 2}: ${e.message}`); else res.errores.push(`Fila ${i + 2}: ${e.message}`) }
      }
      setAvance({ hechos: i + 1, ...res })
    }
  }

  const listo = avance && avance.hechos === filas?.length

  return (
    <Modal titulo="Importar médicos" cerrar={cerrar} ancho="max-w-2xl">
      <div className="p-5 space-y-4 text-[13px]">
        <p className="text-secondary">Un archivo CSV con una fila por médico. Los que ya existen (misma cédula) no se vuelven a crear: salen en la lista de repetidos.</p>
        <button onClick={plantilla} className="inline-flex items-center gap-1.5 text-accent-blue font-semibold"><Download size={14} /> Descargar la plantilla</button>
        {!filas && (
          <label className="block border-2 border-dashed border-border rounded-card p-8 text-center cursor-pointer hover:bg-surface-2">
            <Upload size={22} className="mx-auto text-tertiary mb-2" />
            <span className="font-semibold text-primary">Elige el archivo CSV</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={e => e.target.files[0] && leer(e.target.files[0])} />
          </label>
        )}
        {filas && !avance && (
          <div className="rounded-card border border-border p-3">
            <p><b>{filas.length}</b> filas leídas · <b>{filas.filter(f => !f.problemas.length).length}</b> listas para entrar · <b>{filas.filter(f => f.problemas.length).length}</b> con problemas</p>
            {filas.some(f => f.problemas.length) && (
              <ul className="mt-2 max-h-40 overflow-y-auto text-[12px] text-red-700 list-disc pl-5">
                {filas.map((f, i) => f.problemas.length ? <li key={i}>Fila {i + 2} ({f.p.nombre || 'sin nombre'}): {f.problemas.join(', ')}</li> : null)}
              </ul>
            )}
          </div>
        )}
        {avance && (
          <div className="rounded-card border border-border p-3 space-y-1">
            <p>{listo ? 'Terminado.' : `Importando ${avance.hechos} de ${filas.length}…`}</p>
            <p><b className="text-green-700">{avance.creados}</b> registrados · <b className="text-amber-700">{avance.repetidos.length}</b> repetidos · <b className="text-red-700">{avance.errores.length}</b> con error</p>
            {listo && [...avance.repetidos, ...avance.errores].length > 0 && (
              <ul className="mt-2 max-h-48 overflow-y-auto text-[12px] text-secondary list-disc pl-5">
                {[...avance.repetidos, ...avance.errores].map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-border">
        <button onClick={cerrar} className="px-3.5 py-2 rounded-btn border border-border text-[13px] font-semibold">{listo ? 'Cerrar' : 'Cancelar'}</button>
        {filas && !avance && (
          <button onClick={importar} disabled={!filas.some(f => !f.problemas.length)} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold disabled:opacity-40">
            Importar {filas.filter(f => !f.problemas.length).length}
          </button>
        )}
      </div>
    </Modal>
  )
}
