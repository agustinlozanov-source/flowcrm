/* Las tareas de la prospección, del lado de la app. La lógica compartida está
 * en src/lib/tareasProspeccion.js; «Llámale ya» y la demo agendada las mueve
 * el servidor (netlify/functions/lib/tareasProspeccion.js). */
import { collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, updateDoc, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { DE_ENVIO, ORIGEN, TAREAS, enDiasHabiles, idTarea } from '@/lib/tareasProspeccion'
import { diasHabiles } from '@/lib/invitacion'
import { interesDe } from '@/lib/interes'

const org = (orgId, ...r) => doc(db, 'organizations', orgId, ...r)

/** La invitación, su médico y el lead del médico. Sin lead no hay tareas:
 *  la organización no tiene un embudo configurado para la prospección. */
async function contexto(orgId, invId) {
  const inv = (await getDoc(org(orgId, 'invitaciones', invId))).data()
  if (!inv?.prospectoId) return null
  const p = (await getDoc(org(orgId, 'prospectos', inv.prospectoId))).data()
  if (!p?.leadId) return null
  const lead = (await getDoc(org(orgId, 'leads', p.leadId))).data()
  if (!lead) return null
  return { inv, p: { id: inv.prospectoId, ...p }, lead: { id: p.leadId, ...lead } }
}

const tarea = (orgId, leadId, invId, motivo) => org(orgId, 'leads', leadId, 'activities', idTarea(invId, motivo))

/** Las que le tocan según cómo va su invitación. Al enviarla son las dos; a
 *  una que se mandó hace días se le pone solo lo que falta: lo ya hecho no
 *  vuelve, pasado el quinto día ya no se le manda el WhatsApp sino que se le
 *  llama, y si ya está en «Llámale ya» queda una sola llamada para hoy. */
function cualesTocan(inv) {
  if (inv.respondio || inv.demo?.citaId) return []
  if (inv.llamaleYaEn) return []
  if (interesDe(inv)?.nivel === 'caliente') return ['interes']
  const dias = inv.enviadaEn?.toMillis ? diasHabiles(inv.enviadaEn.toMillis()) : 0
  return DE_ENVIO.filter(m => !(m === 'seguimiento' && (inv.seguimientoEn || dias >= TAREAS.llamada.dias)) && !(m === 'llamada' && inv.llamadaEn))
}

/** Al enviar: el seguimiento del día 2 y la llamada del día 5, a nombre de
 *  quien armó la invitación. Deja `tareasEn` en la invitación para que la
 *  puesta al día no la vuelva a revisar. */
export async function crearTareasDeEnvio(orgId, invId, uid) {
  const c = await contexto(orgId, invId)
  if (!c) return 0
  const { inv, p, lead } = c
  if (lead.discarded) return 0
  const desde = inv.enviadaEn?.toDate?.() || new Date()
  let puestas = 0
  for (const motivo of cualesTocan(inv)) {
    const t = TAREAS[motivo]
    const ref = tarea(orgId, lead.id, invId, motivo)
    const due = motivo === 'interes' ? new Date() : enDiasHabiles(t.dias, desde)
    const nueva = await runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).exists()) return false
      tx.set(ref, {
        orgId, leadId: lead.id, leadNombre: p.nombre || '', pipelineId: lead.pipelineId || null, opportunityId: null,
        tipo: t.tipo, estado: 'pendiente', occurredAt: null, dueAt: Timestamp.fromDate(due),
        resumen: t.resumen, ownerUid: inv.creadaPor || uid || null, ownerNombre: inv.asesor?.nombre || '',
        createdAt: serverTimestamp(), createdByUid: uid || null, createdByNombre: '',
        origen: ORIGEN, motivo, prospectoId: p.id, invitacionId: invId,
      })
      return true
    })
    if (nueva) puestas++
  }
  await updateDoc(org(orgId, 'invitaciones', invId), {
    tareasEn: serverTimestamp(),
    ...(cualesTocan(inv).includes('interes') ? { llamaleYaEn: serverTimestamp() } : {}),
  })
  return puestas
}

/** Las invitaciones que se enviaron antes de que existieran las tareas, o
 *  cuya tarea no se pudo poner en su momento. Una vez por sesión y
 *  organización; cada una queda marcada y no se vuelve a revisar. */
const puestasAlDia = new Set()
export async function ponerAlDiaTareas(orgId, uid) {
  if (!orgId || puestasAlDia.has(orgId)) return 0
  puestasAlDia.add(orgId)
  const s = await getDocs(query(collection(db, 'organizations', orgId, 'invitaciones'), where('enviada', '==', true)))
  let n = 0
  for (const d of s.docs) {
    const x = d.data()
    if (x.tareasEn || x.respondio || x.demo?.citaId) continue
    try { n += await crearTareasDeEnvio(orgId, d.id, uid) } catch (e) { console.error('[tareas] al día', d.id, e) }
  }
  return n
}

/** Cierra las que sigan pendientes. `estado` 'hecha' las vuelve historia;
 *  'cancelada' con `cerradaPor` las saca sin que parezcan archivadas a mano. */
export async function cerrarTareas(orgId, invId, motivos, { estado = 'cancelada', cerradaPor = '', resumen = '' } = {}) {
  const c = await contexto(orgId, invId)
  if (!c) return
  for (const motivo of motivos) {
    const ref = tarea(orgId, c.lead.id, invId, motivo)
    const s = await getDoc(ref)
    if (!s.exists() || s.data().estado !== 'pendiente') continue
    await updateDoc(ref, estado === 'hecha'
      ? { estado, occurredAt: Timestamp.now(), dueAt: null, completedAt: serverTimestamp(), ...(resumen ? { resumen } : {}) }
      : { estado, cerradaPor, editedAt: serverTimestamp() })
  }
}
