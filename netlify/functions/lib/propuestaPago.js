/* Lo que pasa cuando una propuesta se paga, venga de donde venga: la tarjeta
 * (stripe-webhook) o la transferencia que confirma el equipo (propuesta.js).
 *
 *   1. La propuesta queda pagada, con la cuenta tal como se cobró.
 *   2. La ficha del médico lo muestra (prospectos/{id}.ultimaPropuesta).
 *   3. A quien cerró: lo pendiente de esa propuesta se cierra y le queda
 *      «agéndele el arranque».
 *   4. Si el médico dejó sus datos fiscales, se timbra su factura.
 *
 * Cada paso después del primero va en su propio try: el pago nunca se pierde
 * porque falle una tarea o un timbre. */
const admin = require('firebase-admin')
const facturacion = require('./facturacion')
const { montos } = require('./propuesta')

const { FieldValue, Timestamp } = admin.firestore

/* Clave del SAT por concepto: una consultoría, una configuración de sistema y
 * una página web no se declaran igual (ver CLAVES_SERVICIO en src/lib/fiscal.js). */
const CLAVE_SAT = { consultoria: '80101500', implementacion: '81112500', web: '81111500' }

/** La cuenta que se cobró, en renglones para la factura. Lo incluido sin
 *  costo no puede ir como renglón de $0: se nombra dentro del arranque. */
function renglones(p, cuenta) {
  const incluidos = cuenta.extras.filter(e => Number(e.paga) === 0).map(e => e.nombre)
  return [
    {
      descripcion: `${p.arranque.nombre}: arranque con Flow Hub${incluidos.length ? `. Incluye ${incluidos.join(', ').toLowerCase()}` : ''}`,
      precio: Number(p.arranque.precio),
      claveSat: CLAVE_SAT[p.arranque.id] || '80101500',
    },
    ...cuenta.extras.filter(e => Number(e.paga) > 0).map(e => ({
      descripcion: `${e.nombre}${e.de ? ` (${e.de})` : ''}`,
      precio: Number(e.paga),
      claveSat: CLAVE_SAT[e.id] || '81111500',
    })),
  ]
}

async function facturar(ref) {
  const p = (await ref.get()).data()
  if (!p?.fiscal || p.pago?.estado !== 'pagada' || p.factura?.estado === 'timbrada') return
  try {
    const cuenta = p.pago.cuenta || montos(p, p.pago.calculadaEn || Date.now())
    const f = await facturacion.emitir({
      fiscal: p.fiscal,
      conceptos: renglones(p, cuenta).map(r => ({ ...r, ivaIncluido: false })),
      email: p.correoFactura || undefined,
      formaPago: p.pago.metodo === 'transferencia' ? '03' : '04',
      metodoPago: 'PUE',
    })
    const enviada = !facturacion.esPrueba() && p.correoFactura
      ? await facturacion.enviarPorCorreo(f.id, p.correoFactura).then(() => true, () => false)
      : false
    await ref.update({ factura: { estado: 'timbrada', id: f.id, uuid: f.uuid || '', total: f.total || cuenta.total, enviada, prueba: facturacion.esPrueba(), en: FieldValue.serverTimestamp() } })
  } catch (e) {
    console.error('[propuesta] factura:', e.message)
    await ref.update({ factura: { estado: 'error', motivo: String(e.message || e).slice(0, 300), en: FieldValue.serverTimestamp() } })
  }
}

/**
 * @param metodo  'tarjeta' | 'transferencia'
 * @param cuenta  la cuenta con la que se cobró (montos()); si no viene, se
 *                calcula a la hora `calculadaEn`.
 */
async function marcarPagada(db, orgId, propuestaId, { metodo, monto, sesion = null, cuenta = null, calculadaEn = Date.now(), confirmo = null }) {
  const org = db.collection('organizations').doc(orgId)
  const ref = org.collection('propuestas').doc(propuestaId)
  const p = (await ref.get()).data()
  if (!p) throw new Error('No existe la propuesta')
  if (p.pago?.estado === 'pagada') return p
  const c = cuenta || montos(p, calculadaEn)
  await ref.update({
    pago: { estado: 'pagada', metodo, monto: monto ?? c.total, sesion, cuenta: c, calculadaEn, confirmo, pagadaEn: FieldValue.serverTimestamp() },
  })

  if (p.prospectoId) {
    await org.collection('prospectos').doc(p.prospectoId)
      .update({ 'ultimaPropuesta.pagada': true, 'ultimaPropuesta.pagadaEn': FieldValue.serverTimestamp(), 'ultimaPropuesta.metodo': metodo })
      .catch(e => console.error('[propuesta] ficha:', e.message))
  }

  if (p.leadId) {
    try {
      const acts = org.collection('leads').doc(p.leadId).collection('activities')
      const pendientes = await acts.where('propuestaId', '==', propuestaId).get()
      await Promise.all(pendientes.docs.filter(d => d.data().estado === 'pendiente')
        .map(d => d.ref.update({ estado: 'cancelada', cerradaPor: 'pago', editedAt: FieldValue.serverTimestamp() })))
      const lead = (await org.collection('leads').doc(p.leadId).get()).data() || {}
      await acts.doc(`prop_${propuestaId}_pagada`).set({
        orgId, leadId: p.leadId, leadNombre: lead.name || lead.nombre || p.medico?.nombre || '', pipelineId: lead.pipelineId || null, opportunityId: null,
        tipo: 'whatsapp', estado: 'pendiente', occurredAt: null, dueAt: Timestamp.now(),
        resumen: `Pagó su propuesta ${p.codigo} por ${metodo}: agéndele el arranque`,
        ownerUid: p.cierra?.uid || lead.assignedTo || null, ownerNombre: p.cierra?.nombre || '',
        createdAt: FieldValue.serverTimestamp(), createdByUid: null, createdByNombre: '',
        origen: 'propuesta', motivo: 'pagada', prospectoId: p.prospectoId || null, propuestaId,
      })
    } catch (e) {
      console.error('[propuesta] tareas del pago:', e.message)
    }
  }

  await facturar(ref)
  return p
}

module.exports = { marcarPagada, facturar }
