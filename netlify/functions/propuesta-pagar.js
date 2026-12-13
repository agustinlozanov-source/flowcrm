/* Pagar una propuesta con tarjeta, hasta 12 meses sin intereses.
 *
 *   POST { o, i } → { url } de Stripe Checkout
 *
 * El monto sale de la cuenta de la propuesta a esta hora (lib/propuesta.js):
 * no hay producto ni precio guardado en Stripe. Si el plazo de la oferta ya
 * venció, se cobra el precio normal, que es lo que la página ya muestra.
 *
 * Los meses sin intereses los ofrece Stripe en el pago, con tarjetas de
 * crédito mexicanas participantes. Al pagar, stripe-webhook marca la
 * propuesta como pagada (metadata.propuestaId). */
const Stripe = require('stripe')
const { initDb } = require('./lib/firebase')
const { montos, concepto } = require('./lib/propuesta')

const responder = (statusCode, datos) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(datos),
})
const valido = (s) => /^[A-Za-z0-9_-]{6,64}$/.test(String(s || ''))

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return responder(405, { error: 'Método no permitido' })
  try {
    const { o, i } = JSON.parse(event.body || '{}')
    if (!valido(o) || !valido(i)) return responder(400, { error: 'Enlace inválido' })
    const db = initDb()
    const snap = await db.collection('organizations').doc(o).collection('propuestas').doc(i).get()
    if (!snap.exists || snap.data().archivada) return responder(404, { error: 'Esta propuesta ya no está disponible' })
    const p = snap.data()
    if (p.pago?.estado === 'pagada') return responder(409, { error: 'Esta propuesta ya está pagada' })

    const m = montos(p)
    const c = concepto(p, m)
    const stripe = Stripe(process.env.STRIPE_SECRET_KEY)
    const appUrl = process.env.APP_URL || 'https://flowhubcrm.app'
    const pagina = `${appUrl}/propuesta/${o}/${i}`
    const sesion = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'es',
      payment_method_types: ['card'],
      payment_method_options: { card: { installments: { enabled: true } } },
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'mxn',
          unit_amount: Math.round(m.total * 100),
          product_data: { name: c.nombre, description: c.descripcion },
        },
      }],
      metadata: { propuestaId: i, propuestaOrg: o, codigo: p.codigo, subtotal: String(m.subtotal), iva: String(m.iva) },
      payment_intent_data: { description: `${c.nombre} · ${p.medico?.trato || p.medico?.nombre || ''}`.trim(), metadata: { propuestaId: i, propuestaOrg: o } },
      success_url: `${pagina}?pago=listo`,
      cancel_url: pagina,
    })
    // Cada sesión guarda su cuenta: si abre el pago dos veces, una en plazo y
    // otra fuera, se factura la que de verdad pagó.
    await snap.ref.update({ 'pago.ultimaSesion': sesion.id, [`pago.sesiones.${sesion.id}`]: { cuenta: m, en: Date.now() } })
    return responder(200, { url: sesion.url })
  } catch (e) {
    console.error('[propuesta-pagar]', e)
    return responder(500, { error: 'No se pudo abrir el pago. Intente de nuevo o pague por transferencia.' })
  }
}
