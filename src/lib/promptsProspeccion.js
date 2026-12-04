/* Los dos prompts de la investigación, completos: se copian de «Importar
 * médicos» y se pegan en la extensión de Claude, sin escribirles nada. El de
 * Doctoralia trabaja con la búsqueda que esté abierta; el de la SEP ya lleva a
 * los médicos que siguen sin cédula. Sus tablas las lee `pegarMedicos.js`. */
import { nombreEspecialidad } from './prospeccion.js'

const COLUMNAS = [
  ['nombre', 'nombre completo, sin Dr. ni Dra.'],
  ['tratamiento', 'Dr. o Dra.'],
  ['especialidad', 'la especialidad de la búsqueda'],
  ['estado', 'estado de la República'],
  ['ciudad', 'ciudad o municipio'],
  ['atiende', 'clínica, hospital o consultorio donde atiende'],
  ['telefono', 'teléfono publicado, a 10 dígitos'],
  ['doctoralia', 'enlace a su perfil'],
  ['precio_consulta', 'precio de la primera consulta presencial, solo el número. Nunca el de la consulta en línea ni el de un tratamiento'],
  ['horas_semana', 'horas de consulta por semana según su horario, solo el número'],
  ['minutos_cita', 'minutos por cita, solo el número'],
  ['cupos_libres', 'citas disponibles en los próximos 7 días, solo el número'],
  ['servicios', 'alto si ofrece cirugías o tratamientos de $20,000 o más, medio si ofrece procedimientos menores, bajo si solo da consulta'],
  ['notas', 'en una frase, por qué quedó entre los 8. En medicina estética agrega sus certificados y diplomados'],
]

export const PROMPT_DOCTORALIA = `# Selección de médicos en Doctoralia

Trabaja en la pestaña de Doctoralia que está abierta, con la especialidad y la ciudad de esa búsqueda. Revisa las primeras 24 tarjetas del listado, elige a los 8 médicos con mejores señales comerciales y completa sus datos. Usa solo información visible en Doctoralia y no contactes a nadie ni agendes citas.

## 1. Evalúa los 24 perfiles
Abre una ficha solo cuando haga falta confirmar un dato. Asigna hasta 100 puntos:
- Actividad médica privada y servicios particulares: 30.
- Procedimientos y servicios especializados: 25.
- Estructura profesional visible (clínica, consultorio, varias ubicaciones): 20.
- Herramientas digitales (agenda en línea, servicios y perfil desarrollado): 15.
- Actividad y reputación (reseñas, calificaciones): 10.

Reglas:
- No des puntos por la posición en el listado ni solo por tener muchas reseñas.
- No asumas que trabajar en una clínica significa ser el dueño, ni que cada ubicación es una sucursal propia.
- No descartes a nadie por tener poca información. Sin evidencia, el criterio queda como «No identificado».
- No descartes a nadie por el precio de su consulta en línea: el que cuenta es el presencial.

## 2. Si la búsqueda es de medicina estética
- Acepta a médicos sin una especialidad registrada.
- Cuenta a su favor los certificados, diplomados, maestrías y cédulas adicionales.
- Tiene que ser médico. Descarta a cosmetólogos, spas y perfiles sin formación médica.

## 3. Completa a los 8 elegidos
Abre la ficha de cada uno y busca dónde atiende, su contacto, precio, horario, duración de la cita y citas disponibles en los próximos 7 días.

## 4. Entrega
Entrega una sola tabla dentro de un bloque de código, con una fila por médico y las columnas separadas por |. Usa exactamente estos encabezados:

| ${COLUMNAS.map(x => x[0]).join(' | ')} |

${COLUMNAS.map(([k, t]) => `- ${k}: ${t}.`).join('\n')}

Si un dato no está publicado, deja la celda vacía. No inventes ni estimes datos. Haz todo el recorrido sin detenerte a preguntar.`

/** Los que siguen: hasta 8 sin cédula ni consulta, primero los recién movidos.
 *  Los de uno mismo, o los de todos si uno ya no tiene. */
export function sinCedula(lista, uid) {
  const faltan = lista.filter(p => !p.cedula && !p.sep && p.revision !== 'descartado' && p.nombre)
  const mios = faltan.filter(p => p.responsable === uid)
  return (mios.length ? mios : faltan).slice(0, 8)
}

export function promptSep(medicos, especialidades = []) {
  const esp = (id) => especialidades.find(e => e.id === id)?.nombre || nombreEspecialidad(id)
  return `# Verificación de cédulas profesionales en la SEP

Trabaja en la pestaña del Registro Nacional de Profesionistas de la SEP que está abierta. Busca uno por uno a estos médicos:

${medicos.map((p, i) => `${i + 1}. ${[p.nombre, esp(p.especialidad), [p.ciudad, p.estado].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}`).join('\n')}

## Procedimiento
Para cada médico:
1. Busca su nombre completo y contempla variaciones en nombres y apellidos.
2. Identifica su cédula de Medicina (Médico Cirujano o equivalente).
3. Identifica su cédula de la especialidad indicada en la lista, si existe.
4. Anota la institución de cada cédula.
5. Compara los resultados con su especialidad y su ciudad para distinguir homónimos. La cédula pudo expedirse en otro estado.

En medicina estética es normal no tener cédula de especialidad. Anota en observaciones todas las demás cédulas que encuentres, con su título.

## Estado de verificación
- Verificado: se encontraron su cédula de Medicina y la de su especialidad.
- Verificación parcial: se encontró la de Medicina, pero no la de especialidad.
- Coincidencia por confirmar: hay homónimos o información insuficiente.
- Sin resultado localizado: se buscó y no apareció.
- No consultado: no se pudo completar la búsqueda.

## Reglas
- No inventes números ni completes datos faltantes.
- No elijas automáticamente el primer resultado.
- No confundas la cédula de licenciatura con la de especialidad.
- No consultes otras páginas.

## Entrega
Entrega una sola tabla dentro de un bloque de código, en el mismo orden de la lista y con las columnas separadas por |. En «Médico» escribe el nombre como viene en la lista; si la SEP lo registra distinto, dilo en observaciones. Usa exactamente estos encabezados:

| Médico | Cédula de Medicina | Cédula de especialidad | Institución | Estado de verificación | Observaciones |

Haz las búsquedas tú, sin detenerte a preguntar.`
}
