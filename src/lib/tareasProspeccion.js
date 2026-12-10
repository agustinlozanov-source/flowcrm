/* Las tareas que la prospección deja en Actividad.
 *
 * Siguen la cadencia de la prueba de entrega (ver pasoDeEntrega en
 * invitacion.js): seguimiento por WhatsApp al segundo día hábil y llamada al
 * quinto. «Llámale ya» adelanta la llamada a hoy. Viven en el lead del médico,
 * que existe desde que su invitación se marca como enviada, así que en
 * Actividad, en la tarjeta y en el Scorecard se ven como cualquier otra.
 *
 * Cada una lleva un id fijo por invitación: ni dos clics ni dos personas la
 * duplican, y quien la quiere cerrar sabe dónde buscarla.
 *
 * Aquí no hay Firebase: lo usan la app y las funciones de Netlify.
 */

export const ORIGEN = 'prospeccion'

export const idTarea = (invId, motivo) => `inv_${invId}_${motivo}`

export const TAREAS = {
  seguimiento: { tipo: 'whatsapp', dias: 2, resumen: 'Toca seguimiento: mandarle de nuevo su invitación' },
  llamada: { tipo: 'llamada', dias: 5, resumen: 'Toca llamar: no ha respondido su invitación' },
  interes: { tipo: 'llamada', resumen: 'Llámale ya: mostró interés en su invitación' },
}

/** Las que la cadencia pone sola al enviar. */
export const DE_ENVIO = ['seguimiento', 'llamada']

/** El día hábil número `dias` después de `desde`, a las 10 de la mañana. */
export function enDiasHabiles(dias, desde = new Date()) {
  const d = new Date(desde)
  let n = 0
  while (n < dias) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) n++
  }
  d.setHours(10, 0, 0, 0)
  return d
}

const diez = (t) => String(t || '').replace(/\D/g, '').slice(-10)

/** A qué número marcarle o escribirle. Primero uno que ya se confirmó como
 *  celular; si no hay, el personal que tengamos, mientras no se sepa que es
 *  fijo. El otro va aparte como «consultorio», porque en un fijo casi siempre
 *  contesta la asistente. */
export function numerosDe(p) {
  if (!p) return { celular: '', consultorio: '' }
  const tipo = (n) => p.lineas?.[diez(n)]?.tipo
  const todos = [p.whatsapp, p.telefono, p.telefonoClinica].filter(Boolean)
  const celular = todos.find(n => tipo(n) === 'mobile')
    || [p.whatsapp, p.telefono].find(n => n && tipo(n) !== 'landline' && tipo(n) !== 'toll-free') || ''
  const consultorio = todos.find(n => diez(n) !== diez(celular) && (n === p.telefonoClinica || tipo(n) === 'landline')) || ''
  return { celular, consultorio }
}
