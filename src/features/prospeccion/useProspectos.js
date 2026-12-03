/* Datos de la base de prospección. Ver src/lib/prospeccion.js para el porqué. */
import { useEffect, useState } from 'react'
import {
  addDoc, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { cedulaValida, claveNombre, claveTelefono, idPorCedula, limpiarCedula, nombreEspecialidad } from '@/lib/prospeccion'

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
 *    que con el tiempo se vuelven la base de datos de la industria. */
export function useAjustesProspeccion(orgId) {
  const [ajustes, setAjustes] = useState({ responsables: {}, especialidades: [], referencias: {}, umbralIngreso: null })
  useEffect(() => {
    if (!orgId) return
    return onSnapshot(doc(db, 'organizations', orgId, 'settings', 'prospeccion'), s => {
      const d = s.data() || {}
      setAjustes({ responsables: d.responsables || {}, especialidades: d.especialidades || [], referencias: d.referencias || {}, umbralIngreso: Number(d.umbralIngreso) || null })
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

export function useEmbudos(orgId) {
  const [embudos, setEmbudos] = useState([])
  useEffect(() => {
    if (!orgId) return
    getDocs(collection(db, 'organizations', orgId, 'pipelines'))
      .then(s => setEmbudos(s.docs.map(d => ({ id: d.id, name: d.data().name || 'Embudo' }))))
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

/* Pasar a embudo: aquí, y solo aquí, un prospecto se vuelve lead. Se crea en
 * la primera etapa del embudo elegido, con su responsable y con toda la
 * investigación en una nota, para que quien lo trabaje no tenga que volver a
 * buscar nada. El prospecto se queda en la base, marcado con su lead. */
export async function pasarAEmbudo(orgId, p, pipelineId, uid) {
  if (p.leadId) throw new Error('Este prospecto ya está en un embudo')
  const etapas = await getDocs(query(collection(db, 'organizations', orgId, 'pipeline_stages'), where('pipelineId', '==', pipelineId)))
  const primera = etapas.docs.map(d => ({ id: d.id, orden: d.data().order ?? 0 })).sort((a, b) => a.orden - b.orden)[0]
  const telefono = p.telefono || p.whatsapp || p.telefonoClinica || ''
  const lead = await addDoc(collection(db, 'organizations', orgId, 'leads'), {
    name: p.nombre,
    lastName: '',
    company: p.atiende || '',
    email: p.email || '',
    phone: telefono,
    phoneKey: claveTelefono(telefono),
    address: [p.ciudad, p.estado].filter(Boolean).join(', '),
    value: 0,
    source: 'prospeccion',
    stageId: primera?.id || null,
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
  })
  const resumen = [
    `Viene de Prospección. ${nombreEspecialidad(p.especialidad)} · ${[p.ciudad, p.estado].filter(Boolean).join(', ')}`,
    p.cedula ? `Cédula ${p.cedula}${p.cedulaValidada ? ' (validada en la SEP)' : ' (sin validar)'}` : '',
    p.atiende ? `Atiende en: ${p.atiende}${p.telefonoClinica ? ` · tel. clínica ${p.telefonoClinica}` : ''}` : '',
    p.ingresoMensual ? `Ingreso mensual estimado: $${Number(p.ingresoMensual).toLocaleString('es-MX')}${p.ingresoComo ? ` (${p.ingresoComo})` : ''}` : '',
    [p.sitio, p.instagram, p.facebook, p.linkedin, p.doctoralia].filter(Boolean).join(' · '),
    p.notas || '',
  ].filter(Boolean).join('\n')
  await addDoc(collection(db, 'organizations', orgId, 'leads', lead.id, 'interactions'), {
    type: 'note', content: resumen, createdBy: uid || null, createdAt: serverTimestamp(),
  })
  await updateDoc(doc(col(orgId), p.id), {
    leadId: lead.id, pipelineId, pasadoEn: serverTimestamp(), pasadoPor: uid || null, actualizadoEn: serverTimestamp(),
  })
  return lead.id
}

export async function leerProspecto(orgId, id) {
  const s = await getDoc(doc(col(orgId), id))
  return s.exists() ? { id: s.id, ...s.data() } : null
}
