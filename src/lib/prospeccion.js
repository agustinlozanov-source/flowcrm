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

/** El umbral que fijó el equipo para aceptar a alguien. */
export const UMBRAL_INGRESO = 3_000_000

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
  especialidad: 'cardiologia',
  estado: '',
  ciudad: '',
  cedula: '',
  cedulaValidada: false,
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

/** Lo que falta para poder aceptar a alguien. Sale en la ficha para que el
 *  buscador sepa qué le queda por investigar. */
export function faltantes(p) {
  const f = []
  if (!String(p.nombre || '').trim()) f.push('nombre')
  if (!cedulaValida(p.cedula)) f.push('cédula')
  else if (!p.cedulaValidada) f.push('validar la cédula en la SEP')
  if (!String(p.ciudad || '').trim()) f.push('ciudad')
  if (!claveTelefono(p.telefono) && !claveTelefono(p.whatsapp) && !String(p.email || '').trim() && !claveTelefono(p.telefonoClinica)) f.push('un medio de contacto')
  if (!Number(p.ingresoMensual)) f.push('ingreso estimado')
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

/* ── El ingreso estimado del MÉDICO ───────────────────────────────────────
 *
 * Se estima lo que gana el médico, no la clínica: sus consultas, más las
 * cirugías y procedimientos que hace (también los que opera fuera, en
 * hospitales), más lo demás que cobra. Es lo que dice si puede pagar y cuánto
 * vale para él mejorar.
 *
 *   consultas al mes = horas de consulta a la semana × (60 ÷ minutos por
 *                      consulta) × ocupación × 4.33 semanas
 *   ingreso = consultas al mes × precio de consulta
 *           + Σ procedimientos y cirugías (precio × cuántos al mes)
 *           + Σ otros ingresos (precio × cuántos al mes)
 *
 * La ocupación es lo más difícil de saber; la guía de partida sale de la
 * próxima cita libre en Doctoralia (ver GUIA_OCUPACION). Las referencias por
 * especialidad (precios típicos, cirugías típicas) las va llenando el equipo:
 * con el tiempo son la base de datos de la industria. */
export const CALCULO_VACIO = { precioConsulta: '', horasSemana: '', minutos: 30, ocupacion: 60, procedimientos: [], otros: [] }

/* Regla de partida para la ocupación: qué tan llena está su agenda según
 * cuándo es la próxima cita libre en Doctoralia. Es una guía del equipo para
 * no adivinar; se ajusta con la experiencia. */
export const GUIA_OCUPACION = [
  { cuando: 'Hoy o mañana', ocupacion: 45 },
  { cuando: 'En 2 a 4 días', ocupacion: 65 },
  { cuando: 'En 5 días o más', ocupacion: 85 },
]

/* Dónde encontrar cada dato. Sale junto a cada campo de la calculadora. */
export const DONDE_BUSCAR = {
  precioConsulta: 'Doctoralia muestra el precio en el perfil. Si no, su sitio, o una llamada como paciente.',
  horasSemana: 'Los horarios de consulta en Doctoralia o en Google Maps. Suma las horas de todas sus sedes.',
  minutos: 'Lo normal es 20 a 30. Si en Doctoralia los horarios libres van cada 20 minutos, son 20.',
  ocupacion: 'Mira cuándo es la próxima cita libre en Doctoralia y usa la guía.',
  procedimientos: 'Sus servicios en Doctoralia (muchos traen precio), su sitio, y sus redes: los antes y después dicen qué opera y qué tan seguido. Incluye lo que opera en hospitales.',
  otros: 'Estudios, consultas en otra sede, asesorías, ventas de producto.',
}

const num = (v) => Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0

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
]

/** Un prospecto → su fila, en el orden de COLUMNAS_PROSPECTOS. Es el camino de
 *  regreso de `filaAProspecto`: lo que se exporta se puede volver a importar. */
export function prospectoAFila(p, { miembros = [], especialidades = [] } = {}) {
  const v = {
    ...p,
    especialidad: especialidades.find(e => e.id === p.especialidad)?.nombre || nombreEspecialidad(p.especialidad),
    cedula_validada: p.cedulaValidada ? 'sí' : 'no',
    telefono_clinica: p.telefonoClinica,
    ingreso_mensual: p.ingresoMensual,
    ingreso_como: p.ingresoComo,
    fuente_sep: p.fuenteSep,
    fuente_maps: p.fuenteMaps,
    fuentes: (p.fuentesOtras || []).map(f => f.url).filter(Boolean).join(' '),
    responsable: miembros.find(m => m.id === p.responsable)?.email || '',
  }
  return COLUMNAS_PROSPECTOS.map(([k]) => v[k] ?? '')
}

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
  const resp = correoResp ? miembros.find(m => String(m.email || '').toLowerCase() === correoResp) : null
  const p = {
    ...PROSPECTO_VACIO,
    nombre: v('nombre'),
    // Primero el nombre exacto: así se reconocen las que agregó el equipo.
    especialidad: especialidades.find(e => normalizar(e.nombre) === normalizar(v('especialidad')))?.id || especialidadDe(v('especialidad')) || 'otra',
    estado: v('estado'),
    ciudad: v('ciudad'),
    cedula: limpiarCedula(v('cedula')),
    cedulaValidada: siNo(v('cedula_validada')),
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
  const problemas = []
  if (!p.nombre) problemas.push('sin nombre')
  if (p.cedula && !cedulaValida(p.cedula)) problemas.push('cédula con formato raro')
  if (correoResp && !resp) problemas.push(`no hay nadie del equipo con el correo ${correoResp}`)
  if (pideMotivo(p.revision) && !p.motivo) p.motivo = p.revision === 'pendiente' ? `Falta: ${faltantes(p).join(', ') || 'revisar'}` : ''
  if (p.revision === 'descartado' && !p.motivo) problemas.push('descartado sin motivo')
  return { p, problemas }
}
