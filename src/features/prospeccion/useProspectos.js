/* Datos de la base de prospección. Ver src/lib/prospeccion.js para el porqué. */
import { useEffect, useState } from 'react'
import {
  addDoc, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { atencionDe, nivelNecesidad } from '@/lib/atencion'
import { PERFILES, cedulaValida, claveNombre, claveTelefono, etapaPara, idPorCedula, limpiarCedula, nombreEspecialidad, perfilDe } from '@/lib/prospeccion'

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
      setAjustes({ responsables: d.responsables || {}, especialidades: d.especialidades || [], referencias: d.referencias || {}, rateMinimo: Number(d.rateMinimo) || null, embudo: d.embudo?.id ? d.embudo : null })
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
  const telefono = p.telefono || p.whatsapp || p.telefonoClinica || ''
  const lead = doc(collection(db, 'organizations', orgId, 'leads'))
  const datosLead = {
    name: p.nombre,
    lastName: '',
    company: p.atiende || '',
    email: p.email || '',
    phone: telefono,
    phoneKey: claveTelefono(telefono),
    address: [p.ciudad, p.estado].filter(Boolean).join(', '),
    value: 0,
    source: 'prospeccion',
    stageId: etapa.id,
    pipelineId,
    score: 0,
    profileB: false,
    systemStage: null,
    discarded: false,
    assignedTo: p.responsable || uid || null,
    assignedAt: serverTimestamp(),
    productId: null,
    notes: '',
    prospectoId: p.id,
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
  const perfil = perfilDe(p)
  const atencion = atencionDe(p)
  const resumen = [
    `Viene de Prospección. ${p.especialidadNombre || nombreEspecialidad(p.especialidad)} · ${[p.ciudad, p.estado].filter(Boolean).join(', ')}`,
    p.cedula ? `Cédula ${p.cedula}${p.cedulaValidada ? ' (validada en la SEP)' : ' (sin validar)'}` : '',
    p.cedulaEspecialidad ? `Cédula de especialidad ${p.cedulaEspecialidad}` : '',
    atencion?.hecho ? `Le escribimos como paciente y ${atencion.hecho}.${atencion.puntos !== null ? ` ${nivelNecesidad(atencion.puntos)} (${atencion.puntos} de 100).` : ''}` : '',
    p.atiende ? `Atiende en: ${p.atiende}${p.telefonoClinica ? ` · tel. clínica ${p.telefonoClinica}` : ''}` : '',
    perfil.rate !== null ? `Rate ${perfil.rate} de 100 · ${PERFILES[perfil.tipo].nombre}. ${PERFILES[perfil.tipo].ayuda}` : '',
    p.ingresoMensual ? `Ingreso mensual estimado: $${Number(p.ingresoMensual).toLocaleString('es-MX')}${p.ingresoComo ? ` (${p.ingresoComo})` : ''}` : '',
    [p.sitio, p.instagram, p.facebook, p.linkedin, p.doctoralia].filter(Boolean).join(' · '),
    p.notas || '',
  ].filter(Boolean).join('\n')
  await addDoc(collection(db, 'organizations', orgId, 'leads', lead.id, 'interactions'), {
    type: 'note', content: resumen, createdBy: uid || null, createdAt: serverTimestamp(),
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

export async function leerProspecto(orgId, id) {
  const s = await getDoc(doc(col(orgId), id))
  return s.exists() ? { id: s.id, ...s.data() } : null
}
