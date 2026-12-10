/* Las tareas de la prospección, del lado de la app. La lógica compartida está
 * en src/lib/tareasProspeccion.js; «Llámale ya» y la demo agendada las mueve
 * el servidor (netlify/functions/lib/tareasProspeccion.js). */
import { doc, getDoc, runTransaction, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { DE_ENVIO, ORIGEN, TAREAS, enDiasHabiles, idTarea } from '@/lib/tareasProspeccion'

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

/** Al enviar: el seguimiento del día 2 y la llamada del día 5, a nombre de
 *  quien armó la invitación. */
export async function crearTareasDeEnvio(orgId, invId, uid) {
  const c = await contexto(orgId, invId)
  if (!c) return false
  const { inv, p, lead } = c
  const desde = inv.enviadaEn?.toDate?.() || new Date()
  for (const motivo of DE_ENVIO) {
    const t = TAREAS[motivo]
    const ref = tarea(orgId, lead.id, invId, motivo)
    await runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).exists()) return
      tx.set(ref, {
        orgId, leadId: lead.id, leadNombre: p.nombre || '', pipelineId: lead.pipelineId || null, opportunityId: null,
        tipo: t.tipo, estado: 'pendiente', occurredAt: null, dueAt: Timestamp.fromDate(enDiasHabiles(t.dias, desde)),
        resumen: t.resumen, ownerUid: inv.creadaPor || uid || null, ownerNombre: inv.asesor?.nombre || '',
        createdAt: serverTimestamp(), createdByUid: uid || null, createdByNombre: '',
        origen: ORIGEN, motivo, prospectoId: p.id, invitacionId: invId,
      })
    })
  }
  return true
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
