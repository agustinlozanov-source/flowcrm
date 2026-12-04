/* Qué tanto interés muestra un médico, según lo que hace en su invitación.
 *
 * Cada acción distinta suma una sola vez: tocar diez veces el mismo botón no
 * lo vuelve más interesado. Los puntos son un punto de partida razonado, sin
 * datos detrás todavía; cuando haya suficientes respuestas se ajustan aquí.
 */
export const EVENTOS = {
  vista: { texto: 'Abrió la invitación', puntos: 10 },
  volvio: { texto: 'Volvió a abrirla otro rato', puntos: 10 },
  leyo: { texto: 'Llegó hasta el final', puntos: 10 },
  ventaja: { texto: 'Tocó una ventaja', puntos: 10 },
  sitio: { texto: 'Entró a conocer más de Flow Hub', puntos: 10 },
  linkedin: { texto: 'Vio el LinkedIn de quien la mandó', puntos: 10 },
  correo: { texto: 'Tocó el correo', puntos: 15 },
  video: { texto: 'Vio el video de cómo funciona', puntos: 15 },
  institucional: { texto: 'Vio el video de la empresa', puntos: 15 },
  asesor: { texto: 'Tocó «Hablar con una persona»', puntos: 50 },
  agente: { texto: 'Tocó «Agendar mi demo»', puntos: 60 },
  demo: { texto: 'Agendó su demo', puntos: 100 },
}

const MEDIA_HORA = 30 * 60 * 1000
const hora = (x) => x?.t?.toMillis?.() || 0

export function interesDe(inv) {
  if (!inv) return null
  const hechos = new Set(Object.entries(inv.clics || {}).filter(([, n]) => n > 0).map(([k]) => k))
  if (inv.vistas > 0) hechos.add('vista')
  const vistas = (inv.recorrido || []).filter(x => x.e === 'vista').map(hora)
  if (vistas.some((t, i) => i > 0 && t - vistas[i - 1] > MEDIA_HORA)) hechos.add('volvio')
  const puntos = Math.min(100, [...hechos].reduce((s, e) => s + (EVENTOS[e]?.puntos || 0), 0))
  const nivel = hechos.has('demo') ? 'agendo' : puntos >= 60 ? 'caliente' : puntos >= 30 ? 'interesado' : puntos > 0 ? 'abierta' : 'sin_abrir'
  return { puntos, nivel, hechos: Object.keys(EVENTOS).filter(e => hechos.has(e)) }
}

export const NIVELES = {
  agendo: { texto: 'Agendó su demo', clase: 'bg-green-50 text-green-700 border-green-200' },
  caliente: { texto: 'Llámale ya', clase: 'bg-red-50 text-red-700 border-red-200' },
  interesado: { texto: 'Interesado', clase: 'bg-amber-50 text-amber-800 border-amber-200' },
  abierta: { texto: 'La abrió', clase: 'bg-blue-50 text-blue-700 border-blue-200' },
  sin_abrir: { texto: 'Sin abrir', clase: 'bg-surface-2 text-tertiary border-border' },
}
