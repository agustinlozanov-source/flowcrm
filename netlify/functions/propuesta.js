/* La propuesta que le llega al médico al colgar la demo.
 *
 * Vive en organizations/{orgId}/propuestas/{id}, en la misma organización que
 * su invitación (la de Flow Hub, donde está Prospección). La demo se da desde
 * Demo FlowHub, así que quien presenta no puede escribir ahí directo: la crea
 * por aquí, con su sesión.
 *
 *   POST  (con sesión)  { accion: 'equipo', o? } → quién puede dar la demo
 *   POST  (con sesión)  { accion: 'crear', cierra?: uid, invitacion?: {o, i}, medico, arranque, extras, plan, fechaArranque, vence, venceHoy, asesor }
 *   GET   ?o=&i=        → la propuesta, con su cuenta a esta hora
 *   POST  { o, i, evento: 'vista' | 'tarjeta' | 'transferencia' | 'asesor' }  → la cuenta de lo que hizo
 *
 * Lo que se cobra lo calcula lib/propuesta.js, aquí y al pagar. */
const crypto = require('crypto')
const admin = require('firebase-admin')
const { initDb } = require('./lib/firebase')
const { montos } = require('./lib/propuesta')
const { marcarPagada, facturar } = require('./lib/propuestaPago')

const responder = (statusCode, datos) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(datos),
})
const valido = (s) => /^[A-Za-z0-9_-]{6,64}$/.test(String(s || ''))
const texto = (s, max = 300) => String(s ?? '').slice(0, max)
const numero = (n) => { const x = Number(n); return Number.isFinite(x) && x >= 0 && x < 1e7 ? x : null }
const EVENTOS = ['vista', 'tarjeta', 'transferencia', 'asesor']

// Solo lo que se pinta en la página.
function publica(p, ahora = Date.now()) {
  const m = montos(p, ahora)
  return {
    codigo: p.codigo,
    medico: p.medico,
    arranque: p.arranque,
    plan: p.plan,
    fechaArranque: p.fechaArranque || null,
    vence: p.vence?.toMillis?.() || null,
    venceHoy: p.venceHoy?.toMillis?.() || null,
    asesor: p.asesor || null,
    pagada: p.pago?.estado === 'pagada',
    metodo: p.pago?.metodo || null,
    factura: p.factura?.estado || (p.fiscal ? 'al-pagar' : null),
    cuenta: p.pago?.estado === 'pagada' && p.pago.cuenta ? p.pago.cuenta : m,
  }
}

/** Quien presenta: con sesión, y su organización tiene el extra Demo. */
async function presentador(db, event) {
  const cabecera = event.headers.authorization || event.headers.Authorization || ''
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : ''
  if (!token) return { error: responder(401, { error: 'Falta el token de sesión' }) }
  let claims
  try { claims = await admin.auth().verifyIdToken(token) } catch { return { error: responder(401, { error: 'Token inválido o expirado' }) } }
  const suOrg = claims.orgId ? (await db.collection('organizations').doc(claims.orgId).get()).data() : null
  if (claims.superadmin !== true && !(suOrg?.addons || []).includes('demo')) {
    return { error: responder(403, { error: 'Tu cuenta no da demos' }) }
  }
  return { claims }
}

const fotoDe = (m) => m?.photoURL || m?.foto || ''

/** El equipo de la organización donde vive la invitación, para elegir quién
 *  da la demo. `yo` es quien tenga el mismo correo que la sesión. */
async function equipo(db, event, datos) {
  const { claims, error } = await presentador(db, event)
  if (error) return error
  const orgId = valido(datos.o) ? datos.o : claims.orgId
  const snap = await db.collection('organizations').doc(orgId).collection('members').get()
  const correo = String(claims.email || '').toLowerCase()
  const lista = snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(m => m.active !== false && m.status !== 'inactive')
    .map(m => ({ uid: m.id, nombre: m.name || m.displayName || m.email || 'Sin nombre', puesto: m.puesto || '', whatsapp: m.whatsapp || '', foto: fotoDe(m), correo: String(m.email || '').toLowerCase() }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const yo = lista.find(m => m.correo && m.correo === correo)?.uid || null
  return responder(200, { equipo: lista.map(({ correo: _c, ...m }) => m), yo })
}

const { Timestamp, FieldValue } = admin.firestore
const HORA = 3600e3

/** Las tareas del cierre, para quien dio la demo: un WhatsApp al día
 *  siguiente y la llamada de decisión unas horas antes de que venza. */
async function tareasDeCierre(db, orgId, propuesta) {
  const { id, codigo, leadId, prospectoId, cierra, vence } = propuesta
  if (!leadId || !cierra?.uid) return
  const org = db.collection('organizations').doc(orgId)
  const lead = (await org.collection('leads').doc(leadId).get()).data()
  if (!lead) return
  const comun = {
    orgId, leadId, leadNombre: lead.name || lead.nombre || propuesta.medico?.nombre || '', pipelineId: lead.pipelineId || null, opportunityId: null,
    estado: 'pendiente', occurredAt: null, ownerUid: cierra.uid, ownerNombre: cierra.nombre || '',
    createdAt: FieldValue.serverTimestamp(), createdByUid: null, createdByNombre: '',
    origen: 'propuesta', prospectoId: prospectoId || null, propuestaId: id,
  }
  const acts = org.collection('leads').doc(leadId).collection('activities')
  const manana = Math.min(Date.now() + 24 * HORA, vence - 12 * HORA)
  await Promise.all([
    acts.doc(`prop_${id}_seguimiento`).set({ ...comun, tipo: 'whatsapp', motivo: 'seguimiento', dueAt: Timestamp.fromMillis(Math.max(manana, Date.now() + 2 * HORA)), resumen: `Seguimiento de su propuesta ${codigo}: ¿pudo revisarla? ¿Le quedó alguna duda?` }),
    acts.doc(`prop_${id}_vence`).set({ ...comun, tipo: 'llamada', motivo: 'vence', dueAt: Timestamp.fromMillis(vence - 6 * HORA), resumen: `Su oferta vence hoy (${codigo}): llamada para su decisión` }),
  ])
}

const RFC = /^([A-ZÑ&]{3,4})\d{6}[A-Z\d]{3}$/
const REGIMENES = ['601', '603', '605', '606', '612', '614', '616', '621', '626']

/** El médico deja sus datos para la factura. Si ya pagó, se timbra en ese
 *  momento; si no, al pagar. */
async function datosFiscales(db, datos) {
  const { o, i } = datos
  if (!valido(o) || !valido(i)) return responder(400, { error: 'Enlace inválido' })
  const f = datos.fiscal || {}
  const fiscal = {
    rfc: String(f.rfc || '').trim().toUpperCase().replace(/[\s-]/g, ''),
    razonSocial: texto(f.razonSocial, 200).trim().toUpperCase(),
    regimen: String(f.regimen || ''),
    cp: String(f.cp || '').trim(),
    usoCfdi: /^[A-Z]{1,2}\d{2}$/.test(String(f.usoCfdi || '')) ? f.usoCfdi : 'G03',
  }
  const correo = texto(datos.correo, 120).trim()
  const falta = []
  if (!RFC.test(fiscal.rfc)) falta.push('el RFC')
  if (!fiscal.razonSocial) falta.push('la razón social')
  if (!REGIMENES.includes(fiscal.regimen)) falta.push('el régimen fiscal')
  if (!/^\d{5}$/.test(fiscal.cp)) falta.push('el código postal')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) falta.push('el correo')
  if (falta.length) return responder(400, { error: `Revise ${falta.join(', ')}.` })
  const ref = db.collection('organizations').doc(o).collection('propuestas').doc(i)
  const snap = await ref.get()
  if (!snap.exists) return responder(404, { error: 'No existe' })
  if (snap.data().factura?.estado === 'timbrada') return responder(409, { error: 'Su factura ya está hecha. Si necesita un cambio, escríbale a su asesor.' })
  await ref.update({ fiscal, correoFactura: correo, factura: null })
  await facturar(ref)
  const despues = (await ref.get()).data()
  return responder(200, { ok: true, factura: despues.factura?.estado || 'al-pagar', motivo: despues.factura?.motivo || null })
}

/** El equipo confirma que llegó la transferencia. Se cobra la cuenta de la
 *  hora en que el médico pidió los datos de transferencia: si los pidió
 *  dentro del plazo, conserva su descuento aunque se confirme después. */
async function confirmarTransferencia(db, event, datos) {
  const cabecera = event.headers.authorization || event.headers.Authorization || ''
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : ''
  let claims
  try { claims = await admin.auth().verifyIdToken(token) } catch { return responder(401, { error: 'Inicia sesión de nuevo' }) }
  const { o, i } = datos
  if (!valido(o) || !valido(i)) return responder(400, { error: 'Propuesta inválida' })
  if (claims.orgId !== o && claims.superadmin !== true) return responder(403, { error: 'Esta propuesta no es de tu organización' })
  const ref = db.collection('organizations').doc(o).collection('propuestas').doc(i)
  const p = (await ref.get()).data()
  if (!p) return responder(404, { error: 'No existe la propuesta' })
  if (p.pago?.estado === 'pagada') return responder(409, { error: 'Ya estaba pagada' })
  const pidio = p.transferenciaPedidaEn?.toMillis?.() || Date.now()
  await marcarPagada(db, o, i, { metodo: 'transferencia', calculadaEn: pidio, confirmo: { uid: claims.uid, email: claims.email || '' } })
  const despues = (await ref.get()).data()
  return responder(200, { ok: true, factura: despues.factura?.estado || null, motivo: despues.factura?.motivo || null })
}

async function crear(db, event, datos) {
  const { claims, error } = await presentador(db, event)
  if (error) return error

  // Se guarda junto a la invitación del médico, si la hay; si no, en la
  // organización de quien presenta.
  let orgId = claims.orgId
  let invitacionId = null
  let prospectoId = null
  let leadId = null
  const inv = datos.invitacion
  if (inv && valido(inv.o) && valido(inv.i)) {
    const snap = await db.collection('organizations').doc(inv.o).collection('invitaciones').doc(inv.i).get()
    if (!snap.exists) return responder(404, { error: 'No encontré su invitación' })
    orgId = inv.o
    invitacionId = inv.i
    prospectoId = snap.data().prospectoId || null
    if (prospectoId) leadId = (await db.collection('organizations').doc(orgId).collection('prospectos').doc(prospectoId).get()).data()?.leadId || null
  }
  if (!orgId) return responder(400, { error: 'No sé en qué organización guardarla' })

  const a = datos.arranque || {}
  const arranque = { id: texto(a.id, 40), nombre: texto(a.nombre, 80), precio: numero(a.precio), hacemos: texto(a.hacemos) }
  if (!arranque.nombre || arranque.precio == null) return responder(400, { error: 'Falta el arranque' })
  const extras = (Array.isArray(datos.extras) ? datos.extras : []).slice(0, 10).map(e => ({
    id: texto(e.id, 40), nombre: texto(e.nombre, 80), de: texto(e.de, 120), incluye: texto(e.incluye),
    valor: numero(e.valor), precio: numero(e.precio), cuando: e.cuando === 'hoy' ? 'hoy' : 'plazo',
  }))
  if (extras.some(e => e.valor == null || e.precio == null || e.precio > e.valor)) return responder(400, { error: 'Un extra viene mal' })
  const pl = datos.plan || {}
  const plan = { id: texto(pl.id, 40), nombre: texto(pl.nombre, 40), leads: numero(pl.leads), usuarios: numero(pl.usuarios), precio: numero(pl.precio) }
  const vence = numero(datos.vence) || Date.now() + 72 * 3600e3
  const venceHoy = numero(datos.venceHoy) || vence
  const md = datos.medico || {}
  const medico = {
    nombre: texto(md.nombre, 120), tratamiento: texto(md.tratamiento, 10), trato: texto(md.trato, 120),
    lugar: md.lugar === 'clinica' ? 'clinica' : 'consultorio', atiende: texto(md.atiende, 120),
    especialidad: texto(md.especialidad, 80), ciudad: texto(md.ciudad, 80),
  }
  // Quien da la demo es quien da el seguimiento y cierra: va como asesor en
  // la página y recibe las tareas. Si no se eligió, queda quien mandó la
  // invitación.
  let cierra = null
  if (valido(datos.cierra)) {
    const m = (await db.collection('organizations').doc(orgId).collection('members').doc(datos.cierra).get()).data()
    if (m) cierra = { uid: datos.cierra, nombre: m.name || m.displayName || '', puesto: m.puesto || '', whatsapp: m.whatsapp || '', foto: fotoDe(m) }
  }
  const as = cierra || datos.asesor || {}
  const asesor = { nombre: texto(as.nombre, 80), puesto: texto(as.puesto, 80), whatsapp: texto(as.whatsapp, 30), foto: /^https:\/\//.test(as.foto || '') ? texto(as.foto, 600) : '' }

  const id = crypto.randomBytes(15).toString('base64url')
  const codigo = `PR-${id.replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toUpperCase()}`
  const ahora = admin.firestore.FieldValue.serverTimestamp()
  const ref = db.collection('organizations').doc(orgId).collection('propuestas').doc(id)
  await ref.set({
    codigo, medico, arranque, extras, plan, asesor,
    fechaArranque: texto(datos.fechaArranque, 10) || null,
    vence: admin.firestore.Timestamp.fromMillis(vence),
    venceHoy: admin.firestore.Timestamp.fromMillis(venceHoy),
    invitacionId, prospectoId, leadId,
    cierra: cierra ? { uid: cierra.uid, nombre: cierra.nombre } : null,
    creadaEn: ahora,
    creadaPor: { uid: claims.uid, email: claims.email || '', orgId: claims.orgId || null },
    vistas: 0,
    pago: { estado: 'pendiente' },
  })
  if (prospectoId) {
    await db.collection('organizations').doc(orgId).collection('prospectos').doc(prospectoId)
      .update({ ultimaPropuesta: { id, codigo, creadaEn: ahora, vence: admin.firestore.Timestamp.fromMillis(vence) } })
      .catch(e => console.error('[propuesta] ficha:', e.message))
  }
  await tareasDeCierre(db, orgId, { id, codigo, leadId, prospectoId, cierra, vence, medico })
    .catch(e => console.error('[propuesta] tareas:', e.message))
  return responder(200, { orgId, id, codigo, tareas: !!(leadId && cierra) })
}

exports.handler = async (event) => {
  try {
    const db = initDb()
    if (event.httpMethod === 'GET') {
      const { o, i } = event.queryStringParameters || {}
      if (!valido(o) || !valido(i)) return responder(400, { error: 'Enlace inválido' })
      const snap = await db.collection('organizations').doc(o).collection('propuestas').doc(i).get()
      if (!snap.exists || snap.data().archivada) return responder(404, { error: 'Esta propuesta ya no está disponible' })
      return responder(200, publica(snap.data()))
    }

    if (event.httpMethod === 'POST') {
      const datos = JSON.parse(event.body || '{}')
      if (datos.accion === 'crear') return await crear(db, event, datos)
      if (datos.accion === 'equipo') return await equipo(db, event, datos)
      if (datos.accion === 'fiscal') return await datosFiscales(db, datos)
      if (datos.accion === 'transferencia') return await confirmarTransferencia(db, event, datos)

      const { o, i, evento } = datos
      if (!valido(o) || !valido(i) || !EVENTOS.includes(evento)) return responder(400, { error: 'Evento inválido' })
      const ref = db.collection('organizations').doc(o).collection('propuestas').doc(i)
      const snap = await ref.get()
      if (!snap.exists) return responder(404, { error: 'No existe' })
      const ahora = admin.firestore.FieldValue.serverTimestamp()
      await ref.update(evento === 'vista'
        ? { vistas: admin.firestore.FieldValue.increment(1), ultimaVistaEn: ahora, ...(snap.data().primeraVistaEn ? {} : { primeraVistaEn: ahora }) }
        : {
          [`clics.${evento}`]: admin.firestore.FieldValue.increment(1), ultimoClicEn: ahora,
          ...(evento === 'transferencia' && !snap.data().transferenciaPedidaEn ? { transferenciaPedidaEn: ahora } : {}),
        })
      return responder(200, { ok: true })
    }

    return responder(405, { error: 'Método no permitido' })
  } catch (e) {
    console.error('[propuesta]', e)
    return responder(500, { error: 'No se pudo abrir la propuesta' })
  }
}
