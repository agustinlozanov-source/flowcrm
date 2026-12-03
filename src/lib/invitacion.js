/* La invitación personalizada que se le manda a un médico prospecto.
 *
 * Una sola pieza en tres formatos: la página web (con botones que se pueden
 * apretar y que cuentan visitas), el PDF (la misma página impresa) y el
 * mensaje de WhatsApp que el asesor copia y manda con el enlace.
 *
 * El gancho es lo que enamora: una observación concreta de SU consultorio,
 * no una lista de funciones. Al principio se sugiere por reglas, con lo que
 * se encontró al investigarlo; cuando haya suficientes enviadas, se sugiere el
 * que más respuestas ha tenido en esa especialidad.
 *
 * El precio es opcional siempre: la invitación sirve de apertura y, cuando el
 * médico ya pidió algo concreto, también de cotización.
 */
import { nombreEspecialidad } from './prospeccion.js'

/* Lo que se puede encontrar al investigar un consultorio. Cada hallazgo
 * habilita un gancho. */
export const HALLAZGOS = [
  { id: 'sin_agenda', texto: 'No tiene agenda en línea: solo se agenda llamando' },
  { id: 'respuesta_lenta', texto: 'Tarda en contestar mensajes o no contesta' },
  { id: 'sin_seguimiento', texto: 'Hace valoraciones o cirugías y no se ve seguimiento a quien no regresa' },
  { id: 'resenas', texto: 'Pocas reseñas, o reseñas sin respuesta' },
  { id: 'redes_quietas', texto: 'Sus redes llevan meses sin publicar' },
  { id: 'pacientes_fuera', texto: 'Recibe pacientes de otras ciudades o del otro lado de la frontera' },
]

/* Los ganchos. `titulo` va grande en la invitación; `texto` lo explica en dos
 * o tres líneas; `corto` es la primera frase del mensaje de WhatsApp. Las
 * variables entre llaves salen de la ficha. */
export const GANCHOS = [
  {
    id: 'sin_agenda',
    titulo: 'Sus pacientes solo pueden agendar cuando su consultorio está abierto',
    texto: 'Revisamos cómo se agenda una cita con usted: hoy es por teléfono y en horario de consultorio. Quien le escribe de noche o en fin de semana termina agendando donde le contestan primero.',
    corto: 'revisé cómo se agenda una cita en su consultorio y hoy solo es por teléfono, en horario de atención',
  },
  {
    id: 'respuesta_lenta',
    titulo: 'Cada mensaje sin respuesta es un paciente que agenda con alguien más',
    texto: 'Le escribimos a su consultorio como lo haría un paciente. La respuesta tardó más de lo que un paciente con prisa está dispuesto a esperar. En {especialidad}, la mayoría escribe a dos o tres consultorios a la vez.',
    corto: 'le escribí a su consultorio como paciente y la respuesta tardó más de lo que espera alguien con prisa',
  },
  {
    id: 'sin_seguimiento',
    titulo: 'El paciente que ya lo eligió y no regresó vale más que uno nuevo',
    texto: 'En {especialidad}, buena parte de los pacientes que van a valoración no vuelven por su tratamiento. Nadie los llama, y cada uno ya pagó la confianza de su primera consulta.',
    corto: 'en {especialidad} muchos pacientes van a valoración y no regresan por su tratamiento, y casi nadie les da seguimiento',
  },
  {
    id: 'resenas',
    titulo: 'Su reputación hoy se decide antes de que el paciente le escriba',
    texto: 'Antes de agendar, el paciente compara reseñas. Su perfil tiene menos de las que su experiencia merece, y las que hay no tienen respuesta.',
    corto: 'revisé sus reseñas y su perfil muestra menos de lo que su trayectoria merece',
  },
  {
    id: 'redes_quietas',
    titulo: 'Sus pacientes lo buscan en redes y encuentran silencio',
    texto: 'Sus redes llevan tiempo sin publicar. Un paciente que duda entre dos especialistas se queda con el que ve activo y cercano.',
    corto: 'vi que sus redes llevan tiempo sin publicar, y es justo donde sus pacientes lo comparan',
  },
  {
    id: 'pacientes_fuera',
    titulo: 'Sus pacientes vienen de lejos y la decisión se toma por mensaje',
    texto: 'Atiende pacientes que viajan para verlo. Ellos deciden por WhatsApp, a cualquier hora, y eligen al consultorio que les resuelve la duda y la cita en la misma conversación.',
    corto: 'atiende pacientes que viajan para verlo, y ellos deciden por mensaje y a cualquier hora',
  },
  {
    id: 'alto_volumen',
    titulo: 'Con su volumen, un punto de mejora vale una consulta diaria',
    texto: 'Un consultorio de su tamaño pierde pacientes en pasos que nadie mide: el mensaje sin respuesta, la cita que no se confirma, el paciente que no regresa. Recuperar una parte pequeña de eso se nota cada mes.',
    corto: 'un consultorio de su tamaño pierde pacientes en pasos que nadie mide, y recuperar una parte se nota cada mes',
  },
]

const llenar = (t, p) => String(t || '')
  .replace(/\{especialidad\}/g, (p?.especialidadNombre || nombreEspecialidad(p?.especialidad)).toLowerCase())
  .replace(/\{ciudad\}/g, p?.ciudad || 'su ciudad')

export function gancho(id, p) {
  const g = GANCHOS.find(x => x.id === id) || GANCHOS[0]
  return { id: g.id, titulo: llenar(g.titulo, p), texto: llenar(g.texto, p), corto: llenar(g.corto, p) }
}

/* El gancho sugerido.
 *
 * Si hay estadística suficiente (diez enviadas o más con ese gancho en esa
 * especialidad), gana el que más respuestas tiene. Si no, se elige por lo que
 * se encontró al investigarlo; y si no se marcó nada, por lo que se puede
 * deducir de la ficha. */
export function sugerirGancho(p, hallazgos = [], stats = []) {
  const deEsta = stats.filter(s => s.especialidad === p?.especialidad && s.enviadas >= 10)
  if (deEsta.length) {
    const mejor = [...deEsta].sort((a, b) => b.respondieron / b.enviadas - a.respondieron / a.enviadas)[0]
    return { id: mejor.gancho, por: `es el que más respuestas tiene en ${(p.especialidadNombre || nombreEspecialidad(p.especialidad)).toLowerCase()} (${Math.round(mejor.respondieron / mejor.enviadas * 100)}% de ${mejor.enviadas})` }
  }
  const orden = ['respuesta_lenta', 'sin_agenda', 'sin_seguimiento', 'pacientes_fuera', 'resenas', 'redes_quietas']
  const encontrado = orden.find(h => hallazgos.includes(h))
  if (encontrado) return { id: encontrado, por: 'sale de lo que se encontró al investigarlo' }
  if (!p?.sitio) return { id: 'sin_agenda', por: 'no tiene sitio con agenda registrado en su ficha' }
  if (['oftalmologia', 'estetica', 'ginecologia'].includes(p?.especialidad)) return { id: 'sin_seguimiento', por: 'su especialidad vive de valoraciones que se vuelven tratamiento' }
  if (Number(p?.ingresoMensual) >= 3_000_000) return { id: 'alto_volumen', por: 'su ingreso estimado es alto' }
  return { id: 'respuesta_lenta', por: 'es el que aplica a casi todos los consultorios' }
}

/* La oportunidad, sin cifras del médico.
 *
 * Su ingreso estimado es un dato interno: sirve para saber si es candidato y
 * nunca va en la invitación. Mostrárselo sería una irresponsabilidad. Lo que
 * se le enseña es lo que tiene por delante, en términos prudentes: muchos
 * médicos consolidados no tienen un problema de agenda; lo que les falta es
 * predictibilidad y un origen de pacientes que se pueda medir. */
export const OPORTUNIDAD_BASE = 'Asumimos que, con un origen de pacientes que se pueda medir y seguimiento a cada uno, su práctica puede crecer entre 20 y 30% de forma sostenida. Y, sobre todo, ganar predictibilidad: saber cada semana cuántos pacientes vienen, de dónde y cuáles están por decidir.'

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
/** El código que viaja en el botón de WhatsApp: cuando el médico escribe, el
 *  mensaje trae la invitación de la que salió. */
export function nuevoCodigo() {
  let c = ''
  for (let i = 0; i < 5; i++) c += ALFABETO[Math.floor(Math.random() * ALFABETO.length)]
  return `INV-${c}`
}

export const soloDigitos = (t) => String(t || '').replace(/\D/g, '')
export const waLink = (numero, texto) => `https://wa.me/${soloDigitos(numero)}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`

/** El saludo: «Dr. Pérez» o «Dra. Pérez» si el nombre lo trae; si no, el
 *  nombre completo. */
export function trato(nombre, tratamiento) {
  const n = String(nombre || '').trim()
  if (tratamiento && !/^dra?\.?\s/i.test(n)) {
    const partes = n.split(/\s+/)
    const apellido = partes.length >= 3 ? partes[partes.length - 2] : partes[partes.length - 1]
    return `${tratamiento} ${apellido}`
  }
  const m = n.match(/^(dra?\.?)\s+(.+)$/i)
  if (!m) return n
  const partes = m[2].split(/\s+/)
  const apellido = partes.length >= 3 ? partes[partes.length - 2] : partes[partes.length - 1]
  return `${/^dra/i.test(m[1]) ? 'Dra.' : 'Dr.'} ${apellido}`
}

/** El mensaje de WhatsApp que acompaña al enlace o al PDF. Corto, con el
 *  gancho en la primera línea y la firma completa al pie. */
export function mensajeWhatsApp(inv, enlace) {
  const a = inv.asesor || {}
  const firma = [
    a.nombre,
    [a.puesto, 'Flow Hub'].filter(Boolean).join(' · '),
    [a.correo, a.whatsapp].filter(Boolean).join(' · '),
    a.linkedin,
  ].filter(Boolean).join('\n')
  return [
    `${trato(inv.medico?.nombre, inv.medico?.tratamiento) || 'Doctor'}, buen día. Soy ${a.nombre || 'parte del equipo'} de Flow Hub.`,
    '',
    `Le escribo porque ${inv.gancho?.corto || 'preparé algo puntual para su consultorio'}.`,
    '',
    `Le preparé un diagnóstico breve de su consultorio${inv.cotizacion?.incluir ? ' con una propuesta' : ''}: ${enlace}`,
    '',
    'Si le hace sentido, en 30 minutos le muestro cómo funcionaría con sus propios pacientes. Puede agendarlo desde ahí mismo.',
    '',
    firma,
  ].join('\n')
}

/* La prueba. Habla de la industria médica en general y nunca nombra a un
 * cliente: los casos con nombre se cuentan en la conversación, cuando alguien
 * pregunta y el cliente ya lo autorizó. Es un texto editable en cada
 * invitación; esto es solo de dónde parte. */
export const PRUEBA_BASE = 'En consultorios y clínicas de especialidad, una campaña de menos de $5,000 pesos generó un embudo de casi $1,000,000 en oportunidades directas e indirectas. Y cuando el equipo empezó a dar seguimiento con los datos de cada semana, destrabó más cirugías y más ingresos sin gastar un peso más en anuncios.'

export const PROPUESTA_BASE = 'Un motor comercial para su consultorio: que cada paciente que le escribe reciba respuesta y cita a cualquier hora, que quien fue a valoración y no regresó tenga seguimiento, y que cada semana usted sepa en qué paso se le van los pacientes. Lo instalamos, lo entrenamos con su forma de atender y capacitamos a su equipo para operarlo.'

export const PILARES = [
  { titulo: 'Tecnología', texto: 'Un asistente que contesta, califica y agenda en WhatsApp e Instagram, conectado a su agenda.' },
  { titulo: 'Consultoría', texto: 'Diagnóstico de su proceso y un tablero semanal que dice qué paciente rescatar primero.' },
  { titulo: 'Educación', texto: 'Su equipo aprende a convertir: qué decir, cuándo dar seguimiento y cómo cerrar.' },
]
