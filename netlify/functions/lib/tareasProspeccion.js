/* Lo que el servidor hace con las tareas de la prospección: subir la llamada a
 * hoy cuando el médico se calienta, y cerrarlas cuando agenda su demo. Ver
 * src/lib/tareasProspeccion.js para la cadencia y el porqué.
 *
 * Esto corre desde la página pública, donde nadie del equipo tiene la app
 * abierta: por eso la tarea aparece en Actividad aunque nadie esté viendo
 * Prospección en ese momento.
 */
const admin = require('firebase-admin')
const { interesDe } = require('../../../src/lib/interes.js')
const { ORIGEN, TAREAS, idTarea } = require('../../../src/lib/tareasProspeccion.js')

const { FieldValue, Timestamp } = admin.firestore

/** Si con lo último que hizo el médico llegó a «Llámale ya», su llamada pasa
 *  a hoy. Una sola vez por invitación (`llamaleYaEn`). */
async function llamaleYa(db, orgId, refInv) {
  const inv = (await refInv.get()).data()
  if (!inv || inv.llamaleYaEn || inv.demo?.citaId || !inv.prospectoId) return
  if (interesDe(inv)?.nivel !== 'caliente') return
  const org = db.collection('organizations').doc(orgId)
  const p = (await org.collection('prospectos').doc(inv.prospectoId).get()).data()
  // Sin lead todavía no hay dónde ponerla. Queda sin marcar para el próximo clic.
  if (!p?.leadId) return
  const lead = (await org.collection('leads').doc(p.leadId).get()).data()
  if (!lead || lead.discarded) return
  const acts = org.collection('leads').doc(p.leadId).collection('activities')
  const refLlamada = acts.doc(idTarea(refInv.id, 'llamada'))
  const refSeguimiento = acts.doc(idTarea(refInv.id, 'seguimiento'))
  const refInteres = acts.doc(idTarea(refInv.id, 'interes'))
  const t = TAREAS.interes

  await db.runTransaction(async (tx) => {
    const [actual, llamada, seguimiento] = await Promise.all([tx.get(refInv), tx.get(refLlamada), tx.get(refSeguimiento)])
    if (actual.data()?.llamaleYaEn) return
    const ahora = Timestamp.now()
    if (llamada.exists && llamada.data().estado === 'pendiente') {
      // La llamada del día 5 se adelanta a hoy: es la misma llamada.
      tx.update(refLlamada, { motivo: 'interes', dueAt: ahora, resumen: t.resumen, editedAt: FieldValue.serverTimestamp() })
    } else {
      tx.set(refInteres, {
        orgId, leadId: p.leadId, leadNombre: p.nombre || '', pipelineId: lead.pipelineId || null, opportunityId: null,
        tipo: t.tipo, estado: 'pendiente', occurredAt: null, dueAt: ahora, resumen: t.resumen,
        ownerUid: inv.creadaPor || lead.assignedTo || null, ownerNombre: inv.asesor?.nombre || '',
        createdAt: FieldValue.serverTimestamp(), createdByUid: null, createdByNombre: '',
        origen: ORIGEN, motivo: 'interes', prospectoId: inv.prospectoId, invitacionId: refInv.id,
      }, { merge: true })
    }
    // Una llamada hoy hace innecesario el WhatsApp de seguimiento.
    if (seguimiento.exists && seguimiento.data().estado === 'pendiente') {
      tx.update(refSeguimiento, { estado: 'cancelada', cerradaPor: 'interes', editedAt: FieldValue.serverTimestamp() })
    }
    tx.update(refInv, { llamaleYaEn: FieldValue.serverTimestamp() })
  })
}

/** Agendó su demo: lo que quedaba pendiente de esa invitación ya no hace
 *  falta. La demo vive en la agenda. */
async function cerrarPorDemo(db, orgId, invId, leadId) {
  if (!leadId) return
  const acts = db.collection('organizations').doc(orgId).collection('leads').doc(leadId).collection('activities')
  const snap = await acts.where('invitacionId', '==', invId).get()
  await Promise.all(snap.docs
    .filter(d => d.data().estado === 'pendiente')
    .map(d => d.ref.update({ estado: 'cancelada', cerradaPor: 'demo', editedAt: FieldValue.serverTimestamp() })))
}

module.exports = { llamaleYa, cerrarPorDemo }
