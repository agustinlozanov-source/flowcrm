/* Una invitación de ejemplo para revisar el diseño en desarrollo
 * (/invitacion/muestra/muestra). Datos inventados. */
import { gancho, OPORTUNIDAD_BASE, PROPUESTA_BASE, PRUEBA_BASE } from '@/lib/invitacion'

const medico = { tratamiento: 'Dra.', nombre: 'Ana López Ruiz', especialidad: 'oftalmologia', atiende: 'Centro Oftalmológico del Valle', ciudad: 'Monterrey', estado: 'Nuevo León', ingresoMensual: 3500000 }

export default {
  codigo: 'INV-K7P2X',
  fecha: '2 de diciembre de 2026',
  medico,
  gancho: gancho('sin_seguimiento', medico),
  costo: OPORTUNIDAD_BASE,
  propuesta: PROPUESTA_BASE,
  prueba: PRUEBA_BASE,
  cotizacion: { incluir: true, moneda: 'MXN', vigencia: '30 días', nota: 'Precios más IVA.', partidas: [
    { concepto: 'Implementación del motor comercial', detalle: 'Diagnóstico, configuración del asistente y capacitación del equipo', precio: 9490 },
    { concepto: 'Plan mensual', detalle: 'Asistente, CRM y tablero semanal', precio: 5500 },
  ] },
  video: 'https://example.com/video',
  ctas: { agente: '+15026600025', asesor: '+5218680000000' },
  asesor: { nombre: 'Agustín Lozano', puesto: 'Director', correo: 'agustin.lozano@flowhub.team', whatsapp: '+52 868 000 0000', linkedin: 'https://www.linkedin.com/in/ejemplo', foto: '' },
}
