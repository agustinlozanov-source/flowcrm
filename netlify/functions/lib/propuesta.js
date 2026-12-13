/* La cuenta de una propuesta de cierre, del lado del servidor.
 *
 * La propuesta guarda una foto de lo que se armó en la demo: el arranque, los
 * extras de la oferta vigente con su precio para ese arranque, el plan y las
 * fechas. El cobro sale de esta cuenta, nunca de un producto de Stripe: así
 * caben los extras, los descuentos y lo que se negocie, y lo que se cobra es
 * siempre lo que el médico vio.
 *
 * Los extras dependen de la hora:
 *   cuando 'plazo' → aplica hasta `vence` (72 h desde la demo)
 *   cuando 'hoy'   → aplica hasta `venceHoy` (el fin del día de la demo)
 * Pasada su fecha, el extra se cobra a su valor normal. */
const IVA = 0.16
const r2 = (n) => Math.round(n * 100) / 100

const ms = (t) => (t?.toMillis ? t.toMillis() : Number(t) || 0)

function montos(p, ahora = Date.now()) {
  const vence = ms(p.vence)
  const venceHoy = ms(p.venceHoy) || vence
  const aplica = (e) => ahora < (e.cuando === 'hoy' ? venceHoy : vence)
  const arranque = p.arranque || {}
  const extras = (p.extras || []).map(e => {
    const vigente = aplica(e)
    return { ...e, vigente, paga: vigente ? Number(e.precio) : Number(e.valor) }
  })
  const valor = Number(arranque.precio) + extras.reduce((s, e) => s + Number(e.valor), 0)
  const subtotal = Number(arranque.precio) + extras.reduce((s, e) => s + e.paga, 0)
  const iva = r2(subtotal * IVA)
  return {
    extras,
    valor,
    subtotal,
    ahorro: valor - subtotal,
    iva,
    total: r2(subtotal + iva),
    vigente: ahora < vence,
  }
}

/** Lo que se le cobra en Stripe: un solo cargo con el total de la cuenta. */
function concepto(p, m) {
  const partes = [p.arranque?.nombre, ...m.extras.map(e => e.paga === 0 ? `${e.nombre} (incluida)` : e.nombre)]
  return {
    nombre: `Arranque con Flow Hub · ${p.codigo}`,
    descripcion: `${partes.filter(Boolean).join(' + ')}. IVA incluido.`,
  }
}

module.exports = { montos, concepto, IVA }
