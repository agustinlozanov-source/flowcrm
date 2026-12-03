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
  ingresoComo: '',        // cómo se estimó
  fuentes: '',            // enlaces que respaldan la ficha, uno por renglón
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

/* ── Importar por CSV ──────────────────────────────────────────────────── */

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
  ['fuentes', 'Fuentes'],
  ['revision', 'Revisión (aceptado/pendiente/descartado)'],
  ['motivo', 'Motivo'],
  ['responsable', 'Correo del responsable'],
]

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
export function filaAProspecto(fila, miembros = []) {
  const v = (k) => String(fila[k] ?? '').trim()
  const revision = normalizar(v('revision'))
  const correoResp = v('responsable').toLowerCase()
  const resp = correoResp ? miembros.find(m => String(m.email || '').toLowerCase() === correoResp) : null
  const p = {
    ...PROSPECTO_VACIO,
    nombre: v('nombre'),
    especialidad: especialidadDe(v('especialidad')) || 'otra',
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
    fuentes: v('fuentes'),
    revision: ['aceptado', 'pendiente', 'descartado'].includes(revision) ? revision : 'pendiente',
    motivo: v('motivo'),
    responsable: resp?.id || '',
  }
  const problemas = []
  if (!p.nombre) problemas.push('sin nombre')
  if (p.cedula && !cedulaValida(p.cedula)) problemas.push('cédula con formato raro')
  if (correoResp && !resp) problemas.push(`no hay nadie del equipo con el correo ${correoResp}`)
  if (pideMotivo(p.revision) && !p.motivo) p.motivo = p.revision === 'pendiente' ? `Falta: ${faltantes(p).join(', ') || 'revisar'}` : ''
  if (p.revision === 'descartado' && !p.motivo) problemas.push('descartado sin motivo')
  return { p, problemas }
}
