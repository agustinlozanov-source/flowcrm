/* La prueba de WhatsApp: se le escribe al consultorio como paciente y se mide
 * cómo atiende. El rate dice si el médico puede pagar; esto dice si nos
 * necesita. Van separados a propósito: sumados, uno sin presencia que contesta
 * mal sale igual que uno excelente que contesta bien.
 *
 * Los puntos son los del proceso del equipo (40 en total), llevados a 100.
 * En la ficha: atencion = { enviadaEn, contestaronEn, sinRespuesta, quien, faltas }
 */
export const MENSAJE_PRUEBA = 'Hola, buen día. ¿Me podrían compartir información sobre el costo de la consulta y qué disponibilidad tienen para agendar?'

export const QUIEN_CONTESTO = [
  { id: 'humana', nombre: 'Una persona', puntos: 5 },
  { id: 'basica', nombre: 'Mensaje automático', puntos: 3 },
  { id: 'mixta', nombre: 'Automático y persona', puntos: 2 },
  { id: 'ia', nombre: 'Asistente que resuelve', puntos: 0 },
]
export const FALTAS = [
  { id: 'dudas', nombre: 'No respondió todo' },
  { id: 'informacion', nombre: 'Dio poca información' },
  { id: 'horarios', nombre: 'No ofreció horarios' },
  { id: 'agendar', nombre: 'No invitó a agendar' },
  { id: 'seguimiento', nombre: 'No dio seguimiento en 24 horas' },
]
const DIA = 24 * 60
const porTiempo = (m) => (m < 5 ? 0 : m <= 30 ? 5 : m <= 60 ? 10 : m <= 180 ? 15 : m <= DIA ? 18 : 20)

const cuantas = (n, una, varias) => (n === 1 ? una : `${n} ${varias}`)
export function duracion(m) {
  if (m < 1) return 'menos de un minuto'
  if (m < 60) return cuantas(Math.floor(m), 'un minuto', 'minutos')
  if (m < DIA) return cuantas(Math.floor(m / 60), 'una hora', 'horas')
  return cuantas(Math.floor(m / DIA), 'un día', 'días')
}

/** null si no se ha hecho. `estado`: esperando | por_confirmar (ya pasaron 24
 *  horas y nadie ha dicho si contestaron) | contesto | sin_respuesta.
 *  `puntos` (0 a 100, más alto nos necesita más) solo cuando ya se sabe. */
export function atencionDe(p, ahora = Date.now()) {
  const a = p?.atencion
  if (!a?.enviadaEn) return null
  if (a.sinRespuesta) return { estado: 'sin_respuesta', puntos: 100, lenta: true, hecho: 'pasaron más de 24 horas sin respuesta' }
  const minutos = Math.max(0, ((a.contestaronEn || ahora) - a.enviadaEn) / 60000)
  if (!a.contestaronEn) return { estado: minutos < DIA ? 'esperando' : 'por_confirmar', minutos, puntos: null }
  const quien = QUIEN_CONTESTO.find(q => q.id === a.quien)
  return {
    estado: 'contesto', minutos, lenta: minutos > 30,
    hecho: `la respuesta llegó ${duracion(minutos)} después`,
    puntos: quien ? Math.round((porTiempo(minutos) + quien.puntos + (a.faltas || []).length * 3) / 40 * 100) : null,
  }
}

export const nivelNecesidad = (puntos) => (puntos >= 60 ? 'Nos necesita mucho' : puntos >= 35 ? 'Nos necesita' : 'Atiende bien')
