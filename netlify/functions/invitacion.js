/* La invitación pública que abre el médico.
 *
 * La invitación vive dentro de la organización
 * (organizations/{orgId}/invitaciones/{id}), donde solo entra el equipo. El
 * médico no tiene sesión, así que la página pública la pide por aquí: con el
 * id, que es largo y aleatorio, y solo recibe lo que la invitación muestra.
 *
 * También cuenta: cuántas veces la abrió y qué botón apretó. Eso es la
 * estadística con la que después se decide qué gancho funciona mejor.
 *
 *   GET  ?o=<orgId>&i=<id>                 → la invitación
 *   POST { o, i, evento, detalle? }        → la cuenta (ver src/lib/interes.js)
 */
const admin = require('firebase-admin')
const { initDb } = require('./lib/firebase')
const { llamaleYa } = require('./lib/tareasProspeccion')

const responder = (statusCode, datos) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(datos),
})

const valido = (s) => /^[A-Za-z0-9_-]{6,64}$/.test(String(s || ''))

// Solo lo que se pinta. Ni notas internas, ni quién la creó, ni los conteos.
const PUBLICO = ['codigo', 'fecha', 'medico', 'gancho', 'google', 'costo', 'propuesta', 'prueba', 'cotizacion', 'ctas', 'asesor', 'video']

const EVENTOS = ['vista', 'leyo', 'ventaja', 'sitio', 'linkedin', 'correo', 'video', 'institucional', 'asesor', 'agente']
// El paso a paso se corta aquí: la página es pública y el documento no puede
// crecer sin límite. Los conteos siguen.
const MAX_RECORRIDO = 200

exports.handler = async (event) => {
  try {
    const db = initDb()
    if (event.httpMethod === 'GET') {
      const { o, i } = event.queryStringParameters || {}
      if (!valido(o) || !valido(i)) return responder(400, { error: 'Enlace inválido' })
      const snap = await db.collection('organizations').doc(o).collection('invitaciones').doc(i).get()
      if (!snap.exists || snap.data().archivada) return responder(404, { error: 'Esta invitación ya no está disponible' })
      const d = snap.data()
      // Las primeras invitaciones llevaban el ingreso estimado del médico en
      // este texto. Es un dato interno y nunca debe llegarle.
      if (/ingreso estimado/i.test(d.costo || '')) d.costo = null
      // Y la primera versión de la prueba decía más de lo que pasó.
      if (/sin gastar un peso más en anuncios/i.test(d.prueba || '')) d.prueba = null
      // De Google, solo los puntos que el equipo eligió mostrar.
      d.google = d.google?.incluir ? { incluir: true, fecha: d.google.fecha || '', puntos: (d.google.puntos || []).filter(x => x.usar).map(x => ({ texto: String(x.texto || ''), tipo: x.tipo, usar: true })) } : null
      return responder(200, Object.fromEntries(PUBLICO.map(k => [k, d[k] ?? null])))
    }

    if (event.httpMethod === 'POST') {
      const { o, i, evento, detalle } = JSON.parse(event.body || '{}')
      if (!valido(o) || !valido(i) || !EVENTOS.includes(evento)) return responder(400, { error: 'Evento inválido' })
      const ref = db.collection('organizations').doc(o).collection('invitaciones').doc(i)
      const snap = await ref.get()
      if (!snap.exists) return responder(404, { error: 'No existe' })
      const ahora = admin.firestore.FieldValue.serverTimestamp()
      const cambio = evento === 'vista'
        ? { vistas: admin.firestore.FieldValue.increment(1), ultimaVistaEn: ahora, ...(snap.data().primeraVistaEn ? {} : { primeraVistaEn: ahora }) }
        : { [`clics.${evento}`]: admin.firestore.FieldValue.increment(1), ultimoClicEn: ahora }
      if ((snap.data().recorrido || []).length < MAX_RECORRIDO) {
        const d = /^[a-z_]{1,30}$/.test(String(detalle || '')) ? { d: detalle } : {}
        cambio.recorrido = admin.firestore.FieldValue.arrayUnion({ e: evento, ...d, t: admin.firestore.Timestamp.now() })
      }
      await ref.update(cambio)
      // Si con esto llegó a «Llámale ya», su llamada aparece hoy en Actividad.
      await llamaleYa(db, o, ref).catch(e => console.error('[invitacion] llámale ya:', e.message))
      return responder(200, { ok: true })
    }

    return responder(405, { error: 'Método no permitido' })
  } catch (e) {
    console.error('[invitacion]', e)
    return responder(500, { error: 'No se pudo abrir la invitación' })
  }
}
