/* Datos de la base de prospección. Ver src/lib/prospeccion.js para el porqué. */
import { useEffect, useState } from 'react'
import {
  addDoc, collection, deleteField, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { leadDeProspecto, resumenDeProspecto } from '@/lib/leadDeProspecto'
import { cedulaValida, claveNombre, claveTelefono, etapaPara, idPorCedula, limpiarCedula, nombreEspecialidad } from '@/lib/prospeccion'

const col = (orgId) => collection(db, 'organizations', orgId, 'prospectos')

export function useProspectos(orgId) {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!orgId) return
    return onSnapshot(
      query(col(orgId), orderBy('actualizadoEn', 'desc'), limit(5000)),
      snap => setLista(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      e => { console.error('[prospectos]', e); setError(e.message); setLista([]) },
    )
  }, [orgId])
  return { lista, error }
}

/** Los ajustes de la prospección, compartidos por todo el equipo:
 *  - responsables: quién lleva cada especialidad (el alta asigna sola);
 *  - especialidades: las que el equipo agregó con el «+»;
 *  - referencias: los números de partida de la calculadora por especialidad,
 *    que con el tiempo se vuelven la base de datos de la industria;
 *  - embudo: { id, enviada, respondio }, a dónde entra el médico al mandarle su
 *    invitación y a qué etapa pasa cuando responde. Sin esto, nada entra solo. */
export function useAjustesProspeccion(orgId) {
  const [ajustes, setAjustes] = useState({ responsables: {}, especialidades: [], referencias: {}, rateMinimo: null, embudo: null })
  useEffect(() => {
    if (!orgId) return
    return onSnapshot(doc(db, 'organizations', orgId, 'settings', 'prospeccion'), s => {
      const d = s.data() || {}
      setAjustes({ responsables: d.responsables || {}, especialidades: d.especialidades || [], referencias: d.referencias || {}, rateMinimo: Number(d.rateMinimo) || null, embudo: d.embudo?.id ? d.embudo : null, consultasLinea: d.consultasLinea || {} })
    }, () => {})
  }, [orgId])
  const guardar = (cambio) => setDoc(doc(db, 'organizations', orgId, 'settings', 'prospeccion'), cambio, { merge: true })
  return { ...ajustes, guardar }
}

/** La invitación más reciente de cada médico, en vivo: la lista enseña qué tanto
 *  interés ha mostrado sin tener que recargar. */
export function useInvitaciones(orgId) {
  const [porMedico, setPorMedico] = useState({})
  useEffect(() => {
    if (!orgId) return
    return onSnapshot(query(collection(db, 'organizations', orgId, 'invitaciones'), limit(5000)), s => {
      const t = (x) => x.creadaEn?.toMillis?.() || Date.now()
      const m = {}
      s.docs.forEach(d => {
        const x = { id: d.id, ...d.data() }
        if (!m[x.prospectoId] || t(x) > t(m[x.prospectoId])) m[x.prospectoId] = x
      })
      setPorMedico(m)
    }, e => console.error('[invitaciones]', e))
  }, [orgId])
  return porMedico
}

const enOrden = (docs) => docs.map(d => ({ id: d.id, name: d.data().name || 'Etapa', order: d.data().order ?? 0 })).sort((a, b) => a.order - b.order)
const etapasDe = async (orgId, pipelineId) => enOrden((await getDocs(query(collection(db, 'organizations', orgId, 'pipeline_stages'), where('pipelineId', '==', pipelineId)))).docs)

export function useEmbudos(orgId) {
  const [embudos, setEmbudos] = useState([])
  useEffect(() => {
    if (!orgId) return
    Promise.all(['pipelines', 'pipeline_stages'].map(c => getDocs(collection(db, 'organizations', orgId, c))))
      .then(([s, e]) => setEmbudos(s.docs.map(d => ({ id: d.id, name: d.data().name || 'Embudo', etapas: enOrden(e.docs.filter(x => x.data().pipelineId === d.id)) }))))
      .catch(() => {})
  }, [orgId])
  return embudos
}

/** Lo que se guarda: los datos más las claves para buscar repetidos. */
function aDocumento(p) {
  return {
    ...p,
    nombre: String(p.nombre || '').trim(),
    cedula: limpiarCedula(p.cedula),
    claveNombre: claveNombre(p.nombre),
    claveTel: claveTelefono(p.telefono) || claveTelefono(p.whatsapp) || '',
    ingresoMensual: Number(p.ingresoMensual) || null,
    actualizadoEn: serverTimestamp(),
  }
}

/** Los que podrían ser la misma persona. Por cédula es seguro; por nombre,
 *  un aviso. */
export async function buscarRepetidos(orgId, { cedula, nombre, excepto }) {
  const encontrados = new Map()
  const c = limpiarCedula(cedula)
  if (cedulaValida(c)) {
    const s = await getDocs(query(col(orgId), where('cedula', '==', c), limit(3)))
    s.docs.forEach(d => d.id !== excepto && encontrados.set(d.id, { id: d.id, ...d.data(), por: 'cedula' }))
  }
  const k = claveNombre(nombre)
  if (k.split(' ').length >= 2) {
    const s = await getDocs(query(col(orgId), where('claveNombre', '==', k), limit(5)))
    s.docs.forEach(d => d.id !== excepto && !encontrados.has(d.id) && encontrados.set(d.id, { id: d.id, ...d.data(), por: 'nombre' }))
  }
  return [...encontrados.values()]
}

export class Repetido extends Error {
  constructor(existente) {
    super(`Ya está registrado: ${existente.nombre} (${nombreEspecialidad(existente.especialidad)}, ${existente.ciudad || 'sin ciudad'})`)
    this.existente = existente
  }
}

/** Alta. Con cédula, el documento se llama como la cédula y se crea dentro de
 *  una transacción: dos personas no pueden registrar al mismo médico ni al
 *  mismo tiempo. Sin cédula (todavía Pendiente) se busca por cédula y nombre
 *  antes de crear. */
export async function crearProspecto(orgId, p, uid) {
  const datos = { ...aDocumento(p), creadoPor: uid || null, creadoEn: serverTimestamp() }
  if (cedulaValida(datos.cedula)) {
    const ref = doc(col(orgId), idPorCedula(datos.cedula))
    await runTransaction(db, async (t) => {
      const ya = await t.get(ref)
      if (ya.exists()) throw new Repetido({ id: ya.id, ...ya.data() })
      t.set(ref, datos)
    })
    return ref.id
  }
  const repetidos = await buscarRepetidos(orgId, { cedula: '', nombre: datos.nombre })
  const porCedula = repetidos.find(r => r.por === 'cedula')
  if (porCedula) throw new Repetido(porCedula)
  const ref = await addDoc(col(orgId), datos)
  return ref.id
}

export async function actualizarProspecto(orgId, id, p) {
  const datos = aDocumento(p)
  if (cedulaValida(datos.cedula)) {
    const otro = (await buscarRepetidos(orgId, { cedula: datos.cedula, nombre: '', excepto: id })).find(r => r.por === 'cedula')
    if (otro) throw new Repetido(otro)
  }
  delete datos.creadoPor
  delete datos.creadoEn
  await updateDoc(doc(col(orgId), id), datos)
}

/** Guarda un dato suelto en el momento, sin esperar al botón «Guardar». */
export const guardarEnFicha = (orgId, id, cambio) => updateDoc(doc(col(orgId), id), cambio)

/** La foto del médico vive en su ficha y en las invitaciones que ya tenga, para
 *  que un enlace ya creado también la muestre. */
export async function guardarFoto(orgId, id, foto) {
  const invs = await getDocs(query(collection(db, 'organizations', orgId, 'invitaciones'), where('prospectoId', '==', id), limit(20)))
  const lote = writeBatch(db)
  lote.update(doc(col(orgId), id), { foto })
  invs.docs.forEach(d => lote.update(d.ref, { 'medico.foto': foto }))
  await lote.commit()
}

/** Cambia de responsable a muchos a la vez. No toca `actualizadoEn`: reasignar
 *  no es trabajar al médico, y movería toda la lista de orden. */
export async function asignarProspectos(orgId, ids, responsable, uid) {
  // Firestore acepta hasta 500 cambios por lote.
  for (let i = 0; i < ids.length; i += 400) {
    const lote = writeBatch(db)
    ids.slice(i, i + 400).forEach(id => lote.update(doc(col(orgId), id), { responsable, asignadoEn: serverTimestamp(), asignadoPor: uid || null }))
    await lote.commit()
  }
}

/* Pasar a embudo: aquí, y solo aquí, un prospecto se vuelve lead. Entra en la
 * etapa que le toca (si ya respondió su invitación, en «Contactado»), con su
 * responsable y con toda la investigación en una nota, para que quien lo
 * trabaje no tenga que volver a buscar nada. El prospecto se queda en la base,
 * marcado con su lead. Devuelve { leadId, embudo, etapa }. */
export async function pasarAEmbudo(orgId, p, pipelineId, uid) {
  if (p.leadId) throw new Error('Este prospecto ya está en un embudo')
  const [etapas, embudo, ajustes, invs] = await Promise.all([
    etapasDe(orgId, pipelineId),
    getDoc(doc(db, 'organizations', orgId, 'pipelines', pipelineId)),
    getDoc(doc(db, 'organizations', orgId, 'settings', 'prospeccion')),
    getDocs(query(collection(db, 'organizations', orgId, 'invitaciones'), where('prospectoId', '==', p.id), limit(20))),
  ])
  if (!embudo.exists() || !etapas.length) throw new Error('Ese embudo ya no existe o no tiene etapas')
  const etapa = etapaPara(etapas, invs.docs.some(d => d.data().respondio), ajustes.data()?.embudo)
  const lead = doc(collection(db, 'organizations', orgId, 'leads'))
  const datosLead = {
    ...leadDeProspecto(p, { pipelineId, stageId: etapa.id, responsable: uid }),
    assignedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  // Juntos: si dos personas lo pasan a la vez, entra una sola.
  await runTransaction(db, async (t) => {
    const ref = doc(col(orgId), p.id)
    if ((await t.get(ref)).data()?.leadId) throw new Error('Este prospecto ya está en un embudo')
    t.set(lead, datosLead)
    t.update(ref, { leadId: lead.id, pipelineId, pasadoEn: serverTimestamp(), pasadoPor: uid || null, actualizadoEn: serverTimestamp() })
  })
  await addDoc(collection(db, 'organizations', orgId, 'leads', lead.id, 'interactions'), {
    type: 'note', content: resumenDeProspecto(p), createdBy: uid || null, createdAt: serverTimestamp(),
  })
  return { leadId: lead.id, embudo: embudo.data().name || 'Embudo', etapa: etapa.name }
}

/** Marca la invitación ('' | 'enviada' | 'respondio') y mueve al médico:
 *  - si todavía no es lead y hay un embudo configurado, entra ahí;
 *  - si ya es lead y respondió, avanza a su etapa. Nunca retrocede, y desmarcar
 *    no lo saca del embudo.
 *  Devuelve { embudo, etapa } si se movió. */
export async function marcarInvitacion(orgId, inv, p, estado, uid) {
  const enviada = !!estado
  const respondio = estado === 'respondio'
  await updateDoc(doc(db, 'organizations', orgId, 'invitaciones', inv.id), {
    enviada, respondio,
    ...(enviada && !inv.enviada ? { enviadaEn: serverTimestamp() } : {}),
    ...(respondio && !inv.respondio ? { respondioEn: serverTimestamp() } : {}),
  })
  if (!enviada) return null
  try {
    const [ajustes, actual] = await Promise.all([
      getDoc(doc(db, 'organizations', orgId, 'settings', 'prospeccion')),
      getDoc(doc(col(orgId), p.id)),
    ])
    const cfg = ajustes.data()?.embudo
    const leadId = actual.data()?.leadId
    if (!leadId) return cfg?.id ? await pasarAEmbudo(orgId, { ...p, leadId: null }, cfg.id, uid) : null
    if (!respondio) return null
    const refLead = doc(db, 'organizations', orgId, 'leads', leadId)
    const lead = (await getDoc(refLead)).data()
    if (!lead?.pipelineId || lead.systemStage || lead.discarded) return null
    const etapas = await etapasDe(orgId, lead.pipelineId)
    const destino = etapaPara(etapas, true, cfg)
    const hoy = etapas.find(e => e.id === lead.stageId)
    if (!destino || (hoy && hoy.order >= destino.order)) return null
    await updateDoc(refLead, { stageId: destino.id, updatedAt: serverTimestamp() })
    const embudo = await getDoc(doc(db, 'organizations', orgId, 'pipelines', lead.pipelineId))
    return { embudo: embudo.data()?.name || 'Embudo', etapa: destino.name }
  } catch (e) {
    throw new Error(`La invitación quedó marcada, pero no se movió en el embudo: ${e.message}`)
  }
}

/** Aceptar a varios de una vez. */
export async function aceptarProspectos(orgId, ids) {
  for (let i = 0; i < ids.length; i += 400) {
    const lote = writeBatch(db)
    ids.slice(i, i + 400).forEach(id => lote.update(doc(col(orgId), id), { revision: 'aceptado', motivo: '' }))
    await lote.commit()
  }
}

/* Regresa a un médico al punto de partida: pendiente, fuera del embudo, sin la
 * demo que se agendó desde su invitación y con los conteos en cero. Su
 * investigación y su invitación se quedan. Con `borrar`, también se van ellas.
 *
 * Si ya hay una conversación o una oportunidad en su lead, no se toca nada: eso
 * es trabajo de venta y se decide en el Pipeline. */
export async function reiniciarProspecto(orgId, id, { borrar = false } = {}) {
  const org = (...r) => collection(db, 'organizations', orgId, ...r)
  const refP = doc(col(orgId), id)
  const [ficha, invs] = await Promise.all([getDoc(refP), getDocs(query(org('invitaciones'), where('prospectoId', '==', id)))])
  const leadId = ficha.data()?.leadId
  const refs = []
  if (leadId) {
    const [charla, oportunidades, notas, actividades, puntos, avisos] = await Promise.all([
      getDocs(query(org('leads', leadId, 'conversations'), limit(1))),
      getDocs(query(org('leads', leadId, 'opportunities'), limit(1))),
      getDocs(org('leads', leadId, 'interactions')),
      getDocs(org('leads', leadId, 'activities')),
      getDocs(org('leads', leadId, 'score_events')),
      getDocs(query(org('alerts'), where('leadId', '==', leadId))),
    ])
    if (!charla.empty || !oportunidades.empty) throw new Error('Su lead ya tiene conversación u oportunidades. Revísalo en el Pipeline.')
    refs.push(...[notas, actividades, puntos, avisos].flatMap(s => s.docs.map(d => d.ref)), doc(org('leads'), leadId))
  }

  const deInvitacion = await Promise.all(invs.docs.map(d => getDocs(query(org('appointments'), where('invitacionId', '==', d.id)))))
  const delLead = leadId ? (await getDocs(query(org('appointments'), where('leadId', '==', leadId)))).docs : []
  const citas = new Map([...deInvitacion.flatMap(s => s.docs), ...delLead].map(d => [d.id, d]))
  // Primero Google: si falla, la cita sigue en FlowHub y se puede reintentar.
  for (const c of citas.values()) {
    const { googleEventId, googleCalendarId } = c.data()
    if (googleEventId) {
      const r = await fetch('/.netlify/functions/google-event', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', orgId, googleEventId, googleCalendarId: googleCalendarId || '' }),
      })
      if (!r.ok) throw new Error('No se pudo quitar su demo de Google Calendar. Intenta de nuevo.')
    }
    refs.push(c.ref)
  }

  const lote = writeBatch(db)
  refs.forEach(r => lote.delete(r))
  if (borrar) {
    invs.docs.forEach(d => lote.delete(d.ref))
    lote.delete(refP)
  } else {
    const nada = Object.fromEntries(['enviadaEn', 'respondioEn', 'primeraVistaEn', 'ultimaVistaEn', 'ultimoClicEn', 'demo', 'seguimientoEn', 'llamadaEn', 'llamaleYaEn', 'tareasEn'].map(k => [k, deleteField()]))
    invs.docs.forEach(d => lote.update(d.ref, { ...nada, enviada: false, respondio: false, vistas: 0, clics: {}, recorrido: [] }))
    lote.update(refP, {
      revision: 'pendiente', motivo: 'Se reinició', actualizadoEn: serverTimestamp(),
      ...Object.fromEntries(['leadId', 'pipelineId', 'pasadoEn', 'pasadoPor'].map(k => [k, deleteField()])),
    })
  }
  await lote.commit()
}

export async function leerProspecto(orgId, id) {
  const s = await getDoc(doc(col(orgId), id))
  return s.exists() ? { id: s.id, ...s.data() } : null
}
