/* Prospección: la base de médicos que el equipo investiga antes de que nadie
 * les venda nada.
 *
 * Vive aparte de los leads a propósito (organizations/{orgId}/prospectos). Un
 * lead está en un embudo, cuenta en los números del mes, entra al Scorecard y
 * al Gerente; un prospecto todavía no es nada de eso. Mezclarlos inflaba todo y
 * llenaba el inbox de gente que nunca escribió. Un prospecto se vuelve lead
 * solo cuando alguien lo pasa a un embudo a propósito.
 *
 * Es el puente al modelo de la v2 (docs/modelo-de-datos.md en la rama
 * contactos-y-oportunidades): «el contacto es la persona, no lleva embudo».
 * Cuando llegue la v2, estas fichas se vuelven contactos tal cual.
 *
 * La unidad es el médico, no la clínica: él decide. La clínica es un dato de
 * su ficha («dónde atiende»), y su teléfono sirve cuando no hay contacto
 * directo.
 */
import { normalizar } from './csv.js'

export const ESPECIALIDADES = [
  { id: 'cardiologia', nombre: 'Cardiología' },
  { id: 'ginecologia', nombre: 'Ginecología y obstetricia' },
  { id: 'pediatria', nombre: 'Pediatría' },
  { id: 'estetica', nombre: 'Medicina estética' },
  { id: 'oftalmologia', nombre: 'Oftalmología' },
  { id: 'otra', nombre: 'Otra' },
]
export const nombreEspecialidad = (id) => ESPECIALIDADES.find(e => e.id === id)?.nombre || id || '—'

/* Los tres resultados del diagrama del equipo. Pendiente y Descartado van
 * siempre con motivo: sin motivo, en un mes nadie sabe por qué se dejó a
 * alguien fuera ni qué dato faltaba. */
export const REVISION = [
  { id: 'pendiente', nombre: 'Pendiente', ayuda: 'Falta un dato', tono: 'ambar' },
  { id: 'aceptado', nombre: 'Aceptado', ayuda: 'Cumple y no está repetido', tono: 'verde' },
  { id: 'descartado', nombre: 'Descartado', ayuda: 'No cumple', tono: 'rojo' },
]
export const nombreRevision = (id) => REVISION.find(r => r.id === id)?.nombre || '—'
export const pideMotivo = (id) => id === 'pendiente' || id === 'descartado'

export const ESTADOS_MX = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas',
  'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México',
  'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit',
  'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí',
  'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
]

/** Desde qué rate un médico es candidato. Se cambia en «Ajustes». */
export const RATE_MINIMO = 65

/** La cédula, solo dígitos. Las del Registro Nacional de Profesionistas
 *  tienen de 7 a 8. */
export const limpiarCedula = (c) => String(c ?? '').replace(/\D/g, '')
export const cedulaValida = (c) => /^\d{7,8}$/.test(limpiarCedula(c))

/** El id del documento cuando hay cédula: así dos personas no pueden dar de
 *  alta al mismo médico ni aunque lo hagan al mismo tiempo. */
export const idPorCedula = (c) => `ced_${limpiarCedula(c)}`

/** Nombre comparable: sin acentos, sin títulos y sin espacios de sobra. «Dr.
 *  José Pérez» y «JOSE PEREZ» son la misma persona. */
export const claveNombre = (n) =>
  normalizar(n).replace(/\b(dr|dra|doctor|doctora|lic)\.?\s+/g, '').replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim()

export const claveTelefono = (t) => {
  const d = String(t ?? '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : ''
}

export const PROSPECTO_VACIO = {
  tratamiento: '',        // Dr. o Dra.: la invitación va dirigida así
  nombre: '',
  foto: '',               // sale en la portada de su invitación
  especialidad: 'cardiologia',
  estado: '',
  ciudad: '',
  cedula: '',             // la de Medicina
  cedulaEspecialidad: '',
  sep: '',                // en qué quedó la consulta (ver SEP)
  cedulaValidada: false,  // sale de `sep`: solo «Verificado» la valida
  atiende: '',            // clínica u hospital donde atiende
  telefono: '',           // contacto directo
  whatsapp: '',
  email: '',
  telefonoClinica: '',    // cuando no hay contacto directo
  sitio: '',
  instagram: '',
  facebook: '',
  linkedin: '',
  doctoralia: '',
  ingresoMensual: '',     // estimado, en pesos
  ingresoComo: '',        // cómo se estimó (lo escribe la calculadora)
  calculo: null,          // los datos de la calculadora, para poder retomarla
  senales: {},            // { servicios, redes, google, consultorio }: 0, 1 o 2
  atencion: null,         // la prueba de WhatsApp (ver src/lib/atencion.js)
  // Las fuentes, cada una en su lugar. Antes era un solo cuadro de texto y
  // terminaba siendo un montón de enlaces sin saber cuál respaldaba qué.
  fuenteSep: '',          // la consulta de la cédula en la SEP
  fuenteMaps: '',         // Google Maps o la ficha del establecimiento
  fuentesOtras: [],       // [{ etiqueta, url }]
  fuentes: '',            // formato viejo; se muestra dentro de «otras»
  revision: 'pendiente',
  motivo: '',
  responsable: '',        // uid de alguien del equipo
  notas: '',
}

/* En qué quedó la consulta en el Registro Nacional de Profesionistas. */
export const SEP = [
  { id: '', nombre: 'Sin consultar' },
  { id: 'verificado', nombre: 'Verificado: Medicina y especialidad' },
  { id: 'parcial', nombre: 'Parcial: falta la de especialidad' },
  { id: 'por_confirmar', nombre: 'Por confirmar: hay homónimos' },
  { id: 'sin_resultado', nombre: 'Sin resultado' },
]
export const sepDe = (v) => {
  const t = normalizar(v)
  return t.includes('parcial') ? 'parcial' : t.includes('confirmar') ? 'por_confirmar' : t.startsWith('sin resultado') ? 'sin_resultado' : t.startsWith('verificad') ? 'verificado' : ''
}

/** Lo que falta para poder aceptar a alguien. Sale en la ficha para que el
 *  buscador sepa qué le queda por investigar. */
export function faltantes(p) {
  const f = []
  if (!String(p.nombre || '').trim()) f.push('nombre')
  if (!cedulaValida(p.cedula)) f.push('cédula')
  // En medicina estética basta la de Medicina: muchos no tienen especialidad.
  else if (!p.cedulaValidada && !(p.especialidad === 'estetica' && p.sep === 'parcial')) f.push(p.sep === 'parcial' ? 'confirmar su especialidad en la SEP' : 'validar la cédula en la SEP')
  if (!String(p.ciudad || '').trim()) f.push('ciudad')
  if (!claveTelefono(p.telefono) && !claveTelefono(p.whatsapp) && !String(p.email || '').trim() && !claveTelefono(p.telefonoClinica)) f.push('un medio de contacto')
  // Las fichas de antes del rate traen su ingreso estimado: con eso basta.
  if (perfilDe(p).rate === null && !Number(p.ingresoMensual)) f.push('completar su perfil')
  return f
}

/* ── Especialidades ──────────────────────────────────────────────────────
 * Las cinco del objetivo vienen de fábrica; el equipo agrega las que haga
 * falta desde la misma lista (botón «+»), y se guardan en la organización
 * para que todos usen la misma. */
export const slugEspecialidad = (nombre) =>
  'x_' + normalizar(nombre).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)

export function todasLasEspecialidades(extra = []) {
  const base = ESPECIALIDADES.filter(e => e.id !== 'otra')
  const propias = (extra || []).filter(e => e?.id && !base.some(b => b.id === e.id))
  return [...base, ...propias, ESPECIALIDADES.find(e => e.id === 'otra')]
}

/* ── El perfil del médico ──────────────────────────────────────────────────
 *
 * Con pocos datos se sabe si alguien es candidato. Antes se pedía estimar todo
 * lo que gana, cirugía por cirugía, y eso frenaba la prospección. Ahora:
 *
 *   consultas al mes = horas a la semana × (60 ÷ minutos por cita)
 *                      × ocupación × 4.33 semanas
 *
 *   rate (0 a 100) = su consulta (30: la mitad por precio, la mitad por lo que
 *                    factura) + servicios (25) + redes (15) + Google (15)
 *                    + consultorio (15)
 *
 * El rate dice si puede pagar. Su agenda dice de qué hablarle: llenarla o
 * crecer. Los puntos son el punto de partida; se ajustan con casos reales. */
export const CALCULO_VACIO = { precioConsulta: '', horasSemana: '', minutos: 30, cuposLibres: '', ocupacion: '', precioCirugia: '', procedimientos: [], otros: [] }

/* De cada 100 consultas, cuántas terminan en cirugía. No hay estadística
 * nacional: cada número sale de un consultorio real y solo se usa en su
 * especialidad. Es un aproximado para conocer al médico; no entra en el rate. */
export const CIRUGIAS_POR_100 = { oftalmologia: 8 }

/* Cuando no se ven sus cupos: qué tan llena está su agenda según cuándo es la
 * próxima cita libre. */
export const GUIA_OCUPACION = [
  { cuando: 'Hoy o mañana', ocupacion: 45 },
  { cuando: 'En 2 a 4 días', ocupacion: 65 },
  { cuando: 'En 5 días o más', ocupacion: 85 },
]

export const DONDE_BUSCAR = {
  procedimientos: 'Incluye lo que opera en hospitales.',
  otros: 'Estudios, consultas en otra sede, asesorías, ventas de producto.',
}

export const SENALES = [
  { id: 'servicios', nombre: 'Servicios', puntos: 25, niveles: ['Solo consulta', 'Procedimientos menores', 'Cirugías o tratamientos de $20,000 o más'] },
  { id: 'redes', nombre: 'Redes', puntos: 15, niveles: ['No tiene o están quietas', 'Activas', 'Muy cuidadas o con anuncios'] },
  { id: 'google', nombre: 'Google', puntos: 15, niveles: ['Pocas reseñas o nota baja', '20 reseñas o más, de 4.3 en adelante', '50 reseñas o más, de 4.7 en adelante'] },
  { id: 'consultorio', nombre: 'Consultorio', puntos: 15, niveles: ['Compartido o no se ve', 'Propio', 'Propio con personal, o varias sedes'] },
]

export const PERFILES = {
  agenda: { nombre: 'Llenar agenda', ayuda: 'Tiene espacios libres: se le habla de llenar su consulta.' },
  crecer: { nombre: 'Crecer', ayuda: 'Su agenda está casi llena: se le habla de más tratamientos, otra sede o equipo.' },
}
const AGENDA_LLENA = 70 // % ocupado desde el que se le habla de crecer

/** Dónde mirar cada cosa, ya con el nombre del médico escrito. */
export function buscarEn(p, especialidad = '') {
  const q = (...t) => encodeURIComponent(t.filter(Boolean).join(' '))
  const google = (...t) => `https://www.google.com/search?q=${q(...t)}`
  const propio = (u) => (/^https?:\/\//i.test(u || '') ? u : '')
  return {
    doctoralia: propio(p.doctoralia) || google(p.nombre, p.ciudad, 'Doctoralia'),
    servicios: [['Su sitio', propio(p.sitio) || google(p.nombre, especialidad, p.ciudad)]],
    redes: [
      ['Redes', propio(p.instagram) || propio(p.facebook) || google(p.nombre, especialidad, 'Instagram Facebook')],
      ['Anuncios', `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=MX&q=${q(p.nombre)}`],
    ],
    google: [['Maps', propio(p.fuenteMaps) || `https://www.google.com/maps/search/?api=1&query=${q(p.nombre, especialidad, p.ciudad)}`]],
  }
}

const num = (v) => Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0

const cuposSemana = (c) => num(c.horasSemana) * (60 / (num(c.minutos) || 30))

/** La ocupación según los cupos libres de los próximos 7 días. null si no se sabe. */
export function ocupacionDe(c) {
  const cupos = cuposSemana(c)
  if (!cupos || String(c.cuposLibres ?? '') === '') return null
  return Math.round(Math.max(0, 1 - num(c.cuposLibres) / cupos) * 100)
}

/** El perfil completo. `rate` es null hasta tener todo; `tipo` y `agenda` salen
 *  en cuanto está la consulta. */
export function perfilDe(p) {
  const c = p?.calculo || {}
  const s = p?.senales || {}
  const precio = num(c.precioConsulta)
  const faltan = []
  if (!precio) faltan.push('precio de consulta')
  if (!num(c.horasSemana)) faltan.push('horas por semana')
  if (String(c.ocupacion ?? '') === '') faltan.push('cupos libres')
  let agenda = null
  if (!faltan.length) {
    const { deConsultas: factura, consultasMes } = calcularIngreso(c)
    const cirugias = Math.round(consultasMes * (CIRUGIAS_POR_100[p.especialidad] || 0) / 100)
    agenda = { ocupacion: num(c.ocupacion), factura, cirugias, deCirugias: cirugias * num(c.precioCirugia), vacio: Math.max(0, cuposSemana(c) * 4.33 * precio - factura) }
  }
  for (const x of SENALES) if (!Number.isInteger(s[x.id])) faltan.push(x.id === 'google' ? x.nombre : x.nombre.toLowerCase())
  const tramo = (v, desde, hasta) => Math.min(1, Math.max(0, (v - desde) / (hasta - desde)))
  const rate = faltan.length ? null : Math.round(
    15 * tramo(precio, 500, 1500) + 15 * tramo(agenda.factura, 0, 300_000) +
    SENALES.reduce((t, x) => t + x.puntos * s[x.id] / 2, 0))
  return { rate, faltan, agenda, tipo: agenda ? (agenda.ocupacion >= AGENDA_LLENA ? 'crecer' : 'agenda') : '' }
}

export function calcularIngreso(c = {}) {
  const consultasMes = Math.round(num(c.horasSemana) * (60 / (num(c.minutos) || 30)) * (num(c.ocupacion) / 100) * 4.33)
  const deConsultas = consultasMes * num(c.precioConsulta)
  const filas = (lista) => (lista || []).filter(x => x?.nombre || num(x?.precio)).map(x => ({
    nombre: x.nombre || 'Sin nombre', precio: num(x.precio), alMes: num(x.alMes), donde: x.donde || '', total: num(x.precio) * num(x.alMes),
  }))
  const procedimientos = filas(c.procedimientos)
  const otros = filas(c.otros)
  const deProcedimientos = procedimientos.reduce((t, x) => t + x.total, 0)
  const deOtros = otros.reduce((t, x) => t + x.total, 0)
  const total = Math.round(deConsultas + deProcedimientos + deOtros)
  const $ = (n) => '$' + Math.round(n).toLocaleString('es-MX')
  const partes = []
  if (consultasMes) partes.push(`Consultas: ${num(c.horasSemana)} h/semana × ${Math.round(60 / (num(c.minutos) || 30) * 10) / 10} por hora × ${num(c.ocupacion)}% × 4.33 = ${consultasMes.toLocaleString('es-MX')} al mes × ${$(num(c.precioConsulta))} = ${$(deConsultas)}`)
  for (const x of [...procedimientos, ...otros]) if (x.total) partes.push(`${x.nombre}${x.donde ? ` (${x.donde})` : ''}: ${x.alMes} al mes × ${$(x.precio)} = ${$(x.total)}`)
  return { total, consultasMes, deConsultas, deProcedimientos, deOtros, procedimientos, otros, texto: partes.join(' + ') }
}

/* ── Importar por CSV ──────────────────────────────────────────────────── */

export const etapaContactado = (etapas) => etapas.find(e => /contactad/i.test(e.name))

/** La etapa que le toca al médico: la configurada en Ajustes si es de este
 *  embudo; si no, la primera, o «Contactado» cuando ya respondió. */
export function etapaPara(etapas, respondio, cfg) {
  const elegida = etapas.find(e => e.id === (respondio ? cfg?.respondio : cfg?.enviada))
  return elegida || (respondio && etapaContactado(etapas)) || etapas[0]
}

export const COLUMNAS_PROSPECTOS = [
  ['nombre', 'Nombre completo'],
  ['especialidad', 'Especialidad'],
  ['estado', 'Estado'],
  ['ciudad', 'Ciudad'],
  ['cedula', 'Cédula'],
  ['cedula_validada', 'Cédula validada (sí/no)'],
  ['atiende', 'Dónde atiende'],
  ['telefono', 'Teléfono'],
  ['whatsapp', 'WhatsApp'],
  ['email', 'Correo'],
  ['telefono_clinica', 'Teléfono de la clínica'],
  ['sitio', 'Sitio web'],
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['linkedin', 'LinkedIn'],
  ['doctoralia', 'Doctoralia'],
  ['ingreso_mensual', 'Ingreso mensual estimado'],
  ['ingreso_como', 'Cómo se estimó'],
  ['fuente_sep', 'Fuente SEP'],
  ['fuente_maps', 'Fuente Google Maps'],
  ['fuentes', 'Otras fuentes'],
  ['revision', 'Revisión (aceptado/pendiente/descartado)'],
  ['motivo', 'Motivo'],
  ['responsable', 'Correo del responsable'],
  ['tratamiento', 'Tratamiento (Dr./Dra.)'],
  ['notas', 'Notas'],
  ['precio_consulta', 'Precio de consulta'],
  ['horas_semana', 'Horas de consulta por semana'],
  ['minutos_cita', 'Minutos por cita'],
  ['cupos_libres', 'Cupos libres en 7 días'],
  ['ocupacion', 'Ocupación (%)'],
  ...SENALES.map(s => [s.id, `${s.nombre} (bajo/medio/alto)`]),
  ['cedula_especialidad', 'Cédula de especialidad'],
  ['sep', 'Resultado en la SEP'],
]
const NIVELES = ['bajo', 'medio', 'alto']

/** Un prospecto → su fila, en el orden de COLUMNAS_PROSPECTOS. Es el camino de
 *  regreso de `filaAProspecto`: lo que se exporta se puede volver a importar. */
export function prospectoAFila(p, { miembros = [], especialidades = [] } = {}) {
  const v = {
    ...p,
    especialidad: especialidades.find(e => e.id === p.especialidad)?.nombre || nombreEspecialidad(p.especialidad),
    cedula_validada: p.cedulaValidada ? 'sí' : 'no',
    cedula_especialidad: p.cedulaEspecialidad,
    sep: p.sep ? SEP.find(x => x.id === p.sep)?.nombre.split(':')[0] : '',
    telefono_clinica: p.telefonoClinica,
    ingreso_mensual: p.ingresoMensual,
    ingreso_como: p.ingresoComo,
    fuente_sep: p.fuenteSep,
    fuente_maps: p.fuenteMaps,
    fuentes: (p.fuentesOtras || []).map(f => f.url).filter(Boolean).join(' '),
    responsable: miembros.find(m => m.id === p.responsable)?.email || '',
    precio_consulta: p.calculo?.precioConsulta,
    horas_semana: p.calculo?.horasSemana,
    minutos_cita: p.calculo?.minutos,
    cupos_libres: p.calculo?.cuposLibres,
    ocupacion: p.calculo?.ocupacion,
    ...Object.fromEntries(SENALES.map(s => [s.id, NIVELES[p.senales?.[s.id]]])),
  }
  return COLUMNAS_PROSPECTOS.map(([k]) => v[k] ?? '')
}

const cifra = (t) => t.replace(/[^\d.]/g, '')
const siNo = (v) => /^(s[ií]|si|yes|y|1|true|x)$/i.test(String(v || '').trim())

function especialidadDe(v) {
  const t = normalizar(v)
  if (!t) return ''
  if (t.includes('cardio')) return 'cardiologia'
  if (t.includes('gineco') || t.includes('obstet')) return 'ginecologia'
  if (t.includes('pediat')) return 'pediatria'
  if (t.includes('estet')) return 'estetica'
  if (t.includes('oftalm')) return 'oftalmologia'
  return 'otra'
}

/** Una fila del CSV → prospecto. Devuelve también los problemas de esa fila. */
export function filaAProspecto(fila, miembros = [], especialidades = []) {
  const v = (k) => String(fila[k] ?? '').trim()
  const revision = normalizar(v('revision'))
  const correoResp = v('responsable').toLowerCase()
  const sep = sepDe(v('sep')) || (siNo(v('cedula_validada')) ? 'verificado' : '')
  const resp = correoResp ? miembros.find(m => String(m.email || '').toLowerCase() === correoResp) : null
  const p = {
    ...PROSPECTO_VACIO,
    nombre: v('nombre'),
    // Primero el nombre exacto: así se reconocen las que agregó el equipo.
    especialidad: especialidades.find(e => normalizar(e.nombre) === normalizar(v('especialidad')))?.id || especialidadDe(v('especialidad')) || 'otra',
    estado: v('estado'),
    ciudad: v('ciudad'),
    cedula: limpiarCedula(v('cedula')),
    cedulaEspecialidad: limpiarCedula(v('cedula_especialidad')),
    sep,
    cedulaValidada: sep === 'verificado',
    atiende: v('atiende'),
    telefono: v('telefono'),
    whatsapp: v('whatsapp'),
    email: v('email').toLowerCase(),
    telefonoClinica: v('telefono_clinica'),
    sitio: v('sitio'),
    instagram: v('instagram'),
    facebook: v('facebook'),
    linkedin: v('linkedin'),
    doctoralia: v('doctoralia'),
    ingresoMensual: Number(v('ingreso_mensual').replace(/[^\d.]/g, '')) || '',
    ingresoComo: v('ingreso_como'),
    fuenteSep: v('fuente_sep'),
    fuenteMaps: v('fuente_maps'),
    fuentesOtras: v('fuentes').split(/[\s,;]+/).filter(u => /^https?:\/\//i.test(u)).map(url => ({ etiqueta: '', url })),
    revision: ['aceptado', 'pendiente', 'descartado'].includes(revision) ? revision : 'pendiente',
    motivo: v('motivo'),
    responsable: resp?.id || '',
    tratamiento: /^dra/i.test(v('tratamiento')) ? 'Dra.' : /^dr/i.test(v('tratamiento')) ? 'Dr.' : '',
    notas: v('notas'),
  }
  const calculo = { ...CALCULO_VACIO, precioConsulta: cifra(v('precio_consulta')), horasSemana: cifra(v('horas_semana')), minutos: cifra(v('minutos_cita')) || 30, cuposLibres: cifra(v('cupos_libres')), ocupacion: cifra(v('ocupacion')) }
  calculo.ocupacion = ocupacionDe(calculo) ?? calculo.ocupacion
  if (calculo.precioConsulta || calculo.horasSemana) {
    p.calculo = calculo
    const i = calcularIngreso(calculo)
    if (!p.ingresoMensual && i.total) Object.assign(p, { ingresoMensual: i.total, ingresoComo: i.texto })
  }
  p.senales = Object.fromEntries(SENALES.map(s => [s.id, NIVELES.indexOf(normalizar(v(s.id)))]).filter(([, n]) => n >= 0))
  const problemas = []
  if (!p.nombre) problemas.push('sin nombre')
  if (p.cedula && !cedulaValida(p.cedula)) problemas.push('cédula con formato raro')
  if (correoResp && !resp) problemas.push(`no hay nadie del equipo con el correo ${correoResp}`)
  if (pideMotivo(p.revision) && !p.motivo) p.motivo = p.revision === 'pendiente' ? `Falta: ${faltantes(p).join(', ') || 'revisar'}` : ''
  if (p.revision === 'descartado' && !p.motivo) problemas.push('descartado sin motivo')
  return { p, problemas }
}
