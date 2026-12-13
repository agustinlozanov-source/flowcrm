/* La presentación del demo para médicos: los nueve momentos, en orden, con lo
 * que ve el médico en cada uno (una lámina o una pantalla real) y el guion de
 * quien presenta.
 *
 * El guion es copia del documento «El demo de Flow Hub · Estructura y primer
 * guion». Ese documento manda: si cambia una frase allá, se cambia aquí.
 *
 * Cada línea del guion es [tipo, texto]:
 *   dice      lo que dice quien presenta. Puede ser función de los datos del
 *             médico (ver contexto()). Lo que quede entre corchetes se pinta
 *             como nota: quien presenta lo dice con sus palabras.
 *   hace      lo que hace quien presenta (va en cursiva).
 *   titulo    el subtítulo de un bloque del demo.
 *   pregunta  [tipo, clave, texto]: se pregunta y se anota la respuesta.
 *   control   [tipo, cual]: un selector (fase, arranque, plan, fecha).
 */
import { RECORRIDO } from './recorrido'
import { trato } from '@/lib/invitacion'
import { nombreEspecialidad } from '@/lib/prospeccion'
import { VIGENCIA_HORAS, extrasActivos, venceCorto, venceLargo } from './ofertaVigente'

/* ── La oferta ────────────────────────────────────────────────────────────
 * Los precios salen del catálogo de la cuenta de Flow Hub (Catálogo en el
 * CRM). Si cambian allá, se cambian aquí. Los arranques son más IVA; los
 * planes ya lo incluyen. */
export const ARRANQUES = [
  {
    id: 'consultoria', nombre: 'Consultoría', precio: 29990,
    filas: {
      quien: 'Para rediseñar cómo se atiende y se le da seguimiento a cada paciente',
      empieza: 'Diagnóstico, entrevistas con su equipo, la ciudad y sus pacientes, y pruebas con la competencia',
      hacemos: 'Rediseñamos su proceso comercial y armamos el sistema sobre él',
      acompana: 'Capacitación del equipo y 5 horas con un consultor senior, durante y después (valor de $15,000)',
    },
  },
  {
    id: 'implementacion', nombre: 'Implementación', precio: 9490,
    filas: {
      quien: 'Para quien ya tiene un proceso que funciona bien',
      empieza: 'Entrevista inicial y preguntas a su equipo',
      hacemos: 'Configuramos el sistema sobre su proceso actual',
      acompana: 'Capacitación del equipo',
    },
  },
]
export const FILAS_ARRANQUE = [
  ['quien', 'Para quién'], ['empieza', 'Cómo empieza'], ['hacemos', 'Qué hacemos'], ['acompana', 'Acompañamiento'],
]
export const DIAS_ARRANQUE = 30

// Red y Corporativo quedan fuera: un consultorio no llega a ese volumen.
export const PLANES = [
  { id: 'basico', nombre: 'Básico', leads: 150, usuarios: 1, precio: 4000 },
  { id: 'solo', nombre: 'Solo', leads: 300, usuarios: 2, precio: 5500 },
  { id: 'equipo', nombre: 'Equipo', leads: 600, usuarios: 3, precio: 8500 },
  { id: 'agencia', nombre: 'Agencia', leads: 1000, usuarios: 8, precio: 12500 },
]

export const pesos = (n) => `$${Number(n).toLocaleString('es-MX')}`

/** El primer número que aparezca: «unos 200» → 200. */
const numero = (t) => Number(String(t || '').replace(/[,.](?=\d{3})/g, '').match(/\d+/)?.[0] || 0)

/** El plan que le corresponde por sus mensajes al mes. Se toma el mes con
 *  campaña si lo dijo: queda en ese plan o un poco arriba, y sin respuesta se
 *  recomienda Solo, que es donde suelen quedar los consultorios. */
export function planRecomendado(r = {}) {
  const n = Math.max(numero(r.mensajes), numero(r.mensajesCampana))
  if (!n) return PLANES[1]
  return PLANES.find(p => p.leads >= n) || PLANES[PLANES.length - 1]
}
export const planElegido = (r = {}) => PLANES.find(p => p.id === r.plan) || planRecomendado(r)

/* ── Fechas ─────────────────────────────────────────────────────────────── */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function proximoLunes(desde = new Date()) {
  const d = new Date(desde)
  d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7))
  return iso(d)
}
export function fechaLarga(isoFecha, sumarDias = 0) {
  if (!isoFecha) return '[fecha]'
  const d = new Date(`${isoFecha}T12:00:00`)
  d.setDate(d.getDate() + sumarDias)
  return d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
}

/* ── Los datos del médico, ya listos para el guion ────────────────────────
 * [Dra. Apellido] y [consultorio] se llenan aquí, con la concordancia que
 * pide cada palabra: «un consultorio como el suyo», «una clínica como la
 * suya». */
export function contexto(medico = {}, r = {}) {
  const esClinica = medico.lugar === 'clinica'
  const dra = /^dra/i.test(medico.tratamiento || medico.nombre || '')
  const plan = planElegido(r)
  return {
    trato: medico.trato || trato(medico.nombre, medico.tratamiento) || '[Dra. Apellido]',
    dra,
    loLa: dra ? 'la' : 'lo',
    ellaEl: dra ? 'ella' : 'él',
    c: esClinica ? 'clínica' : 'consultorio',
    cs: esClinica ? 'clínicas' : 'consultorios',
    un: esClinica ? 'una' : 'un',
    elSuyo: esClinica ? 'la suya' : 'el suyo',
    nombreLugar: medico.atiende || '',
    especialidad: medico.especialidadNombre || (medico.especialidad ? nombreEspecialidad(medico.especialidad) : ''),
    ciudad: medico.ciudad || '',
    plan,
    fecha: fechaLarga(r.fecha),
    fechaFin: fechaLarga(r.fecha, DIAS_ARRANQUE),
    vence: venceLargo(r.vence),
    venceCorto: venceCorto(r.vence),
    extras: extrasActivos(r),
  }
}

/* ── Los nueve momentos ───────────────────────────────────────────────── */
export const MOMENTOS = [
  { n: 1, titulo: 'El encuadre', min: [0, 2] },
  { n: 2, titulo: 'Lo que hacemos', min: [2, 3] },
  { n: 3, titulo: 'Las fases', min: [3, 6] },
  { n: 4, titulo: 'Cómo crece una consulta', min: [6, 9] },
  { n: 5, titulo: 'La conversación', min: [9, 13] },
  { n: 6, titulo: 'Lo predecible es sistémico', min: [13, 15] },
  { n: 7, titulo: 'El demo', min: [15, 25] },
  { n: 8, titulo: 'El banco de información', min: [25, 27] },
  { n: 9, titulo: 'El cierre', min: [27, 30] },
]

export const FASES = [
  { n: 1, nombre: 'Esfuerzo', texto: 'El resultado de cada mes depende de que todo salga bien' },
  { n: 2, nombre: 'Predecible', texto: 'Un proceso que se repite y se mide: el resultado se puede anticipar' },
  { n: 3, nombre: 'Equipo', texto: 'Los mandos medios administran el proceso, con sus indicadores' },
  { n: 4, nombre: 'Escala', texto: 'Más especialistas, más sedes, nuevas clínicas' },
]

/* Lo que el médico contesta en la conversación. Las etiquetas son las que ve
 * en la lámina mientras quien presenta las va anotando. */
export const RESPUESTAS = [
  ['medicos', 'Médicos que dan consulta'],
  ['horario', 'Días y horario'],
  ['duracion', 'Duración de una consulta'],
  ['consultorios', 'Consultorios'],
  ['consultasSemana', 'Consultas a la semana'],
  ['mensajes', 'Mensajes nuevos al mes'],
  ['mensajesCampana', 'Con campaña activa'],
  ['proximoAno', 'El próximo año'],
  ['descanso', 'Semanas de descanso'],
]

/* ── La secuencia: lo que avanza con «Siguiente» ──────────────────────────
 * Cada paso es una lámina, un punto del recorrido del modo demo (una pantalla
 * real con su guía) o, si todavía no hay guía para esa pantalla, ninguno de
 * los dos: quien presenta navega a mano. */
const punto = (titulo) => RECORRIDO.findIndex(p => p.titulo.startsWith(titulo))

export const PASOS = [
  {
    momento: 1, lamina: 'portada',
    guion: [
      ['hace', 'Cámara prendida. Comparte la pestaña de la presentación: el médico ve la portada con su consultorio.'],
      ['dice', d => `${d.trato}, buenas tardes. Gracias por el espacio; sé lo que cuesta abrir media hora en una agenda como la suya. Muy agradecido.`],
      ['dice', d => `Antes de esta reunión revisamos su ${d.c} con calma. [Lo que se reconoce: sus años de práctica, su especialidad, cómo hablan de ${d.ellaEl} sus pacientes en las reseñas.] ${cap(d.un)} ${d.c} así no se arma de un día para otro. Entendemos que se arma con mucho esfuerzo, con mucho cariño, con mucho apego y con mucho profesionalismo.`],
      ['dice', d => `Por eso queremos platicar con usted. Nosotros trabajamos con médicos especialistas que ya llegaron a ese punto: ${d.un} ${d.c} con prestigio y con pacientes que los recomiendan.`],
    ],
  },
  {
    momento: 2, lamina: 'mision',
    guion: [
      ['dice', d => `En Flow Hub buscamos dos cosas al mismo tiempo. La primera, que su paciente viva la mejor experiencia posible, desde su primer mensaje hasta mucho después de la consulta. La segunda, que las ganancias de su ${d.c} crezcan y se puedan anticipar mes con mes. Las dos van de la mano: un paciente bien atendido regresa y ${d.loLa} recomienda.`],
      ['dice', 'Le propongo cómo usar estos 30 minutos. Primero le comparto cómo vemos el crecimiento de un consultorio. Después me gustaría hacerle unas preguntas sobre el suyo, para entender hacia dónde lo quiere llevar. Luego le enseño el sistema funcionando, con un consultorio de ejemplo. Y al final le explico cómo trabajaríamos con usted, y usted me dice si le hace sentido. ¿Le parece bien?'],
      ['hace', 'Espera a que diga que sí.'],
    ],
  },
  {
    momento: 3, lamina: 'fases',
    guion: [
      ['dice', 'Le comparto cómo lo vemos nosotros. Aplica a cualquier negocio, y un consultorio no es la excepción.'],
      ['dice', 'Una empresa puede crecer en cuatro fases, aunque no todas las recorren: muchas se quedan en la primera.'],
      ['dice', 'En la primera, los pacientes llegan y el consultorio funciona, pero el resultado de cada mes depende de que cada quien haga bien su parte: que la agencia traiga buenos prospectos, que la recepción conteste a tiempo, que alguien se acuerde de llamar al paciente que no regresó. Cuando todo sale bien, es un gran mes. Cuando algo se atora, se nota al cierre del mes, y cuesta saber en qué paso fue.'],
      ['dice', 'En la segunda, el resultado ya se puede anticipar, porque hay un proceso que se repite y se mide en cada paso. Es como la diferencia entre un paciente que se siente bien y uno que además tiene sus estudios al día: los dos pueden estar sanos, pero el segundo sabe por qué y puede anticipar lo que viene.'],
      ['dice', 'En la tercera entra un equipo que administra ese proceso: los mandos medios, como una coordinadora de recepción o una gerente de clínica, cada uno con sus indicadores y sus responsables. Y en la cuarta, con todo eso funcionando, ya se puede pensar en escalar: más especialistas, más sedes, incluso atraer capital para abrir nuevas clínicas. Eso es posible en esta última fase porque todo ya es predecible, y porque los mandos medios permiten saber qué tamaño de equipo se necesita, cómo se gestiona y cómo se siguen los indicadores que permiten auditar cada proceso.'],
      ['dice', 'Así lo plantean muchos autores y consultores de crecimiento, cada uno con sus propios nombres; Michael Gerber, por ejemplo, lo describe en El mito del emprendedor. Y es lo mismo que hemos visto en los consultorios que acompañamos.'],
    ],
  },
  {
    momento: 4, lamina: 'consulta',
    guion: [
      ['dice', 'Si lo pensamos, en un consultorio de especialidad la consulta crece con tres cosas: personas, horas y espacios. Y van siempre juntas. De poco sirven las horas libres si no hay un consultorio dónde recibir al paciente, y de poco sirve el consultorio si no hay un médico que atienda.'],
      ['dice', 'Además, no todas las horas de un especialista son iguales: unas son de consulta, otras de tratamientos y otras de cirugía. Lo que importa es qué tan ocupadas están las horas que sí son de consulta, y qué tanto se aprovecha a cada paciente que llega a ellas.'],
      ['dice', 'Y cada médico decide qué significa crecer. Hemos acompañado a especialistas que quieren la agenda llena, porque así entienden su trabajo, y a otros que prefieren más semanas de descanso al año con el mismo ingreso. Hay quienes buscan ganar mejor por cada paciente, quienes suman a otro especialista y quienes abren un espacio más amplio. A algunos les ayudamos a acortar la consulta sin perder calidad, con una enfermera que hace la preconsulta. Todas son decisiones válidas, y cada una pide información distinta para tomarse bien.'],
    ],
  },
  {
    momento: 5, lamina: 'conversacion',
    guion: [
      ['hace', 'En tono de plática, breve. Todo lo que se pregunta, el médico lo sabe de memoria. Anota sus respuestas aquí: él las ve aparecer en su pantalla, y se retoman en el demo y en el cierre.'],
      ['dice', d => `Por eso, ${d.trato}, si me permite, me gustaría hacerle unas preguntas sobre su ${d.c}. Son ocho, muy breves.`],
      ['hace', 'Espera a que diga que sí y sigue de inmediato con la primera pregunta.'],
      ['pregunta', 'medicos', '¿Cuántos médicos dan consulta hoy con usted?'],
      ['pregunta', 'horario', '¿Qué días y en qué horario da consulta? ¿Y qué parte de su semana se va a tratamientos o cirugías?'],
      ['pregunta', 'duracion', '¿Cuánto dura una consulta?'],
      ['pregunta', 'consultorios', '¿Con cuántos consultorios trabaja?'],
      ['pregunta', 'consultasSemana', 'Más o menos, ¿cuántas consultas da a la semana?'],
      ['pregunta', 'mensajes', 'Más o menos, ¿cuántos mensajes de pacientes nuevos le llegan en un mes normal?'],
      ['pregunta', 'mensajesCampana', '¿Y cuántos cuando tienen una campaña activa?'],
      ['dice', 'Y pensando en el próximo año:'],
      ['pregunta', 'proximoAno', '¿Cómo le gustaría que se viera su consultorio? ¿Más consultas, más tiempo para usted, un mejor ingreso por paciente, alguien más en su equipo?'],
      ['pregunta', 'descanso', 'Y por último, ¿cuántas semanas al año le gusta tomarse de descanso o de vacaciones?'],
      ['hace', 'Escucha completo. Con estas respuestas se arma el panorama; se le comenta sin cifras de ingreso.'],
      ['dice', d => `Gracias, ${d.trato}. Con esto ya tengo una idea mucho más clara. En ${d.cs} como ${d.elSuyo} solemos encontrar algo parecido: además de las horas que quedan libres, del volumen que ya llega se aprovecha menos de lo que se podría. Un mensaje que contestamos tarde, un seguimiento que no damos a tiempo, un paciente que agendamos y no llega. Ahí suele estar el margen más grande.`],
      ['dice', d => `Entre lo que usted necesita o quiere, lo que su ${d.c} puede dar y ese margen, hay un punto de encuentro. Ese punto lo afinamos con usted, con números, porque ese es nuestro objetivo.`],
    ],
  },
  {
    momento: 6, lamina: 'sistema',
    guion: [
      ['dice', 'Ahora, llegar a ese punto un mes se puede lograr con un esfuerzo específico. Lo difícil es que se repita en enero, en febrero, en marzo, sin depender de que ese mes todo saliera bien. Para eso hacen falta cuatro cosas trabajando al mismo tiempo: tener claro cómo se atiende a cada paciente, la tecnología que lo hace todos los días y a cualquier hora, un equipo que sepa usarla, y los números para corregir cada mes. Eso es lo que hacemos: consultoría, tecnología, educación y sistemas, juntos.'],
      ['dice', 'Le pongo un ejemplo que usted conoce mejor que yo: el quirófano. Puede tener el mejor instrumental, y aun así el resultado de una cirugía sale de todo junto: el instrumental, el protocolo y el equipo que sabe usarlo. Con nosotros pasa igual. Un agente que contesta mensajes, desde luego que ayuda. Un CRM, por supuesto, también. Lo que hace que los resultados se repitan mes con mes es tenerlos funcionando con un método detrás y con un equipo que hace uso de ellos. A eso nosotros le llamamos un motor comercial.'],
      ['dice', 'Por eso en Flow Hub nos dedicamos a resolver los problemas comerciales más complejos de una empresa. Y uno de los más complejos es justamente que las ventas sean predecibles.'],
      ['dice', d => `${d.trato}, ahora le enseño cómo se ve funcionando.`],
    ],
  },
  {
    momento: 7, recorrido: punto('Anoche'),
    guion: [
      ['hace', 'Con «Siguiente», la pestaña que compartes pasa sola al CRM. Retoma lo que contestó en la conversación: su especialidad, sus horas, lo que quiere mejorar. Cada pantalla se conecta con su caso.'],
      ['dice', 'Este es un consultorio de oftalmología de ejemplo. Los pacientes son inventados, pero todo lo que va a ver es el sistema real, como funcionaría en el suyo.'],
      ['titulo', 'Llega un mensaje y se atiende'],
      ['dice', 'Empecemos por donde empieza todo. Carmen escribió preguntando por una cirugía para su mamá. El agente le contestó, le explicó cómo es la valoración y cuánto cuesta, y le ofreció una cita. Ya quedó agendada. Fíjese en la hora: escribió en la noche, y la atendieron igual que si hubiera sido a mediodía.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Su equipo puede entrar'),
    guion: [
      ['hace', 'Señala «Pausar agente».'],
      ['dice', 'Si alguien de su equipo quiere tomar la conversación, le da clic aquí y el agente se hace a un lado.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Todos sus mensajes'),
    guion: [
      ['dice', 'Y todo llega a esta misma lista: WhatsApp, Instagram, Messenger. Las conversaciones se quedan en el consultorio, aunque cambie quien contesta.'],
    ],
  },
  {
    momento: 7, recorrido: punto('En calentamiento'),
    guion: [
      ['titulo', 'El embudo avanza con las señales del paciente'],
      ['dice', 'Aquí está el camino del que le hablaba, ya con pacientes. Los de esta columna apenas preguntan; con ellos trabaja el agente.'],
    ],
  },
  {
    momento: 7, recorrido: punto('El número dice'),
    guion: [
      ['hace', 'Abre la tarjeta de Sofía, unos segundos.'],
      ['dice', 'Cada paciente tiene su ficha: quién es, qué busca, de dónde llegó. Este 64 es su número de interés. El agente lo calcula con la conversación: suma si preguntó el precio, si tiene fecha, si el problema ya le afecta; resta si lo dice como algo para algún día. Así su equipo sabe a quién llamar primero sin leer cien conversaciones. Y esas reglas se definen con usted.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Handoff'),
    guion: [
      ['dice', 'Cuando alguien quiere cita o necesita a una persona, pasa a esta otra columna, que es la lista de trabajo de su recepción.'],
      ['dice', 'Un paciente cambia de columna cuando él da una señal: pregunta el precio, agenda, llega a su cita. Por eso estos números se pueden creer: salen de lo que hizo el paciente.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Cierre'),
    guion: [
      ['titulo', 'Cada consulta abre la siguiente oportunidad'],
      ['dice', 'Y aquí están los que ya vinieron. Ahora vea a Rosa Elena. Vino a valoración hace casi dos semanas. En su ficha está la consulta, que ya pagó, y la cirugía de catarata, que sigue pendiente. Cada paciente puede tener varias oportunidades: la consulta, los estudios, la cirugía. Y este número de arriba, Potencial, suma lo que falta de todos.'],
      ['dice', '¿De dónde salen estas oportunidades? De su catálogo de servicios. Cada servicio está cargado con su precio y con los problemas que resuelve. Cuando un paciente cuenta qué le pasa, el agente lo relaciona con el servicio que lo resuelve y le abre la oportunidad solo. Y su equipo, al leer la conversación, ve de inmediato qué se le puede ofrecer a ese paciente.'],
      ['hace', 'Si hay tiempo, enseña unos segundos un servicio en Agente › Productos, con lo que resuelve.'],
      ['dice', 'Estos pacientes ya confiaron en usted. Muchas veces lo único que falta es que alguien les llame en el momento correcto.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Primero, quien está esperando'),
    guion: [
      ['titulo', 'Lo que hay que hacer hoy'],
      ['dice', '¿Y quién les llama? Su equipo, con esta pantalla. Hasta arriba están los pacientes que están esperando respuesta: Jorge pidió hablar con una persona, el agente se hizo a un lado, y mientras nadie le conteste, aquí se queda.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Lo que su equipo tiene que hacer hoy'),
    guion: [
      ['dice', 'Después, las llamadas y los mensajes pendientes. Cuando su recepción llega en la mañana, aquí ve qué toca hoy, cada uno con su botón para escribir o marcar. Y usted ve, en cualquier momento, qué está pendiente y de quién.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Las citas que agenda'),
    guion: [
      ['dice', 'Las citas que agenda el agente caen directo en el calendario. La de Carmen la agendó en la noche, con sus indicaciones.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Cómo se mide'),
    guion: [
      ['titulo', 'Cómo se mide'],
      ['dice', 'Y esto es lo que junta todo. Aquí se ve, para cualquier periodo, cuántos pacientes escribieron, cuántos vinieron, cuántos avanzaron y en qué paso se quedaron. Y una lectura escrita de lo que pasó en las conversaciones: qué preguntan más, qué los detiene.'],
      ['dice', 'Con esto se cumple lo que le decía al principio. Si la gente pregunta y no viene, hay que trabajar la primera respuesta. Si viene y no se opera, el seguimiento. Cuando esas proporciones se mantienen, el mes que entra se puede anticipar.'],
      ['hace', 'Señala dos hallazgos, no más.'],
    ],
  },
  {
    momento: 7, recorrido: punto('De dónde sabe'),
    guion: [
      ['titulo', 'De dónde sabe lo que sabe'],
      ['hace', 'Abre Conocimiento y luego Productos, unos segundos cada uno.'],
      ['dice', 'Mucho de lo que vio lo hace el agente, y todo lo que sabe sale de aquí: los documentos y las indicaciones del consultorio, y sus servicios con sus precios. Lo que no sabe, o lo que es delicado, está instruido para pasárselo a su equipo.'],
    ],
  },
  {
    momento: 7, recorrido: punto('Ahora pruébelo'),
    guion: [
      ['titulo', 'Que lo pruebe usted'],
      ['dice', 'Y ahora sí, me gustaría que lo probara usted. Le paso un número por el chat. Escríbale como si fuera un paciente y pregúntele lo que quiera.'],
      ['hace', 'Pega en el chat de Meet el número de demostración y deja que aparezca su conversación.'],
      ['dice', 'Ahí está usted. Ya tiene su ficha y su número de interés.'],
    ],
  },
  {
    momento: 8, lamina: 'banco',
    guion: [
      ['hace', 'La pestaña que compartes vuelve a las láminas.'],
      ['dice', 'Piense en todo lo que acaba de ver: las conversaciones, la etapa de cada paciente, las oportunidades abiertas, lo que más preguntan, el scorecard. En un mes son miles de datos. ¿Para qué sirven? Para que cada mes usted y su equipo tomen mejores decisiones: dónde ajustar la primera respuesta, a quién darle seguimiento, qué servicio impulsar, cuándo conviene sumar horas o personas.'],
      ['dice', 'Es lo mismo que hace usted con un paciente en seguimiento: con cada estudio ajusta el tratamiento, y con el tiempo sabe qué esperar. Cuando las decisiones del consultorio se toman así, mes con mes, el resultado se vuelve predecible. Esa es la salida de la primera fase de la que le hablaba al principio, y el comienzo de una escala mucho más rentable.'],
    ],
  },
  {
    momento: 9, lamina: 'fases', eligiendo: true,
    guion: [
      ['dice', d => `Así es como trabajamos. Primero hacemos un diagnóstico de su ${d.c}: sus horas, su equipo, cómo le llegan los pacientes y qué pasa con cada uno. Son 60 preguntas que hemos ido afinando con los años, y que nos dejan ver cómo opera de verdad ${d.un} ${d.c}: dónde se detiene un paciente, dónde se pierde y dónde hay espacio para crecer.`],
      ['dice', d => `Con ese resultado entendemos cómo es hoy su flujo de venta, desde el primer mensaje hasta la consulta, y qué conviene mejorar. Después escribimos con usted sus protocolos: qué se le contesta a cada paciente y en qué momento. Al agente lo entrenamos con su información, sus valores y la forma en que habla su ${d.c}, y el CRM lo dejamos armado con ese flujo.`],
      ['dice', d => `A su equipo lo acompañamos para que aprenda a trabajar así: a leer los números y a dar cada seguimiento a tiempo. Y todo lo pensamos para el camino completo del paciente, hasta el momento en que ${d.loLa} recomienda.`],
      ['dice', d => `${d.trato}, al principio le hablé de las cuatro fases. Se las recuerdo rápido: en la primera, el resultado de cada mes depende de que todo salga bien; en la segunda, ya se puede anticipar; en la tercera, un equipo lo administra; y en la cuarta, se escala. Con lo que platicamos, ¿en cuál diría que está su ${d.c}?`],
      ['hace', 'Escucha, y marca la fase que elija: se resalta en su pantalla.'],
      ['control', 'fase'],
      ['pregunta', 'haciaDonde', '¿Y hacia dónde le gustaría llevarlo el próximo año?'],
      ['hace', 'Escucha. Lo que diga, junto con lo que contestó en la conversación, es por donde se presenta la oferta.'],
    ],
  },
  {
    momento: 9, lamina: 'oferta',
    guion: [
      ['dice', 'El primer paso es elegir cómo arrancamos. Tenemos dos formas, y se las enseño.'],
      ['dice', 'La Consultoría es para rediseñar cómo se atiende y se le da seguimiento a cada paciente, desde su primer mensaje hasta la consulta. Hacemos el diagnóstico, platicamos con parte de su equipo, tomamos en cuenta la ciudad y a sus pacientes, y probamos cómo atienden otros consultorios de su especialidad, para encontrar en qué se distingue usted con claridad. Con eso rediseñamos su flujo de venta y armamos el sistema sobre él. Además tiene cinco horas con un consultor senior, durante la implementación y después.'],
      ['dice', 'La Implementación es para cuando su proceso ya funciona bien y lo que quiere es el sistema trabajando sobre él. Platicamos con usted y con su equipo, y dejamos todo configurado a su manera.'],
      ['dice', `Cualquiera de las dos queda lista en ${DIAS_ARRANQUE} días.`],
      ['control', 'arranque'],
      ['dice', d => `Después está el plan mensual, que crece con el número de pacientes que le escriben. Por lo que me contó de sus mensajes, el que le corresponde es el plan ${d.plan.nombre}, de ${d.plan.leads.toLocaleString('es-MX')} pacientes nuevos al mes. Si su ${d.c} crece, el plan crece con usted. Podemos empezar el ${d.fecha}, y el ${d.fechaFin} ya estaría funcionando.`],
      ['control', 'plan'],
      ['control', 'fecha'],
    ],
  },
  {
    momento: 9, lamina: 'propuesta',
    guion: [
      ['hace', 'La oferta vigente: lo que se suma por un tiempo. La lámina arma la cuenta sola con lo que marques aquí.'],
      ['dice', 'Ahora, le comparto algo que tenemos vigente en este momento.'],
      ['dice', d => d.extras.map(e => e.dice).join(' ') || '[Hoy no hay extras vigentes: pasa directo al cierre.]'],
      ['control', 'extras'],
      ['control', 'arranque'],
      ['dice', d => `Lo único es que esto tiene fecha: aplica si decide en las próximas ${VIGENCIA_HORAS} horas, es decir, hasta el ${conPunto(d.vence)} Aquí ve lo que paga y lo que se ahorra.`],
      ['control', 'plazo'],
      ['dice', '¿Le parece si lo dejamos agendado?'],
      ['hace', 'Si dice que lo quiere pensar:'],
      ['dice', d => `Claro, es una decisión importante. Le mando por WhatsApp su propuesta con todo esto y la fecha. ¿Qué le gustaría revisar? Si le parece, lo platicamos el [día] a las [hora], antes del ${conPunto(d.vence)} ¿Prefiere que le llame o que le escriba?`],
      ['hace', 'Al colgar, crea su propuesta y mándasela por WhatsApp. Ahí ve la misma cuenta, cuánto le queda a la oferta y cómo pagar: con tarjeta, hasta 12 meses sin intereses, o por transferencia.'],
      ['control', 'enviar'],
      ['hace', 'Al crearla te quedan dos tareas en Actividad, a tu nombre: su WhatsApp de mañana y una llamada seis horas antes de que venza. Si paga, se cancelan solas y te queda «agéndele el arranque». Después registra en Reuniones cómo quedó la demo.'],
    ],
  },
]

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
/** «11:32 a.m.» ya trae su punto: no se le pone otro. */
function conPunto(s) { return String(s).endsWith('.') ? s : `${s}.` }

/** El primer paso de cada momento, para saltar desde la lista. */
export const inicioDe = (momento) => PASOS.findIndex(p => p.momento === momento)
