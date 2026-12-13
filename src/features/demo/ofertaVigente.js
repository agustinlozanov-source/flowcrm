/* La oferta vigente: lo que se suma a la oferta natural (arranque y
 * mensualidad) por un tiempo, para que el médico decida.
 *
 * Es una lista interna que cambia según el momento. Cada extra dice cuánto
 * vale normalmente, cuánto cuesta con cada arranque y hasta cuándo aplica:
 *   cuando: 'hoy'  → solo si decide en la llamada
 *   cuando: 'plazo' → si decide dentro de las horas de VIGENCIA_HORAS
 * Pasado el plazo, cada extra se cobra a su valor normal.
 *
 * Quien presenta puede quitar un extra para un médico en particular. Para
 * agregar uno nuevo, se agrega aquí. Precios en pesos, + IVA, como los
 * arranques. */
import { ARRANQUES } from './secuencia'

export const VIGENCIA_HORAS = 72

export const EXTRAS = [
  {
    id: 'web',
    nombre: 'Página web completa',
    de: 'Oh My Site!, empresa hermana de Flow Hub',
    incluye: 'Diseño a la medida, formularios conectados a su Inbox, indexada en Google, píxel de Meta, dominio y hosting el primer año',
    valor: 7990,
    precio: { consultoria: 0, implementacion: 3995 },
    cuando: 'plazo',
    dice: 'Además de su sistema, armamos su página web completa: diseño a la medida, indexada en Google, con el píxel de Meta, y con sus formularios conectados al Inbox, para que cada paciente que escribe ahí entre al mismo seguimiento. La hace Oh My Site, una empresa hermana de Flow Hub, y su precio público es de $7,990. Con la Consultoría va incluida. Con la Implementación, a mitad de precio.',
  },
]

/** Los extras que van en la propuesta de este médico. */
export const extrasActivos = (r = {}) => EXTRAS.filter(e => !(r.sinExtras || []).includes(e.id))

/** El vencimiento: 72 horas desde ahora, redondeado a la siguiente media hora
 *  para que se lea limpio («martes 15 de diciembre, 7:00 p. m.»). */
export function venceDesde(ahora = Date.now()) {
  const d = new Date(ahora + VIGENCIA_HORAS * 3600e3)
  d.setSeconds(0, 0)
  const m = d.getMinutes()
  if (m > 0 && m <= 30) d.setMinutes(30)
  else if (m > 30) d.setHours(d.getHours() + 1, 0)
  return d.getTime()
}

export function venceLargo(ms) {
  if (!ms) return '[fecha]'
  const d = new Date(ms)
  const dia = d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  const hora = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
  return `${dia}, ${hora}`
}

/** «mié 16 dic, 11:00 a. m.»: para los renglones chicos. */
export function venceCorto(ms) {
  if (!ms) return '[fecha]'
  const d = new Date(ms)
  const dia = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '')
  return `${dia}, ${d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}`
}

/** La cuenta de la propuesta, por tramo de decisión.
 *
 * Devuelve el arranque, los renglones de extras y los tramos que aplican:
 * «hoy» solo aparece si hay algún extra que dependa de decidir en la llamada.
 * En cada tramo: lo que paga, lo que vale todo a precio normal y lo que se
 * ahorra. La mensualidad va aparte: no cambia con la oferta. */
export function cuenta(r = {}) {
  const arranque = ARRANQUES.find(a => a.id === r.arranque) || ARRANQUES[0]
  const extras = extrasActivos(r)
  const aplica = (e, tramo) => tramo === 'hoy' || (tramo === 'plazo' && e.cuando === 'plazo')
  const tramos = [
    ...(extras.some(e => e.cuando === 'hoy') ? ['hoy'] : []),
    'plazo',
    'despues',
  ].map(id => {
    const renglones = extras.map(e => ({ ...e, paga: aplica(e, id) ? (e.precio[arranque.id] ?? e.valor) : e.valor, aplica: aplica(e, id) }))
    const valor = arranque.precio + extras.reduce((s, e) => s + e.valor, 0)
    const paga = arranque.precio + renglones.reduce((s, e) => s + e.paga, 0)
    return { id, renglones, valor, paga, ahorra: valor - paga }
  })
  return { arranque, extras, tramos }
}
