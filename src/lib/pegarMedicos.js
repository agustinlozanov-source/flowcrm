/* Meter médicos pegando lo que entrega Claude.
 *
 * El equipo investiga con dos prompts (Doctoralia y la SEP) y cada uno termina
 * en una tabla. Antes se capturaba a mano; aquí se pega tal cual. Las dos caben
 * en el mismo cuadro: la primera crea las fichas y la segunda las completa con
 * sus cédulas. Nada que ya esté escrito en una ficha se reemplaza.
 */
import { COLUMNAS_PROSPECTOS, ESTADOS_MX, SENALES, claveNombre, faltantes, calcularIngreso, ocupacionDe, sepDe } from './prospeccion.js'
import { normalizar, partirCSV } from './csv.js'

/* Lo que se agrega al final del prompt de Doctoralia. El de la SEP se pega sin
 * cambiarle nada: sus columnas están en `OTROS_NOMBRES`. */
const PEDIDAS = [
  ['nombre', 'nombre completo, sin Dr. ni Dra.'],
  ['tratamiento', 'Dr. o Dra.'],
  ['especialidad', 'su especialidad'],
  ['estado', 'estado de la República'],
  ['ciudad', 'ciudad o municipio'],
  ['atiende', 'clínica, hospital o consultorio donde atiende'],
  ['telefono', 'teléfono publicado, a 10 dígitos'],
  ['doctoralia', 'enlace a su perfil'],
  ['precio_consulta', 'precio de la primera consulta, solo el número'],
  ['horas_semana', 'horas de consulta por semana según su horario, solo el número'],
  ['minutos_cita', 'minutos por cita, solo el número'],
  ['cupos_libres', 'citas disponibles en los próximos 7 días, solo el número'],
  ['servicios', `alto si ofrece cirugías o tratamientos de $20,000 o más, medio si ofrece procedimientos menores, bajo si solo da consulta`],
  ['notas', 'en una frase, por qué quedó entre los 8'],
]
export const FINAL_DEL_PROMPT = [
  '## ENTREGABLE',
  'Abre la ficha de cada uno de los 8 perfiles seleccionados y completa sus datos. Al terminar, entrega una sola tabla dentro de un bloque de código, con una fila por médico y las columnas separadas por |. Usa exactamente estos encabezados:',
  '',
  `| ${PEDIDAS.map(x => x[0]).join(' | ')} |`,
  '',
  ...PEDIDAS.map(([k, t]) => `- ${k}: ${t}`),
  '',
  'Si un dato no está publicado, deja la celda vacía. No inventes ni estimes datos.',
].join('\n')

const OTROS_NOMBRES = {
  medico: 'nombre', doctor: 'nombre', nombre_del_medico: 'nombre',
  cedula_de_medicina: 'cedula', cedula_profesional: 'cedula', cedula_profesional_de_medicina: 'cedula',
  cedula_de_especialidad: 'cedula_especialidad', cedula_profesional_de_especialidad: 'cedula_especialidad',
  estado_de_verificacion: 'sep', observaciones: 'notas', institucion: 'institucion',
}

function claveColumna(titulo) {
  const n = normalizar(String(titulo).replace(/[*_`]{2,}|[*`]/g, '')).replace(/\s+/g, '_')
  const exacta = COLUMNAS_PROSPECTOS.find(([k, t]) => k === n || normalizar(t).replace(/\s+/g, '_') === n)?.[0] || OTROS_NOMBRES[n]
  if (exacta) return exacta
  // Claude no siempre titula igual: «Cédula (Medicina)», «No. de cédula»…
  if (/^(no\.?_|num\w*\.?_|numero_)?(de_)?cedula/.test(n) && n.length < 45 && !/valid|verific|estado|estatus|fecha|ano|localizad|encontrad/.test(n)) return n.includes('especiali') ? 'cedula_especialidad' : 'cedula'
  if (/^(estado|estatus|status|resultado)_.*(verific|valid|sep)|^(estatus|status|resultado|verificacion|validacion)$/.test(n)) return 'sep'
  return n
}

/* Los encabezados de la tabla. Si trae cédulas y ninguna columna se llama
 * «nombre» ni «médico», el nombre es la primera que no se reconoce
 * («Nombre registrado en SEP», «Especialista»…). */
function encabezados(celdas, buscarNombre) {
  const k = celdas.map(claveColumna)
  if (k.includes('nombre') || !buscarNombre || !k.some(c => c === 'cedula' || c === 'cedula_especialidad')) return k
  const i = k.findIndex(c => c.length > 3 && !/^(num|folio|fecha)/.test(c) && !COLUMNAS_PROSPECTOS.some(x => x[0] === c))
  if (i >= 0) k[i] = 'nombre'
  return k
}

const VACIO = /^(-+|—|–|n\/?a|no (disponible|identificad[oa]|publicad[oa]|localizad[oa]|encontrad[oa]|aplica|visible)s?|sin datos?)\.?$/i
const limpiar = (t) => {
  const s = String(t ?? '').replace(/\\\|/g, '|').replace(/\*\*|`/g, '').replace(/\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '$2').trim()
  return VACIO.test(s) ? '' : s
}

/** El texto pegado → filas con las claves de COLUMNAS_PROSPECTOS. Entiende la
 *  tabla con barras, la que se copia ya dibujada (tabuladores) y un CSV, con o
 *  sin texto alrededor. */
export function leerPegado(texto) {
  const lineas = String(texto || '').split(/\r?\n/)
  const partir = lineas.some(l => (l.match(/\|/g) || []).length >= 2)
    ? lineas.filter(l => l.includes('|')).map(l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/))
    : lineas.some(l => l.includes('\t')) ? lineas.filter(l => l.includes('\t')).map(l => l.split('\t')) : partirCSV(texto)
  return filasDe(partir)
}

/** Las celdas ya partidas (de lo pegado o de un CSV) → filas con sus claves. */
export function filasDe(tabla) {
  const filas = []
  let claves = null
  for (const celdas of tabla) {
    if (celdas.every(c => /^\s*:?-*:?\s*$/.test(c))) continue
    const k = encabezados(celdas, !claves)
    if (k.includes('nombre')) { claves = k; continue }
    // Una tabla que no trae médicos (el resumen del final) se ignora.
    if (!claves || celdas.length < claves.length / 2) continue
    const f = {}
    claves.forEach((c, i) => { f[c] = f[c] || limpiar(celdas[i]) })
    // Los apellidos, si vienen en su propia columna.
    f.nombre = [f.nombre, ...claves.filter(c => /^((primer|segundo)_)?apellidos?(_(paterno|materno))?$/.test(c)).map(c => f[c])].filter(Boolean).join(' ')
    if (!f.nombre && !f.cedula) continue
    for (const c of ['cedula', 'cedula_especialidad']) if (f[c]) f[c] = f[c].replace(/(\d)[ ,.](?=\d)/g, '$1').match(/\d{7,8}/)?.[0] || (/^\d+$/.test(f[c]) ? f[c] : '')
    if (f.institucion) f.notas = [f.notas, `Institución: ${f.institucion}`].filter(Boolean).join(' · ')
    // «Estado» a veces es el de la verificación.
    if (sepDe(f.estado)) { f.sep = f.sep || f.estado; delete f.estado }
    if (f.estado) f.estado = ESTADOS_MX.find(e => normalizar(e) === normalizar(f.estado)) || f.estado
    filas.push(f)
  }
  return filas
}

/** La tabla de la SEP: trae cédulas y nada de su consulta. Solo completa fichas. */
export const esDeSep = (fila) => ['sep', 'cedula', 'cedula_especialidad'].some(k => k in fila)
  && (!('especialidad' in fila) || 'sep' in fila)
  && !['telefono', 'whatsapp', 'atiende', 'doctoralia', 'precio_consulta'].some(k => k in fila)

/** La ficha que ya es de este médico, o null.
 *  - misma cédula: seguro;
 *  - mismo nombre, sin cédulas ni estados que se contradigan;
 *  - en la tabla de la SEP (`soloCedulas`) el nombre viene completo y en
 *    Doctoralia no: basta con que uno contenga al otro, si solo hay uno así. */
export function fichaDe(lista, p, soloCedulas = false) {
  const suyas = [p.cedula, p.cedulaEspecialidad].filter(Boolean)
  const porCedula = lista.find(x => [x.cedula, x.cedulaEspecialidad].some(c => c && suyas.includes(c)))
  if (porCedula) return porCedula
  const clave = claveNombre(p.nombre)
  const palabras = clave.split(' ')
  if (palabras.length < 2) return null
  const posibles = lista.filter(x => !(x.cedula && p.cedula) && !(x.estado && p.estado && x.estado !== p.estado))
  const iguales = posibles.filter(x => claveNombre(x.nombre) === clave)
  if (iguales.length || !soloCedulas) return iguales.length === 1 ? iguales[0] : null
  const parecidos = posibles.filter(x => {
    const suyo = claveNombre(x.nombre).split(' ')
    const [corto, largo] = suyo.length < palabras.length ? [suyo, palabras] : [palabras, suyo]
    return corto.length >= 2 && corto.every(t => largo.includes(t))
  })
  return parecidos.length === 1 ? parecidos[0] : null
}

const NOMBRES = {
  cedula: 'cédula', cedulaEspecialidad: 'cédula de especialidad', sep: 'resultado de la SEP', telefono: 'teléfono', whatsapp: 'WhatsApp', email: 'correo',
  atiende: 'dónde atiende', calculo: 'su consulta', senales: 'señales', notas: 'notas', ciudad: 'ciudad', estado: 'estado', especialidad: 'especialidad',
}
const vacio = (v) => v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length)

/** Lo que la fila le agrega a una ficha que ya existe: { cambio, que }. Solo
 *  llena huecos; las notas se suman. */
export function completar(ya, p) {
  const cambio = {}
  for (const k of Object.keys(p)) {
    if (['nombre', 'revision', 'motivo', 'responsable', 'calculo', 'senales', 'notas', 'especialidad', 'sep', 'cedulaValidada', 'ingresoMensual', 'ingresoComo'].includes(k)) continue
    if (vacio(ya[k]) && !vacio(p[k])) cambio[k] = p[k]
  }
  if (p.especialidad !== 'otra' && (!ya.especialidad || ya.especialidad === 'otra')) cambio.especialidad = p.especialidad
  if (p.sep && p.sep !== ya.sep && !ya.cedulaValidada) Object.assign(cambio, { sep: p.sep, cedulaValidada: p.cedulaValidada })
  if (p.notas && !String(ya.notas || '').includes(p.notas)) cambio.notas = [ya.notas, p.notas].filter(Boolean).join('\n')
  if (p.calculo) {
    const nuevos = Object.entries(p.calculo).filter(([k, v]) => !vacio(v) && vacio(ya.calculo?.[k]))
    if (nuevos.length) {
      const calculo = { ...p.calculo, ...ya.calculo, ...Object.fromEntries(nuevos) }
      calculo.ocupacion = ocupacionDe(calculo) ?? calculo.ocupacion
      cambio.calculo = calculo
      const i = calcularIngreso(calculo)
      if (i.total && !Number(ya.ingresoMensual)) Object.assign(cambio, { ingresoMensual: i.total, ingresoComo: i.texto })
    }
  }
  const senales = SENALES.filter(s => Number.isInteger(p.senales?.[s.id]) && !Number.isInteger(ya.senales?.[s.id]))
  if (senales.length) cambio.senales = { ...ya.senales, ...Object.fromEntries(senales.map(s => [s.id, p.senales[s.id]])) }
  const que = Object.keys(cambio).filter(k => !['cedulaValidada', 'ingresoMensual', 'ingresoComo'].includes(k)).map(k => NOMBRES[k] || k)
  // El motivo que se escribió solo («Falta: …») se pone al día.
  if (que.length && ya.revision === 'pendiente' && /^Falta: /.test(ya.motivo || '')) {
    const falta = faltantes({ ...ya, ...cambio })
    cambio.motivo = falta.length ? `Falta: ${falta.join(', ')}` : 'Listo para revisar'
  }
  return { cambio, que }
}

