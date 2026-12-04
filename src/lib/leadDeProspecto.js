/* El lead que nace de un médico de Prospección. Lo usan la app («Pasar a
 * embudo») y la función que agenda la demo, así que aquí no hay Firebase: las
 * fechas las pone cada quien. */
import { atencionDe, nivelNecesidad } from './atencion.js'
import { PERFILES, claveTelefono, nombreEspecialidad, perfilDe } from './prospeccion.js'

export function leadDeProspecto(p, { pipelineId, stageId, responsable }) {
  const telefono = p.telefono || p.whatsapp || p.telefonoClinica || ''
  return {
    name: p.nombre,
    lastName: '',
    company: p.atiende || '',
    email: p.email || '',
    phone: telefono,
    phoneKey: claveTelefono(telefono),
    address: [p.ciudad, p.estado].filter(Boolean).join(', '),
    value: 0,
    source: 'prospeccion',
    stageId,
    pipelineId,
    score: 0,
    profileB: false,
    systemStage: null,
    discarded: false,
    assignedTo: p.responsable || responsable || null,
    productId: null,
    notes: '',
    prospectoId: p.id,
  }
}

/** Toda la investigación en una nota, para que quien lo trabaje no vuelva a
 *  buscar nada. */
export function resumenDeProspecto(p) {
  const perfil = perfilDe(p)
  const atencion = atencionDe(p)
  return [
    `Viene de Prospección. ${p.especialidadNombre || nombreEspecialidad(p.especialidad)} · ${[p.ciudad, p.estado].filter(Boolean).join(', ')}`,
    p.cedula ? `Cédula ${p.cedula}${p.cedulaValidada ? ' (validada en la SEP)' : ' (sin validar)'}` : '',
    p.cedulaEspecialidad ? `Cédula de especialidad ${p.cedulaEspecialidad}` : '',
    atencion?.hecho ? `Le escribimos como paciente y ${atencion.hecho}.${atencion.puntos !== null ? ` ${nivelNecesidad(atencion.puntos)} (${atencion.puntos} de 100).` : ''}` : '',
    p.atiende ? `Atiende en: ${p.atiende}${p.telefonoClinica ? ` · tel. clínica ${p.telefonoClinica}` : ''}` : '',
    perfil.rate !== null ? `Rate ${perfil.rate} de 100 · ${PERFILES[perfil.tipo].nombre}. ${PERFILES[perfil.tipo].ayuda}` : '',
    p.ingresoMensual ? `Ingreso mensual estimado: $${Number(p.ingresoMensual).toLocaleString('es-MX')}${p.ingresoComo ? ` (${p.ingresoComo})` : ''}` : '',
    [p.sitio, p.instagram, p.facebook, p.linkedin, p.doctoralia].filter(Boolean).join(' · '),
    p.notas || '',
  ].filter(Boolean).join('\n')
}
