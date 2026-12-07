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
import { atencionDe } from './atencion.js'
import { nombreEspecialidad, perfilDe } from './prospeccion.js'

/* Lo que se puede encontrar al investigar un consultorio. Cada hallazgo
 * habilita un gancho. */
export const HALLAZGOS = [
  { id: 'sin_agenda', texto: 'No tiene agenda en línea: solo se agenda llamando' },
  { id: 'respuesta_lenta', texto: 'Le escribimos como paciente y tardó en contestar, o no contestó' },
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
    texto: 'Revisamos cómo se agenda una cita con usted: hoy es por teléfono y en horario de consultorio. Quien decide de noche o en fin de semana puede terminar agendando donde sí le contestan.',
    corto: 'revisé cómo se agenda una cita en su consultorio y hoy solo es por teléfono, en horario de atención',
  },
  {
    id: 'respuesta_lenta',
    titulo: 'Un mensaje sin respuesta puede ser un paciente que agenda con alguien más',
    texto: 'Le escribimos a su consultorio como lo haría un paciente. La respuesta tardó más de lo que un paciente con prisa está dispuesto a esperar.',
    corto: 'le escribí a su consultorio como paciente y la respuesta tardó más de lo que espera alguien con prisa',
  },
  {
    id: 'sin_seguimiento',
    titulo: 'El paciente que vino a valoración y no regresó todavía puede volver',
    texto: 'Quien ya fue a valoración confió en usted una vez y conoce su consultorio. ¿Cuántos de los suyos quedaron pendientes este año, y quién les da seguimiento?',
    corto: 'en {especialidad}, el paciente que fue a valoración y no regresó todavía puede volver si alguien le da seguimiento',
  },
  {
    id: 'resenas',
    titulo: 'Su reputación hoy se decide antes de que el paciente le escriba',
    texto: 'Antes de agendar, el paciente compara reseñas. Su perfil muestra menos de lo que su trayectoria respalda.',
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
    id: 'llenar_agenda',
    titulo: 'Hoy alguien busca en {ciudad} a un especialista como usted',
    texto: 'Compara opciones, escribe a varios consultorios y agenda donde le contestan primero. Con respuesta y seguimiento a cada persona, los espacios libres de una agenda se pueden llenar.',
    corto: 'cada día hay pacientes en {ciudad} que escriben a varios consultorios y agendan donde les contestan primero',
  },
  {
    id: 'alto_volumen',
    titulo: 'Con la agenda llena también se pierden pacientes',
    texto: 'Pasa en pasos que casi nunca se miden: el mensaje sin respuesta, la cita que no se confirma, el paciente que no regresa. ¿Sabe cuántos fueron el mes pasado?',
    corto: 'con la agenda llena también se pierden pacientes, en pasos que casi nunca se miden',
  },
  {
    id: 'predictibilidad',
    titulo: '¿Puede saber hoy cuántos pacientes tendrá el próximo mes?',
    texto: 'Una agenda llena da tranquilidad. Saber de dónde viene cada paciente, y cuáles están por decidir, permite planear.',
    corto: 'ayudamos a médicos consolidados a saber de dónde viene cada paciente y cuáles están por decidir',
  },
]

/* Los ganchos que dicen algo concreto de SU consultorio. Solo se sugieren si
 * alguien lo comprobó y marcó el hallazgo: un médico que lee algo falso sobre
 * su propio consultorio deja de leer. */
const AFIRMAN = ['sin_agenda', 'respuesta_lenta', 'resenas', 'redes_quietas', 'pacientes_fuera']
export const afirmaAlgo = (id) => AFIRMAN.includes(id)

const llenar = (t, p) => String(t || '')
  .replace(/\{especialidad\}/g, (p?.especialidadNombre || nombreEspecialidad(p?.especialidad)).toLowerCase())
  .replace(/\{ciudad\}/g, p?.ciudad || 'su ciudad')

export function gancho(id, p) {
  let g = GANCHOS.find(x => x.id === id) || GANCHOS[0]
  // Con la prueba de WhatsApp hecha, se dice lo que de verdad pasó.
  const a = g.id === 'respuesta_lenta' && atencionDe(p)
  if (a?.lenta) {
    g = {
      ...g,
      texto: `Le escribimos a su consultorio como lo haría un paciente y ${a.hecho}. Quien tiene prisa escribe a varios y agenda donde le contestan primero.`,
      corto: `le escribí a su consultorio como paciente y ${a.hecho}`,
    }
  }
  return { id: g.id, titulo: llenar(g.titulo, p), texto: llenar(g.texto, p), corto: llenar(g.corto, p) }
}

/** Lo que la ficha ya comprobó y no hay que volver a marcar. */
export const hallazgosDe = (p) => (atencionDe(p)?.lenta ? ['respuesta_lenta'] : [])

/* El gancho sugerido.
 *
 * Si hay estadística suficiente (diez enviadas o más con ese gancho en esa
 * especialidad), gana el que más respuestas tiene. Si no, se elige por lo que
 * se encontró al investigarlo; si no se marcó nada, por su perfil (llenar agenda
 * o crecer), con uno que no afirme nada de su consultorio. */
export function sugerirGancho(p, hallazgos = [], stats = []) {
  const deEsta = stats.filter(s => s.especialidad === p?.especialidad && s.enviadas >= 10 && (!afirmaAlgo(s.gancho) || hallazgos.includes(s.gancho)))
  if (deEsta.length) {
    const mejor = [...deEsta].sort((a, b) => b.respondieron / b.enviadas - a.respondieron / a.enviadas)[0]
    return { id: mejor.gancho, por: `es el que más respuestas tiene en ${(p.especialidadNombre || nombreEspecialidad(p.especialidad)).toLowerCase()} (${Math.round(mejor.respondieron / mejor.enviadas * 100)}% de ${mejor.enviadas})` }
  }
  const orden = ['respuesta_lenta', 'sin_agenda', 'sin_seguimiento', 'pacientes_fuera', 'resenas', 'redes_quietas']
  const encontrado = orden.find(h => hallazgos.includes(h))
  if (encontrado) return { id: encontrado, por: 'sale de lo que se encontró al investigarlo' }
  const { tipo } = perfilDe(p)
  if (tipo === 'agenda') return { id: 'llenar_agenda', por: 'su perfil es «Llenar agenda»: tiene espacios libres' }
  if (tipo === 'crecer') return { id: 'alto_volumen', por: 'su perfil es «Crecer»: su agenda está casi llena' }
  if (['oftalmologia', 'estetica', 'ginecologia'].includes(p?.especialidad)) return { id: 'sin_seguimiento', por: 'su especialidad vive de valoraciones que se vuelven tratamiento' }
  return { id: 'predictibilidad', por: 'todavía no marcas nada en lo que encontraste, y este no afirma nada de su consultorio' }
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
// Los teléfonos de México se capturan a 10 dígitos; WhatsApp pide el país.
const conPais = (n) => (n.length === 10 ? `52${n}` : n)
export const waLink = (numero, texto) => `https://wa.me/${conPais(soloDigitos(numero))}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`

// «Juan Carlos Pérez» trae dos nombres y un apellido.
const SEGUNDO_NOMBRE = /^(alberto|alejandr[ao]|andrés|antonio|arturo|carlos|carmen|cristina|daniel|david|eduardo|elena|enrique|ernesto|fernand[ao]|francisco|gabriel|guadalupe|ignacio|isabel|javier|jesús|jorge|josé|juan|laura|luis|luisa|manuel|maría|miguel|pablo|patricia|rafael|ricardo|roberto|teresa)$/i
const apellidoDe = (partes) => partes[partes.length - (partes.length > 3 || (partes.length === 3 && !SEGUNDO_NOMBRE.test(partes[1])) ? 2 : 1)]

/** El saludo: «Dr. Pérez» o «Dra. Pérez» si el nombre lo trae; si no, el
 *  nombre completo. */
export function trato(nombre, tratamiento) {
  const n = String(nombre || '').trim()
  if (n && tratamiento && !/^dra?\.?\s/i.test(n)) return `${tratamiento} ${apellidoDe(n.split(/\s+/))}`
  const m = n.match(/^(dra?\.?)\s+(.+)$/i)
  if (!m) return n
  return `${/^dra/i.test(m[1]) ? 'Dra.' : 'Dr.'} ${apellidoDe(m[2].split(/\s+/))}`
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

/* La prueba de entrega: cómo llega la invitación. Se prueban dos formas a la
 * vez, médico por médico, para que la diferencia sea del método y no de la
 * semana. La llamada no es una forma: es el último intento de las dos.
 *  - directa: el primer mensaje ya lleva el enlace.
 *  - previo: primero se pregunta si se la pueden mandar; el enlace va cuando
 *    contestan.
 * Cada invitación guarda `entrega`; las que se mandaron antes de la prueba no
 * la tienen y no cuentan. */
export const ENTREGAS = {
  directa: { letra: 'A', nombre: 'Directa', explica: 'El primer mensaje lleva el enlace.' },
  previo: { letra: 'B', nombre: 'Mensaje previo', explica: 'Primero se pregunta. El enlace va cuando contesten.' },
}

/** La forma para una invitación nueva: la que lleva menos, para que las dos
 *  avancen parejas; si van empatadas, al azar. */
export function asignarEntrega(invs = []) {
  const n = { directa: 0, previo: 0 }
  for (const x of invs) if (n[x.entrega] !== undefined) n[x.entrega]++
  if (n.directa !== n.previo) return n.directa < n.previo ? 'directa' : 'previo'
  return Math.random() < 0.5 ? 'directa' : 'previo'
}

// «la Dra. López», «el Dr. Pérez»; sin título, el nombre tal cual.
const conArticulo = (t) => (/^Dra\./.test(t) ? `la ${t}` : /^Dr\./.test(t) ? `el ${t}` : t)

/** El primer mensaje de la forma B. Sin enlace: casi siempre lo lee quien
 *  lleva el teléfono del consultorio, y una pregunta se contesta más fácil que
 *  un enlace de un número desconocido. */
export function mensajePrevio(inv) {
  const a = inv.asesor || {}
  const quien = conArticulo(trato(inv.medico?.nombre, inv.medico?.tratamiento)) || 'el doctor'
  return `Buenos días. Soy ${a.nombre || 'parte del equipo'}, de Flow Hub. Preparé una invitación personalizada para ${quien}, para mostrarle cómo responder y dar seguimiento a sus pacientes por WhatsApp. ¿Se la puedo enviar por aquí?`
}

/** El seguimiento del día 3, a quien no ha respondido. Respeta la forma: en B
 *  se vuelve a preguntar, sin enlace. */
export function mensajeSeguimiento(inv, enlace) {
  const a = inv.asesor || {}
  const t = trato(inv.medico?.nombre, inv.medico?.tratamiento)
  if (inv.entrega === 'previo') {
    return `Buen día. Soy ${a.nombre || 'parte del equipo'}, de Flow Hub. Hace unos días les escribí por la invitación que preparé para ${conArticulo(t) || 'el doctor'}. ¿Se la puedo compartir por aquí?`
  }
  return [
    `${t || 'Doctor'}, buen día. Le comparto de nuevo el diagnóstico que le preparé: ${enlace}`,
    '',
    'Si le hace sentido, desde ahí mismo puede elegir un horario de 30 minutos para verlo juntos.',
  ].join('\n')
}

const DIA = 86400000
/** Días hábiles completos entre dos momentos (de lunes a viernes). */
export function diasHabiles(desde, hasta = Date.now()) {
  let n = 0
  const d = new Date(desde)
  d.setHours(0, 0, 0, 0)
  const fin = new Date(hasta)
  fin.setHours(0, 0, 0, 0)
  while (d < fin) {
    d.setTime(d.getTime() + DIA)
    if (d.getDay() !== 0 && d.getDay() !== 6) n++
  }
  return n
}

const msDe = (t) => (typeof t === 'number' ? t : t?.toMillis?.() || 0)

/** Qué le toca a una invitación enviada que no ha tenido respuesta:
 *  día 3 seguimiento por WhatsApp, día 6 llamada. Null si no toca nada. */
export function pasoDeEntrega(inv, ahora = Date.now()) {
  if (!inv?.enviada || inv.respondio || !inv.entrega) return null
  const desde = msDe(inv.enviadaEn)
  if (!desde) return null
  const dias = diasHabiles(desde, ahora)
  if (dias >= 5) return inv.llamadaEn ? null : 'llamada'
  if (dias >= 2) return inv.seguimientoEn ? null : 'seguimiento'
  return null
}

/** La comparación de las dos formas: de cada una, cuántas se mandaron y de
 *  ésas cuántas respondieron, abrieron y agendaron. */
export function resumenEntregas(invs = []) {
  const r = Object.fromEntries(Object.keys(ENTREGAS).map(k => [k, { enviadas: 0, respondieron: 0, abrieron: 0, demos: 0, seguimiento: 0, llamada: 0 }]))
  for (const x of invs) {
    const s = r[x.entrega]
    if (!s || !x.enviada) continue
    s.enviadas++
    if (x.respondio) s.respondieron++
    if (x.vistas > 0) s.abrieron++
    if (x.demo) s.demos++
    const paso = pasoDeEntrega(x)
    if (paso) s[paso]++
  }
  return r
}

/* La prueba. Habla de la industria médica en general y nunca nombra a un
 * cliente: los casos con nombre se cuentan en la conversación, cuando alguien
 * pregunta y el cliente ya lo autorizó. Es un texto editable en cada
 * invitación; esto es solo de dónde parte. */
export const PRUEBA_BASE = 'Con una campaña, un equipo médico abrió nuevas oportunidades de cirugía. Después, al darles seguimiento con esos datos, concretó más de ellas.'

// Las versiones anteriores: una decía más de lo que pasó y otra daba cifras que
// sonaban exageradas. Donde sigan guardadas se muestra la actual.
export const PRUEBA_VIEJA = /sin gastar un peso más en anuncios|embudo de casi \$1,000,000/i

export const PROPUESTA_BASE = 'Un motor comercial para su consultorio: que cada paciente que le escribe reciba respuesta y cita a cualquier hora, que quien fue a valoración y no regresó tenga seguimiento, y que cada semana usted sepa en qué paso se le van los pacientes. Lo instalamos, lo entrenamos con su forma de atender y capacitamos a su equipo para operarlo.'

/* Las ventajas, en tarjetas que se tocan para leer más. Cuál toca cada médico
 * queda registrado: es la pista de qué hablarle en la llamada. */
export const VENTAJAS = [
  { id: 'vendedor', titulo: 'Vendedor 24/7', texto: 'Responde dudas, califica a cada paciente y le ofrece cita, también de noche y en fin de semana.' },
  { id: 'atencion', titulo: 'Atención 24/7', texto: 'WhatsApp e Instagram contestados con la forma de atender de su consultorio.' },
  { id: 'seguimiento', titulo: 'Seguimiento', texto: 'A quien preguntó y se quedó callado se le vuelve a escribir. Y su equipo ve quién fue a valoración y no ha regresado.' },
  { id: 'base', titulo: 'Base de datos clasificada', texto: 'Cada paciente con su motivo, su origen y en qué paso va. Deja de vivir en un celular.' },
  { id: 'predictibilidad', titulo: 'Predictibilidad', texto: 'Sepa cuántos pacientes vienen, de dónde llegan y cuáles están por decidir.' },
  { id: 'reporte', titulo: 'Reporte semanal', texto: 'Un tablero que dice en qué paso se van los pacientes y a quién conviene llamar primero.' },
]

/** Solo enlaces web: un enlace pegado sin «https://» se completa. */
const enlaceWeb = (t) => {
  const u = String(t || '').trim()
  if (!u) return ''
  if (/^https?:\/\//i.test(u)) return u
  return /^[\w-]+(\.[\w-]+)+(\/|$)/.test(u) ? `https://${u}` : ''
}

/** A dónde lleva cada botón. La llave es también el evento que se registra. */
export function enlacesDe(inv) {
  const a = inv?.asesor || {}
  const ref = `[${inv?.codigo || ''}]`
  return {
    agente: inv?.ctas?.agente ? waLink(inv.ctas.agente, `Hola, soy ${inv.medico?.nombre || 'médico'}. Quiero agendar mi demo de Flow Hub. ${ref}`) : '',
    asesor: inv?.ctas?.asesor ? waLink(inv.ctas.asesor, `Hola ${a.nombre?.split(' ')[0] || ''}, recibí la invitación de Flow Hub. ${ref}`) : '',
    // El de Laura viene incluido; un enlace propio en la invitación lo reemplaza.
    video: enlaceWeb(inv?.video) || '/videos/flowhub-como-funciona.mp4',
    linkedin: enlaceWeb(a.linkedin),
    sitio: 'https://flowhub.team',
    correo: a.correo ? `mailto:${a.correo}` : '',
  }
}

export const PILARES = [
  { titulo: 'Tecnología', texto: 'Un asistente que contesta, califica y agenda en WhatsApp e Instagram, conectado a su agenda.' },
  { titulo: 'Consultoría', texto: 'Diagnóstico de su proceso y un tablero semanal que dice qué paciente rescatar primero.' },
  { titulo: 'Educación', texto: 'Su equipo aprende a convertir: qué decir, cuándo dar seguimiento y cómo cerrar.' },
]
