/* Prospección · Área médica.
 *
 * La base de médicos que el equipo investiga: cada especialidad con su
 * responsable, la cédula como llave para que nadie repita a nadie, y los tres
 * resultados del diagrama del equipo (Aceptado, Pendiente, Descartado) siempre
 * con su motivo. Nada de aquí toca un embudo hasta que alguien aprieta «Pasar a
 * embudo». Ver src/lib/prospeccion.js.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { Plus, Upload, Search, Users, CheckCircle2, Clock, XCircle, ArrowRightCircle, X, Download, ExternalLink, AlertTriangle, Mail, Eye, Pencil, Copy, Calculator, Trash2 } from 'lucide-react'
import EditorInvitacion from '@/features/prospeccion/EditorInvitacion'
import EstadoInvitacion from '@/features/prospeccion/EstadoInvitacion'
import Interes from '@/features/prospeccion/Interes'
import { interesDe } from '@/lib/interes'
import { alTocarFondo } from '@/lib/alTocarFondo'
import { useAuthStore } from '@/store/authStore'
import { useTeam } from '@/hooks/useTeam'
import { partirCSV, armarCSV, descargarTexto, normalizar } from '@/lib/csv'
import {
  REVISION, ESTADOS_MX, PROSPECTO_VACIO, UMBRAL_INGRESO, COLUMNAS_PROSPECTOS, CALCULO_VACIO,
  nombreRevision, pideMotivo, faltantes, cedulaValida, filaAProspecto, prospectoAFila,
  todasLasEspecialidades, slugEspecialidad, etapaPara, calcularIngreso, GUIA_OCUPACION, DONDE_BUSCAR,
} from '@/lib/prospeccion'
import {
  useProspectos, useAjustesProspeccion, useEmbudos, useInvitaciones, buscarRepetidos, crearProspecto,
  actualizarProspecto, asignarProspectos, pasarAEmbudo, Repetido,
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

// Filtros de responsable que no son una persona.
const SIN_RESP = '__sin'
const YA_NO_ESTA = '__ya_no'

export default function Prospeccion() {
  const { org, user } = useAuthStore()
  const orgId = org?.id
  const { members } = useTeam()
  const { lista, error } = useProspectos(orgId)
  const ajustes = useAjustesProspeccion(orgId)
  const responsables = ajustes.responsables
  // El mínimo de ingreso se configura en «Ajustes»; sin configurar, el del
  // objetivo del equipo.
  const umbral = ajustes.umbralIngreso || UMBRAL_INGRESO
  const especialidades = todasLasEspecialidades(ajustes.especialidades)
  const nombreEsp = (id) => especialidades.find(e => e.id === id)?.nombre || '—'
  /* Las ciudades que el equipo ya escribió, por estado: aparecen como
   * sugerencia para que «Monterrey» no se vuelva también «Mty». */
  const ciudades = useMemo(() => {
    const por = {}
    for (const x of lista || []) if (x.ciudad) (por[x.estado || ''] ||= new Set()).add(x.ciudad.trim())
    return Object.fromEntries(Object.entries(por).map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b, 'es'))]))
  }, [lista])
  const embudos = useEmbudos(orgId)
  const invitaciones = useInvitaciones(orgId)

  const [buscar, setBuscar] = useState('')
  const [fEsp, setFEsp] = useState('')
  const [fRev, setFRev] = useState('')
  const [fResp, setFResp] = useState('')
  const [fEstado, setFEstado] = useState('')
  const [orden, setOrden] = useState('recientes')
  const [abierto, setAbierto] = useState(null) // prospecto | 'nuevo'
  const [importando, setImportando] = useState(false)
  const [configurando, setConfigurando] = useState(false)
  const [invitar, setInvitar] = useState(null)
  const [marcados, setMarcados] = useState(() => new Set())
  const [asignarA, setAsignarA] = useState('')
  const [asignando, setAsignando] = useState(false)
  const [embudoA, setEmbudoA] = useState('')
  const [pasando, setPasando] = useState(false)
  const embudoDestino = embudoA || ajustes.embudo?.id || ''

  const nombreDe = (uid) => members.find(m => m.id === uid)?.name || (uid ? 'Alguien que ya no está' : 'Sin responsable')

  const activos = useMemo(() => members.filter(m => m.active !== false), [members])

  const visibles = useMemo(() => {
    const q = normalizar(buscar)
    const filtrados = (lista || []).filter(p =>
      (!fEsp || p.especialidad === fEsp) &&
      (!fRev || p.revision === fRev) &&
      (!fResp || (fResp === SIN_RESP ? !p.responsable : fResp === YA_NO_ESTA ? p.responsable && !activos.some(m => m.id === p.responsable) : p.responsable === fResp)) &&
      (!fEstado || p.estado === fEstado) &&
      (!q || normalizar([p.nombre, p.cedula, p.ciudad, p.atiende].join(' ')).includes(q)))
    if (orden !== 'interes') return filtrados
    const puntos = (p) => interesDe(invitaciones[p.id])?.puntos ?? -1
    return filtrados.sort((a, b) => puntos(b) - puntos(a))
  }, [lista, buscar, fEsp, fRev, fResp, fEstado, orden, invitaciones, activos])

  /* Solo cuentan los que se ven: cambiar un filtro no deja médicos marcados a
   * escondidas que después se reasignen sin querer. */
  const elegidos = visibles.filter(p => marcados.has(p.id))
  const todos = visibles.length > 0 && elegidos.length === visibles.length
  const marcar = (id) => setMarcados(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })

  const asignar = async () => {
    setAsignando(true)
    try {
      const a = asignarA === SIN_RESP ? '' : asignarA
      await asignarProspectos(orgId, elegidos.map(p => p.id), a, user?.uid)
      toast.success(`${elegidos.length} ${elegidos.length === 1 ? 'médico' : 'médicos'} → ${nombreDe(a)}`)
      setMarcados(new Set())
      setAsignarA('')
    } catch (e) { toast.error(`No se pudo asignar: ${e.message}`) }
    setAsignando(false)
  }

  const pasar = async () => {
    const nuevos = elegidos.filter(p => !p.leadId)
    if (!nuevos.length) return toast.error('Los seleccionados ya están en un embudo')
    const sinAceptar = nuevos.filter(p => p.revision !== 'aceptado').length
    if (sinAceptar && !window.confirm(`${sinAceptar} de ${nuevos.length} no ${sinAceptar === 1 ? 'está Aceptado' : 'están Aceptados'}. ¿Pasarlos al embudo de todos modos?`)) return
    setPasando(true)
    const fallaron = []
    for (const p of nuevos) {
      try { await pasarAEmbudo(orgId, { ...p, especialidadNombre: nombreEsp(p.especialidad) }, embudoDestino, user?.uid) }
      catch (e) { console.error('[embudo]', e); fallaron.push(p) }
    }
    const bien = nuevos.length - fallaron.length
    if (bien) toast.success(`${bien} ${bien === 1 ? 'médico ya es lead' : 'médicos ya son leads'} en ${embudos.find(e => e.id === embudoDestino)?.name}`)
    if (fallaron.length) toast.error(`No se pudo pasar a ${fallaron.map(p => p.nombre).join(', ')}`)
    // Los que fallaron se quedan marcados, para reintentar.
    setMarcados(new Set(fallaron.map(p => p.id)))
    setPasando(false)
  }

  const exportar = () => {
    const filas = elegidos.length ? elegidos : visibles
    descargarTexto(`medicos-${new Date().toLocaleDateString('sv-SE')}.csv`, armarCSV(
      [...COLUMNAS_PROSPECTOS.map(c => c[1]), 'Nombre del responsable', 'Interés (0 a 100)'],
      filas.map(p => [...prospectoAFila(p, { miembros: members, especialidades }), p.responsable ? nombreDe(p.responsable) : '', interesDe(invitaciones[p.id])?.puntos ?? '']),
    ))
  }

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
    <div className="p-4 md:p-6 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display text-[24px] font-extrabold text-primary">Prospección · Área médica</h1>
          <p className="text-[13px] text-secondary">Médicos investigados y validados. {ajustes.embudo ? `Entran a ${embudos.find(e => e.id === ajustes.embudo.id)?.name || 'su embudo'} cuando se les manda su invitación.` : 'Nadie entra a un embudo hasta que alguien lo pasa a propósito.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setConfigurando(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold hover:bg-surface-2">
            <Users size={15} /> Ajustes
          </button>
          <button onClick={() => setImportando(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold hover:bg-surface-2">
            <Upload size={15} /> Importar
          </button>
          <button onClick={exportar} disabled={!visibles.length} title="Los seleccionados; si no hay, todos los que se ven en la lista"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn border border-border text-[13px] font-semibold hover:bg-surface-2 disabled:opacity-40">
            <Download size={15} /> Exportar{elegidos.length > 0 && ` (${elegidos.length})`}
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
            <button key={x.quien} onClick={() => setFResp(fResp === (x.quien || SIN_RESP) ? '' : x.quien || SIN_RESP)}
              className={clsx('shrink-0 text-left bg-surface border rounded-card px-3.5 py-2.5', fResp === (x.quien || SIN_RESP) ? 'border-primary' : 'border-border')}>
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
          {especialidades.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
        </select>
        <select value={fEstado} onChange={e => setFEstado(e.target.value)} className="input !w-auto text-[13px]" aria-label="Estado">
          <option value="">Todo México</option>
          {ESTADOS_MX.map(e => <option key={e} value={e}>{e}</option>)}
        </select>
        <select value={fResp} onChange={e => setFResp(e.target.value)} className="input !w-auto text-[13px]" aria-label="Responsable">
          <option value="">Todo el equipo</option>
          <option value={SIN_RESP}>Sin responsable</option>
          <option value={YA_NO_ESTA}>De quien ya no está</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
        </select>
        <select value={orden} onChange={e => setOrden(e.target.value)} className="input !w-auto text-[13px]" aria-label="Orden">
          <option value="recientes">Recientes primero</option>
          <option value="interes">Más interesados primero</option>
        </select>
      </div>

      {error && <p className="mb-3 rounded-card bg-red-50 text-red-700 text-[13px] px-3 py-2">No se pudo leer la base: {error}</p>}

      {/* Asignar a varios */}
      <div className={clsx('mb-3 flex flex-wrap items-center gap-2 rounded-card border px-3 py-2 text-[13px]', elegidos.length ? 'border-primary bg-surface' : 'border-border bg-surface-2')}>
        <span className="text-secondary">
          {elegidos.length ? <><b className="text-primary">{elegidos.length.toLocaleString('es-MX')}</b> {elegidos.length === 1 ? 'seleccionado' : 'seleccionados'}</> : 'Selecciona médicos en la lista para reasignarlos o pasarlos a un embudo'}
        </span>
        {elegidos.length > 0 && <>
        <span className="flex-1" />
        <label className="flex items-center gap-2 font-semibold text-primary">
          Asignar a
          <select value={asignarA} onChange={e => setAsignarA(e.target.value)} className="input !w-auto text-[13px]">
            <option value="">Elige a alguien</option>
            {activos.map(m => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            <option value={SIN_RESP}>Sin responsable</option>
          </select>
        </label>
        <button onClick={asignar} disabled={!asignarA || asignando} className="px-3.5 py-2 rounded-btn bg-primary text-white text-[13px] font-bold disabled:opacity-40">
          {asignando ? 'Asignando…' : 'Asignar'}
        </button>
        <label className="flex items-center gap-2 font-semibold text-primary sm:ml-4">
          Pasar a embudo
          <select value={embudoDestino} onChange={e => setEmbudoA(e.target.value)} className="input !w-auto text-[13px]">
            <option value="">Elige el embudo</option>
            {embudos.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
        <button onClick={pasar} disabled={!embudoDestino || pasando} className="px-3.5 py-2 rounded-btn bg-accent-blue text-white text-[13px] font-bold disabled:opacity-40">
          {pasando ? 'Pasando…' : 'Pasar'}
        </button>
        </>}
      </div>

      {/* Lista */}
      <div className="bg-surface border border-border rounded-card shadow-card overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11.5px] text-secondary border-b border-border">
              <th className="w-10 pl-4 py-3">
                <input type="checkbox" className="size-4 align-middle" aria-label="Seleccionar todos los de la lista" checked={todos}
                  onChange={() => setMarcados(todos ? new Set() : new Set(visibles.map(p => p.id)))} />
              </th>
              {['Médico', 'Especialidad y ciudad', 'Revisión y cédula', 'Ingreso', 'Responsable', 'Invitación'].map(h => <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {lista === null ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-tertiary">Cargando…</td></tr>
            ) : visibles.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-tertiary">{lista.length ? 'Nadie coincide con los filtros.' : 'La base está vacía. Da de alta al primer médico o importa un archivo.'}</td></tr>
            ) : visibles.map(p => (
              <tr key={p.id} onClick={() => setAbierto(p)} className="border-b border-border last:border-0 hover:bg-surface-2 cursor-pointer">
                {/* Dos renglones por columna: lo principal arriba y su detalle
                    abajo. Así cabe todo sin apretarse. */}
                <td className="w-10 pl-4 py-3.5 cursor-default" onClick={e => e.stopPropagation()}>
                  <input type="checkbox" className="size-4 align-middle" aria-label={`Seleccionar a ${p.nombre}`} checked={marcados.has(p.id)} onChange={() => marcar(p.id)} />
                </td>
                <td className="px-4 py-3.5 min-w-[180px]">
                  <div className="text-[14px] font-semibold text-primary">{p.nombre}</div>
                  {p.atiende && <div className="mt-1 text-[12px] text-tertiary truncate max-w-[240px]" title={p.atiende}>{p.atiende}</div>}
                </td>
                <td className="px-4 py-3.5">
                  <div className="text-primary whitespace-nowrap">{nombreEsp(p.especialidad)}</div>
                  <div className="mt-1 text-[12px] text-tertiary whitespace-nowrap">{[p.ciudad, p.estado].filter(Boolean).join(', ') || 'Sin ciudad'}</div>
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <span className={clsx('inline-block border rounded-full px-2 py-0.5 text-[11.5px] font-semibold', tonoDe(p.revision))}>{nombreRevision(p.revision)}</span>
                  {p.leadId && <span className="ml-1.5 text-[11px] text-accent-blue font-semibold">en embudo</span>}
                  <div className="mt-1 text-[12px] text-tertiary">
                    {p.cedula || 'Sin cédula'}{p.cedula && (p.cedulaValidada ? <CheckCircle2 size={13} className="inline ml-1 text-green-600" aria-label="Validada en la SEP" /> : <Clock size={13} className="inline ml-1 text-amber-600" aria-label="Sin validar" />)}
                  </div>
                </td>
                <td className={clsx('px-4 py-3.5 whitespace-nowrap', Number(p.ingresoMensual) >= umbral ? 'text-green-700 font-semibold' : 'text-secondary')}>{pesos(p.ingresoMensual)}</td>
                <td className="px-4 py-3.5 text-secondary"><div className="truncate max-w-[130px]" title={nombreDe(p.responsable)}>{nombreDe(p.responsable)}</div></td>
                <td className="px-4 py-3.5 cursor-default" onClick={e => e.stopPropagation()}>
                  {/* La invitación no depende de la revisión ni del mínimo de
                      ingreso: hay excepciones, y la decisión es de quien vende. */}
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setInvitar(p)} className="inline-flex items-center gap-1 rounded-btn border border-border px-2.5 py-1 text-[12px] font-semibold text-secondary hover:text-primary hover:bg-surface-2">
                      {invitaciones[p.id] ? <><Pencil size={13} /> Editar</> : <><Mail size={13} /> Armar</>}
                    </button>
                    {invitaciones[p.id] && (
                      <a href={`/invitacion/${orgId}/${invitaciones[p.id].id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-btn border border-border px-2.5 py-1 text-[12px] font-semibold text-secondary hover:text-primary hover:bg-surface-2">
                        <Eye size={13} /> Ver
                      </a>
                    )}
                  </div>
                  {invitaciones[p.id] && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <EstadoInvitacion orgId={orgId} uid={user?.uid} inv={invitaciones[p.id]} prospecto={{ ...p, especialidadNombre: nombreEsp(p.especialidad) }} />
                      <Interes inv={invitaciones[p.id]} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lista && <p className="mt-2 text-[11.5px] text-tertiary">{visibles.length.toLocaleString('es-MX')} de {lista.length.toLocaleString('es-MX')}</p>}

      {abierto && (
        <Ficha
          key={abierto === 'nuevo' ? 'nuevo' : abierto.id}
          orgId={orgId} uid={user?.uid} members={members} ajustes={ajustes} especialidades={especialidades} ciudades={ciudades} embudos={embudos}
          umbral={umbral}
          prospecto={abierto === 'nuevo' ? null : abierto}
          reabrir={setAbierto}
          cerrar={() => setAbierto(null)}
        />
      )}
      {importando && <Importar orgId={orgId} uid={user?.uid} members={members} especialidades={especialidades} responsables={responsables} cerrar={() => setImportando(false)} />}
      {configurando && <Ajustes embudos={embudos} embudo={ajustes.embudo} members={members} especialidades={especialidades} mapa={responsables} umbral={umbral} guardar={ajustes.guardar} cerrar={() => setConfigurando(false)} />}
      {invitar && <EditorInvitacion orgId={orgId} uid={user?.uid} prospecto={{ ...invitar, especialidadNombre: nombreEsp(invitar.especialidad) }} cerrar={() => setInvitar(null)} />}
    </div>
  )
}

/* ── Ficha ─────────────────────────────────────────────────────────────── */

function Modal({ titulo, cerrar, children, ancho = 'max-w-3xl' }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-4 pt-[5vh]" {...alTocarFondo(cerrar)}>
      <div className={clsx('w-full bg-surface rounded-card shadow-card-md', ancho)}>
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

function Ficha({ orgId, uid, members, ajustes, especialidades, ciudades, embudos, umbral, prospecto, reabrir, cerrar }) {
  const responsables = ajustes.responsables
  const nuevo = !prospecto
  const [p, setP] = useState(() => prospecto
    ? {
        ...PROSPECTO_VACIO, ...prospecto, ingresoMensual: prospecto.ingresoMensual ?? '',
        // Las fichas de antes tenían todas las fuentes en un solo cuadro.
        fuentesOtras: prospecto.fuentesOtras?.length ? prospecto.fuentesOtras
          : String(prospecto.fuentes || '').split(/\s+/).filter(u => /^https?:\/\//i.test(u)).map(url => ({ etiqueta: '', url })),
      }
    : { ...PROSPECTO_VACIO, responsable: responsables[PROSPECTO_VACIO.especialidad] || uid || '' })
  const [calculando, setCalculando] = useState(false)
  // El catálogo de municipios pesa 45 KB: se carga al abrir la ficha.
  const [municipios, setMunicipios] = useState({})
  useEffect(() => { import('@/lib/municipiosMX').then(m => setMunicipios(m.default)).catch(() => {}) }, [])
  const sugerenciasCiudad = [...new Set([...(ciudades[p.estado] || []), ...(municipios[p.estado] || [])])]
  const nombreEsp = (id) => especialidades.find(e => e.id === id)?.nombre || '—'

  /* El «+» de la lista: agrega una especialidad para todo el equipo y la deja
   * elegida. Regla de la casa: toda lista trae su «crear» adentro. */
  const nuevaEspecialidad = async () => {
    const nombre = window.prompt('Nombre de la especialidad')?.trim()
    if (!nombre) return
    const ya = especialidades.find(e => e.nombre.toLowerCase() === nombre.toLowerCase())
    if (ya) return set('especialidad')(ya.id)
    const nueva = { id: slugEspecialidad(nombre), nombre }
    await ajustes.guardar({ especialidades: [...(ajustes.especialidades || []), nueva] })
    set('especialidad')(nueva.id)
    toast.success(`«${nombre}» agregada para todo el equipo`)
  }
  const [repetidos, setRepetidos] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [embudo, setEmbudo] = useState(ajustes.embudo?.id || '')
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
      if (nuevo) {
        const nuevoId = await crearProspecto(orgId, datos, uid)
        toast.success('Médico registrado. Ya puedes armar su invitación.')
        // Se queda abierta, ya como ficha guardada, con la invitación a la mano.
        reabrir({ ...datos, id: nuevoId })
        return
      }
      await actualizarProspecto(orgId, prospecto.id, datos)
      toast.success('Ficha guardada')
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
      const r = await pasarAEmbudo(orgId, { ...p, id: prospecto.id, especialidadNombre: especialidades.find(e => e.id === p.especialidad)?.nombre }, embudo, uid)
      toast.success(`${p.nombre} → ${r.embudo} · ${r.etapa}`)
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
              <div key={r.id}>{r.nombre} · {nombreEsp(r.especialidad)} · {[r.ciudad, r.estado].filter(Boolean).join(', ') || 'sin ciudad'} · {nombreRevision(r.revision)}</div>
            ))}
          </div>
        )}

        <section className="grid gap-3 md:grid-cols-2">
          <Campo etiqueta="Nombre completo">
            <div className="flex gap-1.5">
              <select className="input !w-[84px] shrink-0" value={p.tratamiento} onChange={set('tratamiento')} aria-label="Tratamiento">
                <option value="">—</option><option>Dr.</option><option>Dra.</option>
              </select>
              <div className="flex-1"><Entrada valor={p.nombre} cambiar={set('nombre')} placeholder="Como aparece en la SEP" /></div>
            </div>
          </Campo>
          <Campo etiqueta="Especialidad">
            <div className="flex gap-1.5">
              <select className="input flex-1" value={p.especialidad} onChange={set('especialidad')}>
                {especialidades.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
              <button type="button" onClick={nuevaEspecialidad} title="Agregar especialidad" aria-label="Agregar especialidad"
                className="shrink-0 grid place-items-center w-[38px] rounded-btn border border-border text-secondary hover:text-primary hover:bg-surface-2"><Plus size={16} /></button>
            </div>
          </Campo>
          <Campo etiqueta="Estado">
            <select className="input" value={p.estado} onChange={set('estado')}>
              <option value="">Elige el estado</option>
              {ESTADOS_MX.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Ciudad o municipio" ayuda={p.estado ? `Escribe y elige de los ${(municipios[p.estado] || []).length || ''} municipios de ${p.estado}, o escribe la ciudad si no es cabecera.` : 'Elige primero el estado.'}>
            <Entrada valor={p.ciudad} cambiar={set('ciudad')} lista="ciudades-del-estado" placeholder={p.estado ? 'Empieza a escribir…' : ''} />
            <datalist id="ciudades-del-estado">{sugerenciasCiudad.map(c => <option key={c} value={c} />)}</datalist>
          </Campo>
          <Campo etiqueta="Cédula profesional" ayuda="La llave de la base: no se puede registrar dos veces la misma.">
            <Entrada valor={p.cedula} cambiar={set('cedula')} placeholder="7 u 8 dígitos" numerico />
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
          <Campo etiqueta="Dónde atiende" ayuda="Clínica, hospital o consultorio." ancho="md:col-span-2"><Entrada valor={p.atiende} cambiar={set('atiende')} /></Campo>
          <Campo etiqueta="Teléfono directo"><Entrada valor={p.telefono} cambiar={set('telefono')} /></Campo>
          <Campo etiqueta="WhatsApp"><Entrada valor={p.whatsapp} cambiar={set('whatsapp')} /></Campo>
          <Campo etiqueta="Correo"><Entrada valor={p.email} cambiar={set('email')} tipo="email" /></Campo>
          <Campo etiqueta="Teléfono de la clínica" ayuda="Cuando no hay contacto directo."><Entrada valor={p.telefonoClinica} cambiar={set('telefonoClinica')} /></Campo>
          <Campo etiqueta="Sitio web"><Entrada valor={p.sitio} cambiar={set('sitio')} placeholder="https://" /></Campo>
          <Campo etiqueta="Doctoralia"><Entrada valor={p.doctoralia} cambiar={set('doctoralia')} placeholder="https://www.doctoralia.com.mx/…" /></Campo>
          <Campo etiqueta="Instagram"><Entrada valor={p.instagram} cambiar={set('instagram')} /></Campo>
          <Campo etiqueta="Facebook"><Entrada valor={p.facebook} cambiar={set('facebook')} /></Campo>
          <Campo etiqueta="LinkedIn" ancho="md:col-span-2"><Entrada valor={p.linkedin} cambiar={set('linkedin')} /></Campo>
        </section>

        <section className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <Campo etiqueta="Ingreso mensual estimado (MXN)" ayuda={`El mínimo del equipo: ${pesos(umbral)} al mes. No bloquea nada: es una referencia.`}>
              <div className="flex gap-1.5">
                <div className="flex-1"><Entrada valor={p.ingresoMensual} cambiar={v => set('ingresoMensual')(String(v?.target ? v.target.value : v).replace(/[^\d]/g, ''))} numerico /></div>
                <button type="button" onClick={() => setCalculando(c => !c)}
                  className={clsx('shrink-0 inline-flex items-center gap-1.5 px-3 rounded-btn border text-[12.5px] font-semibold', calculando ? 'border-primary bg-primary text-white' : 'border-border text-secondary hover:text-primary')}>
                  <Calculator size={14} /> Calcular
                </button>
              </div>
            </Campo>
            <Campo etiqueta="Cómo se estimó" ayuda="Lo escribe la calculadora; se puede ajustar."><Entrada valor={p.ingresoComo} cambiar={set('ingresoComo')} /></Campo>
          </div>
          {calculando && (
            <Calculadora
              inicial={p.calculo} especialidad={p.especialidad} nombreEsp={nombreEsp} umbral={umbral}
              referencia={ajustes.referencias?.[p.especialidad]}
              guardarReferencia={(r) => ajustes.guardar({ referencias: { ...(ajustes.referencias || {}), [p.especialidad]: r } }).then(() => toast.success(`Referencias de ${nombreEsp(p.especialidad)} guardadas para el equipo`))}
              usar={(calculo, r) => { setP(x => ({ ...x, calculo, ingresoMensual: String(r.total), ingresoComo: r.texto })); setCalculando(false) }}
            />
          )}
        </section>

        <Fuentes p={p} setP={setP} />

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

        {nuevo && (
          <p className="rounded-card border border-dashed border-border px-4 py-3 text-[12.5px] text-tertiary">
            Al registrarlo se queda abierto y aparece aquí el botón para armar su invitación.
          </p>
        )}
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
      {invitando && <EditorInvitacion orgId={orgId} uid={uid} prospecto={{ ...prospecto, ...p, id: prospecto.id, especialidadNombre: nombreEsp(p.especialidad) }} cerrar={() => setInvitando(false)} />}
    </Modal>
  )
}

/* ── Piezas de la ficha ────────────────────────────────────────────────── */

/** Un campo con su botón de copiar: los datos de una ficha se llevan a
 *  otros lados (WhatsApp, la SEP, el buscador) y copiarlos a mano los corta. */
function Entrada({ valor, cambiar, placeholder, tipo = 'text', numerico = false, lista }) {
  const v = valor ?? ''
  const copiar = () => navigator.clipboard.writeText(String(v)).then(() => toast.success('Copiado'))
  return (
    <div className="relative">
      <input className="input pr-9" type={tipo} value={v} onChange={cambiar} placeholder={placeholder}
        inputMode={numerico ? 'numeric' : undefined} list={lista} />
      {String(v).trim() && (
        <button type="button" onClick={copiar} title="Copiar" aria-label="Copiar"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 grid size-7 place-items-center rounded-md text-tertiary hover:bg-surface-2 hover:text-primary">
          <Copy size={14} />
        </button>
      )}
    </div>
  )
}

const pista = (k) => <span className="block text-[11px] text-tertiary mt-1">{DONDE_BUSCAR[k]}</span>

function Filas({ titulo, ayuda, filas, cambiar, conDonde }) {
  const set = (i, k, v) => cambiar(filas.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  return (
    <div>
      <p className="text-[12px] font-semibold text-secondary">{titulo}</p>
      {pista(ayuda)}
      <div className="mt-2 space-y-1.5">
        {filas.map((x, i) => (
          <div key={i} className="grid gap-1.5 grid-cols-[minmax(0,1fr)_110px_80px_auto] items-center">
            <input className="input" placeholder={conDonde ? 'Cirugía o procedimiento' : 'Concepto'} value={x.nombre || ''} onChange={e => set(i, 'nombre', e.target.value)} />
            <input className="input" inputMode="numeric" placeholder="Precio" value={x.precio || ''} onChange={e => set(i, 'precio', e.target.value.replace(/[^\d]/g, ''))} />
            <input className="input" inputMode="numeric" placeholder="Al mes" value={x.alMes || ''} onChange={e => set(i, 'alMes', e.target.value.replace(/[^\d.]/g, ''))} />
            <button type="button" onClick={() => cambiar(filas.filter((_, j) => j !== i))} aria-label="Quitar" className="p-1.5 text-tertiary hover:text-red-600"><Trash2 size={14} /></button>
            {conDonde && <input className="input col-span-3" placeholder="Dónde lo hace (clínica, hospital…)" value={x.donde || ''} onChange={e => set(i, 'donde', e.target.value)} />}
          </div>
        ))}
        <button type="button" onClick={() => cambiar([...filas, { nombre: '', precio: '', alMes: '', donde: '' }])} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-blue">
          <Plus size={13} /> Agregar
        </button>
      </div>
    </div>
  )
}

/* La calculadora del ingreso del médico. Cada dato dice dónde buscarlo: la
 * idea es que el equipo aprenda a estimar con precisión, no que adivine. Las
 * referencias por especialidad se cargan con un botón y se guardan con otro:
 * así la base de la industria se arma sola, ficha por ficha. */
function Calculadora({ inicial, especialidad, nombreEsp, umbral, referencia, guardarReferencia, usar }) {
  const [c, setC] = useState(() => ({ ...CALCULO_VACIO, ...(inicial || {}) }))
  const r = calcularIngreso(c)
  const set = (k) => (e) => setC(x => ({ ...x, [k]: e.target.value.replace(/[^\d.]/g, '') }))
  const pesos = (n) => '$' + Math.round(n || 0).toLocaleString('es-MX')
  return (
    <div className="rounded-card border border-border bg-surface-2 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[14px] font-extrabold text-primary">El ingreso del médico, paso a paso</p>
        <div className="flex gap-3 text-[12px] font-semibold">
          {referencia && <button type="button" onClick={() => setC(x => ({ ...x, ...referencia }))} className="text-accent-blue">Usar referencias de {nombreEsp(especialidad)}</button>}
          <button type="button" onClick={() => guardarReferencia({ precioConsulta: c.precioConsulta, minutos: c.minutos, procedimientos: c.procedimientos.map(({ nombre, precio }) => ({ nombre, precio, alMes: '', donde: '' })) })} className="text-secondary hover:text-primary">
            Guardar como referencia
          </button>
        </div>
      </div>

      <div>
        <p className="text-[12px] font-semibold text-secondary mb-2">1. Sus consultas</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Precio de consulta">
            <input className="input" inputMode="numeric" value={c.precioConsulta} onChange={set('precioConsulta')} />{pista('precioConsulta')}
          </Campo>
          <Campo etiqueta="Horas de consulta a la semana">
            <input className="input" inputMode="numeric" value={c.horasSemana} onChange={set('horasSemana')} />{pista('horasSemana')}
          </Campo>
          <Campo etiqueta="Minutos por consulta">
            <input className="input" inputMode="numeric" value={c.minutos} onChange={set('minutos')} />{pista('minutos')}
          </Campo>
          <Campo etiqueta="Ocupación de su agenda (%)">
            <input className="input" inputMode="numeric" value={c.ocupacion} onChange={set('ocupacion')} />{pista('ocupacion')}
            <span className="mt-1.5 flex flex-wrap gap-1">
              {GUIA_OCUPACION.map(g => (
                <button key={g.cuando} type="button" onClick={() => setC(x => ({ ...x, ocupacion: g.ocupacion }))}
                  className={clsx('rounded-full border px-2 py-0.5 text-[11px]', Number(c.ocupacion) === g.ocupacion ? 'border-primary bg-primary text-white' : 'border-border text-secondary')}>
                  Próxima cita: {g.cuando.toLowerCase()} → {g.ocupacion}%
                </button>
              ))}
            </span>
          </Campo>
        </div>
        {r.consultasMes > 0 && <p className="mt-2 text-[12px] text-secondary">≈ {r.consultasMes.toLocaleString('es-MX')} consultas al mes · {pesos(r.deConsultas)}</p>}
      </div>

      <Filas titulo="2. Sus cirugías y procedimientos, también los que opera fuera" ayuda="procedimientos" filas={c.procedimientos} cambiar={v => setC(x => ({ ...x, procedimientos: v }))} conDonde />
      <Filas titulo="3. Otros ingresos" ayuda="otros" filas={c.otros} cambiar={v => setC(x => ({ ...x, otros: v }))} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <div>
          <p className="text-[11.5px] text-secondary">Ingreso mensual estimado</p>
          <p className={clsx('font-display text-[24px] font-extrabold leading-tight', r.total >= umbral ? 'text-green-700' : 'text-primary')}>{pesos(r.total)}</p>
          <p className="text-[11px] text-tertiary">{r.total >= umbral ? 'Pasa el mínimo del equipo.' : `Debajo del mínimo de ${pesos(umbral)}. Se puede trabajar igual si hay razón.`}</p>
        </div>
        <button type="button" disabled={!r.total} onClick={() => usar(c, r)} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold disabled:opacity-40">
          Usar este cálculo
        </button>
      </div>
    </div>
  )
}

/** Las fuentes, cada una en su lugar, para saber qué respalda qué. */
function Fuentes({ p, setP }) {
  const set = (k) => (e) => setP(x => ({ ...x, [k]: e?.target ? e.target.value : e }))
  const otras = p.fuentesOtras || []
  const setOtras = (v) => setP(x => ({ ...x, fuentesOtras: v }))
  return (
    <section className="space-y-3">
      <p className="text-[12px] font-semibold text-secondary">Fuentes y evidencia <span className="font-normal text-tertiary">· entre más, mejor</span></p>
      <div className="grid gap-3 md:grid-cols-2">
        <Campo etiqueta="Consulta de su cédula en la SEP" ayuda="El enlace o la captura del resultado."><Entrada valor={p.fuenteSep} cambiar={set('fuenteSep')} placeholder="https://" /></Campo>
        <Campo etiqueta="Su consultorio en Google Maps" ayuda="Ahí están las fotos, las reseñas y los horarios."><Entrada valor={p.fuenteMaps} cambiar={set('fuenteMaps')} placeholder="https://maps.google.com/…" /></Campo>
      </div>
      <div className="space-y-1.5">
        {otras.map((x, i) => (
          <div key={i} className="grid gap-1.5 grid-cols-[160px_minmax(0,1fr)_auto] items-center">
            <input className="input" placeholder="Qué es" value={x.etiqueta || ''} onChange={e => setOtras(otras.map((y, j) => (j === i ? { ...y, etiqueta: e.target.value } : y)))} />
            <Entrada valor={x.url || ''} cambiar={e => setOtras(otras.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))} placeholder="https://" />
            <button type="button" onClick={() => setOtras(otras.filter((_, j) => j !== i))} aria-label="Quitar fuente" className="p-1.5 text-tertiary hover:text-red-600"><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" onClick={() => setOtras([...otras, { etiqueta: '', url: '' }])} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-blue">
          <Plus size={13} /> Otra fuente (hospital donde opera, nota de prensa, perfil en otro directorio…)
        </button>
      </div>
    </section>
  )
}

/* ── Responsables por especialidad ─────────────────────────────────────── */

function Ajustes({ embudos, embudo, members, especialidades, mapa, umbral, guardar, cerrar }) {
  const [m, setM] = useState({ ...mapa })
  const [minimo, setMinimo] = useState(String(umbral || ''))
  const [emb, setEmb] = useState(embudo)
  const etapas = embudos.find(e => e.id === emb?.id)?.etapas || []
  const elegirEmbudo = (id) => {
    const xs = embudos.find(e => e.id === id)?.etapas || []
    setEmb(id ? { id, enviada: etapaPara(xs, false)?.id || '', respondio: etapaPara(xs, true)?.id || '' } : null)
  }
  return (
    <Modal titulo="Ajustes de la prospección" cerrar={cerrar} ancho="max-w-lg">
      <div className="p-5 space-y-3">
        <Campo etiqueta="Ingreso mensual mínimo para prospectar (MXN)" ayuda="Es la referencia que marca en verde a quien la pasa. No impide aceptar, pasar a embudo ni armar la invitación.">
          <input className="input" inputMode="numeric" value={minimo} onChange={e => setMinimo(e.target.value.replace(/[^\d]/g, ''))} />
        </Campo>
        <Campo etiqueta="Embudo de los médicos" ayuda="Con un embudo elegido, el médico entra solo al marcar su invitación como enviada. Cada uno cuenta como lead.">
          <select className="input" value={emb?.id || ''} onChange={e => elegirEmbudo(e.target.value)}>
            <option value="">Ninguno: los paso a mano</option>
            {embudos.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </Campo>
        {etapas.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {[['enviada', 'Al enviarle su invitación'], ['respondio', 'Cuando responde']].map(([k, t]) => (
              <Campo key={k} etiqueta={t}>
                <select className="input" value={emb[k]} onChange={e => setEmb(x => ({ ...x, [k]: e.target.value }))}>
                  {etapas.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </Campo>
            ))}
          </div>
        )}
        <p className="pt-2 text-[12px] font-semibold text-secondary">Responsables por especialidad</p>
        <p className="text-[12.5px] text-secondary -mt-2">Cada alta nueva se le asigna sola a la persona de su especialidad. Se puede cambiar en cada ficha.</p>
        {especialidades.filter(e => e.id !== 'otra').map(e => (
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
        <button onClick={async () => { await guardar({ responsables: m, embudo: emb, ...(Number(minimo) ? { umbralIngreso: Number(minimo) } : {}) }); toast.success('Ajustes guardados'); cerrar() }} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold">Guardar</button>
      </div>
    </Modal>
  )
}

/* ── Importar ──────────────────────────────────────────────────────────── */

function Importar({ orgId, uid, members, especialidades, responsables, cerrar }) {
  const [filas, setFilas] = useState(null)
  const [avance, setAvance] = useState(null)

  const plantilla = () => descargarTexto('prospectos-plantilla.csv', armarCSV(COLUMNAS_PROSPECTOS.map(c => c[0]), [[
    'Dra. Ana López Ruiz', 'Oftalmología', 'Nuevo León', 'Monterrey', '12345678', 'sí', 'Hospital Ejemplo',
    '', '81 0000 0000', '', '81 1111 1111', 'https://ejemplo.com', '', '', '', 'https://www.doctoralia.com.mx/…',
    '3500000', '4 médicos × 18 consultas × $1,500 × 22 días', 'https://…', '', '', 'aceptado', '', '', 'Dra.', '',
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
      const r = filaAProspecto(fila, members, especialidades)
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
