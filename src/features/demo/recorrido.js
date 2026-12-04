/* El recorrido del demo, en orden. Cada punto señala algo que ya existe en la
 * pantalla real: `objetivo` es el data-guia del elemento, más un selector
 * adentro si hace falta. Agregar una pantalla es agregar puntos aquí y poner
 * el data-guia donde corresponda. */
export const RECORRIDO = [
  {
    pantalla: 'Inbox', ruta: '/inbox', busca: '?lead=ejemplo-carmen', objetivo: '[data-guia="conversacion"]',
    titulo: 'Anoche a las 9:47, Carmen preguntó por una cirugía para su mamá',
    ve: 'El agente le contestó, le dio el precio de la valoración y le dejó su cita. El consultorio ya estaba cerrado.',
    importa: 'Quien pregunta de noche puede estar escribiéndole a varios médicos. A Carmen ya le contestó usted.',
  },
  {
    pantalla: 'Inbox', ruta: '/inbox', busca: '?lead=ejemplo-carmen', objetivo: '[data-guia="pausar-agente"]',
    titulo: 'Su equipo puede entrar cuando quiera',
    ve: 'Con «Pausar agente», el agente deja de contestar en esta conversación y sigue una persona.',
    importa: 'Usted decide qué conversaciones atiende el agente y cuáles atiende su equipo.',
  },
  {
    pantalla: 'Inbox', ruta: '/inbox', busca: '?lead=ejemplo-jorge', objetivo: '[data-guia="conversacion"]',
    titulo: 'Una urgencia pasa a una persona',
    ve: 'Jorge ve destellos desde ayer. El agente le dijo que no esperara y avisó al consultorio para que le llamen.',
    importa: 'Su equipo ve primero al paciente que no puede esperar.',
  },
  {
    pantalla: 'Inbox', ruta: '/inbox', objetivo: '[data-guia="lista-conversaciones"]',
    titulo: 'Todos sus mensajes llegan a esta lista',
    ve: 'WhatsApp, Instagram y Messenger juntos, con el más reciente arriba.',
    importa: 'Las conversaciones se quedan en su consultorio, aunque cambie la persona que contesta.',
    prueba: 'Abra la conversación que quiera. Todos estos pacientes son inventados.',
  },
  {
    pantalla: 'Pipeline', ruta: '/pipeline', objetivo: '[data-guia="columna-calentamiento"]',
    titulo: 'En calentamiento: los que apenas preguntan',
    ve: 'Cada tarjeta es un paciente que escribió. El agente les contesta y les ofrece cita.',
    importa: 'Aquí su equipo no tiene que hacer nada todavía.',
  },
  {
    pantalla: 'Pipeline', ruta: '/pipeline', objetivo: '[data-guia="tarjeta-ejemplo-sofia"] .pv2-score',
    titulo: 'El número dice qué tan interesado está',
    ve: 'Va de 0 a 100 y sube con la conversación. Sofía tiene 64: preguntó el precio y quiere operarse pronto.',
    importa: 'Su equipo sabe a quién buscar primero.',
    prueba: 'Abra la tarjeta de Sofía para ver su información.',
  },
  {
    pantalla: 'Pipeline', ruta: '/pipeline', objetivo: '[data-guia="columna-handoff"]',
    titulo: 'Handoff: aquí entra su equipo',
    ve: 'Pacientes que ya tienen cita o que necesitan que una persona les llame. Aquí están Carmen y Jorge.',
    importa: 'Es la lista de trabajo de su recepción para hoy.',
  },
  {
    pantalla: 'Pipeline', ruta: '/pipeline', objetivo: '[data-guia="columna-cierre"]',
    titulo: 'Cierre: ya vinieron, y algunos no han regresado',
    ve: 'Rosa Elena vino a valoración y su cirugía de catarata sigue pendiente. «Potencial» suma lo que falta de cada paciente.',
    importa: 'Ya confiaron en usted. Muchas veces solo falta que alguien les llame.',
    prueba: 'Abra a Rosa Elena y busque su cirugía en las oportunidades.',
  },
]
