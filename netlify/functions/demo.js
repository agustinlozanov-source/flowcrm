/* El médico agenda su demo desde la invitación, sin escribirle a nadie.
 *
 *   GET  ?o=<orgId>&i=<invitación>                 → { horarios, cita }
 *   POST { o, i, inicio, correo, zona }            → aparta, o cambia la que ya tenía
 *
 * Los horarios son los mismos que ofrece el agente: el horario de atención
 * menos las citas de FlowHub y lo ocupado en Google Calendar. Van como
 * instantes, para que cada quien los vea en la hora de su ciudad.
 */
const admin = require('firebase-admin')
const { initDb } = require('./lib/firebase')
const { configDeAgenda, disponibilidadRango, localDe } = require('./lib/agenda')
const { getAccessToken, getCalendarId, createEvent, deleteEvent } = require('./lib/google')
const { APP_URL, baseLayout, btn, heading, sub, infoRow, esc, enviarCorreo } = require('./lib/correo')
const { leadDeProspecto, resumenDeProspecto } = require('../../src/lib/leadDeProspecto.js')
const { cerrarPorDemo } = require('./lib/tareasProspeccion')

const DURACION = 30       // lo que promete la invitación
const DIAS = 21
const ANTICIPACION = 2    // horas: nadie agenda para dentro de diez minutos
const MAX_VECES = 6       // la página es pública y cada vez sale un correo

const responder = (statusCode, datos) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(datos),
})
const valido = (s) => /^[A-Za-z0-9_-]{6,64}$/.test(String(s || ''))
const { FieldValue, Timestamp } = admin.firestore
const EN_PIE = ['pending', 'scheduled', 'rescheduled']

class Aviso extends Error {
  constructor(codigo, texto) { super(texto); this.codigo = codigo }
}

const zonaValida = (z, siNo) => {
  try { new Intl.DateTimeFormat('es-MX', { timeZone: z }); return z || siNo } catch { return siNo }
}

async function leerInvitacion(org, i) {
  const ref = org.collection('invitaciones').doc(i)
  const snap = await ref.get()
  if (!snap.exists || snap.data().archivada) throw new Aviso(404, 'Esta invitación ya no está disponible')
  return { ref, ...snap.data() }
}

/** Su cita, si sigue en pie. Se lee de Reuniones y no de la invitación: el
 *  equipo pudo moverla o cancelarla allá. */
async function citaVigente(org, inv) {
  if (!inv.demo?.citaId) return null
  const snap = await org.collection('appointments').doc(inv.demo.citaId).get()
  const c = snap.data()
  if (!c || !EN_PIE.includes(c.status) || c.scheduledAt.toMillis() + DURACION * 60000 < Date.now()) return null
  return { id: snap.id, ...c }
}

/** El embudo del médico decide qué horario de atención aplica. */
async function contexto(org, inv) {
  const [prospecto, ajustes] = await Promise.all([
    inv.prospectoId ? org.collection('prospectos').doc(inv.prospectoId).get() : null,
    org.collection('settings').doc('prospeccion').get(),
  ])
  const p = prospecto?.exists ? { id: prospecto.id, ...prospecto.data() } : null
  const embudo = ajustes.data()?.embudo
  return { p, embudo, pipelineId: p?.pipelineId || embudo?.id || null }
}

async function horariosLibres(db, orgId, pipelineId) {
  /* Sin Google no se ofrece nada: no se sabría qué está ocupado y tampoco
   * habría enlace de videollamada. La página manda entonces a WhatsApp. */
  await getAccessToken(db, orgId)
  const { tz } = await configDeAgenda(db, orgId, pipelineId)
  const desde = new Date(Date.now() + ANTICIPACION * 36e5)
  const r = await disponibilidadRango(db, orgId, { desde: localDe(desde, tz).fecha, dias: DIAS, duracion: DURACION, pipelineId, ahora: desde })
  return { tz, horarios: r.dias.flatMap(d => d.slots.map(s => s.inicio.toISOString())) }
}

/** El médico que agendó ya es un lead: pasa a Handoff, igual que cuando
 *  agenda el agente. Si todavía no estaba en un embudo, entra al configurado. */
async function llevarAlEmbudo(org, { inv, p, embudo, correo, cuando }) {
  if (!p) return null
  const motivo = `Agendó su demo desde la invitación: ${cuando}`
  const handoff = { systemStage: 'handoff', systemStageAt: FieldValue.serverTimestamp(), stageId: null, handoffAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }
  let ref = p.leadId ? org.collection('leads').doc(p.leadId) : null
  let lead = ref ? (await ref.get()).data() : null
  if (ref && !lead) return null
  if (!ref) {
    if (!embudo?.id) return null
    ref = org.collection('leads').doc()
    const refProspecto = org.collection('prospectos').doc(p.id)
    lead = { ...leadDeProspecto(p, { pipelineId: embudo.id, stageId: null, responsable: inv.creadaPor }), email: p.email || correo }
    await org.firestore.runTransaction(async (t) => {
      if ((await t.get(refProspecto)).data()?.leadId) throw new Error('Alguien lo pasó al embudo al mismo tiempo')
      t.set(ref, { ...lead, ...handoff, assignedAt: FieldValue.serverTimestamp(), createdAt: FieldValue.serverTimestamp() })
      t.update(refProspecto, { leadId: ref.id, pipelineId: embudo.id, pasadoEn: FieldValue.serverTimestamp(), pasadoPor: inv.creadaPor || null })
    })
    await ref.collection('interactions').add({ type: 'note', content: resumenDeProspecto(p), createdBy: null, createdAt: FieldValue.serverTimestamp() })
  } else {
    const cambio = {
      ...(!lead.discarded && (!lead.systemStage || lead.systemStage === 'cold') ? handoff : {}),
      ...(lead.email ? {} : { email: correo }),
    }
    if (Object.keys(cambio).length) await ref.update(cambio)
  }
  await ref.collection('interactions').add({ type: 'handoff', content: motivo, createdBy: null, createdAt: FieldValue.serverTimestamp() })
  const responsable = lead.assignedTo || inv.creadaPor || null
  if (responsable) {
    await org.collection('alerts').add({
      type: 'handoff_assigned', leadId: ref.id, leadName: lead.name || '', assignedTo: responsable,
      message: `${lead.name} agendó su demo: ${cuando}`, seen: false, createdAt: FieldValue.serverTimestamp(),
    })
  }
  return { id: ref.id, responsable }
}

const enTexto = (d, zona) => new Intl.DateTimeFormat('es-MX', {
  timeZone: zona, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true,
}).format(d).replace(',', '')
/** «hora central», «hora del Pacífico»: México tiene cuatro. */
const nombreZona = (d, zona) => new Intl.DateTimeFormat('es-MX', { timeZone: zona, timeZoneName: 'long' })
  .formatToParts(d).find(p => p.type === 'timeZoneName')?.value.replace(' estándar', '') || ''

/** El archivo que agrega la cita a cualquier calendario. */
function ics({ id, inicio, link, veces }) {
  const f = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Flow Hub//Demo//ES', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${id}@flowhub.team`, `SEQUENCE:${veces}`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(inicio)}`, `DTEND:${f(new Date(inicio.getTime() + DURACION * 60000))}`,
    'SUMMARY:Demo de Flow Hub', ...(link ? [`LOCATION:${link}`, `DESCRIPTION:Videollamada: ${link}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
}

async function mandarCorreos({ orgId, i, inv, cita, correo, zona, tz, cambio }) {
  const { inicio, link } = cita
  const asesor = inv.asesor || {}
  const medico = [inv.medico?.tratamiento, inv.medico?.nombre].filter(Boolean).join(' ')
  const filas = (f) => `<table cellpadding="0" cellspacing="0" width="100%" style="background:#f9f9f9;border:1px solid rgba(0,0,0,.07);border-radius:10px;padding:4px 16px;">${f.filter(x => x[1]).map(x => infoRow(x[0], esc(x[1]))).join('')}</table>`
  const asesorValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(asesor.correo || '') ? asesor.correo : ''

  const alMedico = enviarCorreo({
    to: correo,
    replyTo: asesorValido,
    subject: `${cambio ? 'Nuevo horario de su demo' : 'Su demo está confirmada'}: ${enTexto(inicio, zona)}`,
    html: baseLayout(`
      ${heading(cambio ? 'Su demo cambió de horario' : 'Su demo está confirmada')}
      ${sub(`${esc(medico)}, le mostraremos cómo funcionaría Flow Hub en su consultorio.`)}
      ${filas([['Cuándo', `${enTexto(inicio, zona)} (${nombreZona(inicio, zona)})`], ['Duración', `${DURACION} minutos`], ['Con', [asesor.nombre, asesor.puesto].filter(Boolean).join(' · ')]])}
      ${link ? btn('Entrar a la videollamada', link) : '<p style="margin:24px 0;font-size:15px;color:#3a3a3c;">Le enviaremos el enlace de la videollamada antes de la demo.</p>'}
      <p style="margin:0;font-size:13px;color:#6e6e73;line-height:1.6;">¿Necesita otro horario? <a href="${APP_URL}/invitacion/${orgId}/${i}?ir=agente" style="color:#0066ff;">Cámbielo aquí</a>.</p>`,
      enTexto(inicio, zona)),
    attachments: [{ filename: 'demo-flow-hub.ics', content: Buffer.from(ics({ id: cita.id, inicio, link, veces: cita.veces })).toString('base64'), content_type: 'text/calendar' }],
  }).then(() => true, e => { console.error('[demo] correo al médico:', e.message); return false })

  const alAsesor = asesorValido && enviarCorreo({
    to: asesorValido,
    replyTo: correo,
    subject: `${medico} ${cambio ? 'cambió su demo' : 'agendó su demo'}: ${enTexto(inicio, tz)}`,
    html: baseLayout(`
      ${heading(`${esc(medico)} ${cambio ? 'cambió su demo' : 'agendó su demo'}`)}
      ${filas([['Cuándo', `${enTexto(inicio, tz)} (${nombreZona(inicio, tz)})`], ['Correo', correo], ['Atiende en', inv.medico?.atiende], ['Ciudad', inv.medico?.ciudad], ['Invitación', inv.codigo]])}
      ${link ? btn('Entrar a la videollamada', link) : '<p style="margin:24px 0;font-size:15px;color:#c00;">Google no creó el enlace de la videollamada. Créalo y mándaselo al médico.</p>'}`),
  }).catch(e => console.error('[demo] correo al asesor:', e.message))

  const [ok] = await Promise.all([alMedico, alAsesor])
  return ok
}

async function agendar(db, { o, i, inicio, correo, zona }) {
  const org = db.collection('organizations').doc(o)
  const inv = await leerInvitacion(org, i)
  if ((inv.demo?.veces || 0) >= MAX_VECES) throw new Aviso(429, 'Ya cambió su demo varias veces. Escríbanos y la movemos por usted.')
  const [{ p, embudo, pipelineId }, previa] = await Promise.all([contexto(org, inv), citaVigente(org, inv)])
  const { horarios, tz } = await horariosLibres(db, o, pipelineId)
  const fecha = new Date(inicio)
  if (!horarios.includes(fecha.toISOString())) throw new Aviso(409, 'Ese horario se acaba de ocupar. Elija otro, por favor.')
  const suZona = zonaValida(zona, tz)

  const ref = previa ? org.collection('appointments').doc(previa.id) : org.collection('appointments').doc()
  const veces = (inv.demo?.veces || 0) + 1
  // Dos médicos tocando la misma hora a la vez: entra uno solo.
  await db.runTransaction(async (t) => {
    const actual = (await t.get(inv.ref)).data()
    if ((actual.demo?.veces || 0) !== veces - 1) throw new Aviso(409, 'Su demo ya se estaba agendando. Recargue la página para verla.')
    const cerca = await t.get(org.collection('appointments')
      .where('scheduledAt', '>', Timestamp.fromMillis(fecha.getTime() - 4 * 36e5))
      .where('scheduledAt', '<', Timestamp.fromMillis(fecha.getTime() + DURACION * 60000)))
    const choca = cerca.docs.some(d => d.id !== ref.id && EN_PIE.includes(d.data().status) &&
      d.data().scheduledAt.toMillis() + (d.data().duration || 30) * 60000 > fecha.getTime())
    if (choca) throw new Aviso(409, 'Ese horario se acaba de ocupar. Elija otro, por favor.')
    const datos = { scheduledAt: Timestamp.fromDate(fecha), duration: DURACION, status: 'pending', updatedAt: FieldValue.serverTimestamp() }
    if (previa) t.update(ref, datos)
    else {
      t.set(ref, {
        ...datos, leadId: p?.leadId || '', leadName: inv.medico?.nombre || '', type: 'video', platform: 'meet',
        link: '', location: '', requirements: '', assignedTo: p?.responsable || inv.creadaPor || null,
        notes: `Demo de Flow Hub. La agendó desde su invitación ${inv.codigo || ''}. Correo: ${correo}`,
        invitacionId: i, createdAt: FieldValue.serverTimestamp(),
      })
    }
    t.update(inv.ref, {
      demo: { citaId: ref.id, correo, veces },
      enviada: true, respondio: true,
      ...(actual.respondio ? {} : { respondioEn: FieldValue.serverTimestamp() }),
      'clics.demo': FieldValue.increment(1), ultimoClicEn: FieldValue.serverTimestamp(),
      recorrido: FieldValue.arrayUnion({ e: 'demo', t: Timestamp.now() }),
    })
  })

  // Desde aquí la cita ya existe: lo que falle se anota y no la cancela.
  let link = ''
  try {
    const token = await getAccessToken(db, o)
    const ev = await createEvent(token, {
      title: `Demo Flow Hub · ${inv.medico?.nombre || 'Médico'}`,
      scheduledAt: fecha.toISOString(), duration: DURACION, leadEmail: correo, leadName: inv.medico?.nombre || '',
      notes: 'Demo de Flow Hub', calendarId: await getCalendarId(db, o),
    })
    link = ev.meetLink
    await ref.update({ link, googleEventId: ev.eventId, googleCalendarId: ev.calendarId })
    if (previa?.googleEventId) await deleteEvent(token, previa.googleEventId, previa.googleCalendarId)
  } catch (e) { console.error('[demo] Google Calendar:', e.message) }

  const [correoEnviado] = await Promise.all([
    mandarCorreos({ orgId: o, i, inv, cita: { id: ref.id, inicio: fecha, link, veces }, correo, zona: suZona, tz, cambio: !!previa }),
    llevarAlEmbudo(org, { inv, p, embudo, correo, cuando: enTexto(fecha, tz) })
      .then(l => l && Promise.all([
        ref.update({ leadId: l.id, assignedTo: l.responsable }),
        cerrarPorDemo(db, o, i, l.id).catch(e => console.error('[demo] tareas:', e.message)),
      ]))
      .catch(e => console.error('[demo] embudo:', e.message)),
  ])
  return { cita: { inicio: fecha.toISOString(), link }, correoEnviado }
}

exports.handler = async (event) => {
  try {
    const db = initDb()
    if (event.httpMethod === 'GET') {
      const { o, i } = event.queryStringParameters || {}
      if (!valido(o) || !valido(i)) throw new Aviso(400, 'Enlace inválido')
      const org = db.collection('organizations').doc(o)
      const inv = await leerInvitacion(org, i)
      const [{ pipelineId }, cita] = await Promise.all([contexto(org, inv), citaVigente(org, inv)])
      const { horarios } = await horariosLibres(db, o, pipelineId)
        .catch(e => { console.error('[demo] sin agenda:', e.message); return { horarios: [] } })
      return responder(200, { horarios, cita: cita && { inicio: cita.scheduledAt.toDate().toISOString(), link: cita.link || '' } })
    }
    if (event.httpMethod === 'POST') {
      const b = JSON.parse(event.body || '{}')
      const correo = String(b.correo || '').trim().toLowerCase()
      if (!valido(b.o) || !valido(b.i) || isNaN(new Date(b.inicio))) throw new Aviso(400, 'Elija un horario')
      if (correo.length > 120 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(correo)) throw new Aviso(400, 'Revise su correo')
      return responder(200, await agendar(db, { ...b, correo }))
    }
    return responder(405, { error: 'Método no permitido' })
  } catch (e) {
    if (e instanceof Aviso) return responder(e.codigo, { error: e.message })
    console.error('[demo]', e)
    return responder(500, { error: 'No pudimos agendar. Intente de nuevo, por favor.' })
  }
}
