/* Los pacientes de ejemplo de la cuenta de demostración.
 *
 * Son documentos de verdad en Firestore, para que las pantallas reales los
 * muestren sin saber que hay un demo. Todos llevan el prefijo `ejemplo-`: así
 * reiniciarlos nunca toca a alguien que escribió de verdad al número de demo.
 *
 * Van sin teléfono a propósito. Un número inventado puede ser de alguien, y
 * con un clic se le estaría llamando. Y van sin `lastInboundAt`, que es lo que
 * mira el rescate automático: sin esa fecha no intenta escribirles.
 */
import {
  collection, doc, getDoc, getDocs, limit, query, where, writeBatch, Timestamp,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { totalesDe, mesMexico } from '@/hooks/useOpportunities'

const PREFIJO = 'ejemplo-'
const EMBUDO = 'ejemplo-oftalmologia'
const ETAPAS = [
  { id: 'ejemplo-etapa-1', name: 'Pregunta general', color: '#6B7280', scoreMin: 0, scoreMax: 39 },
  { id: 'ejemplo-etapa-2', name: 'Interesado', color: '#2E90FA', scoreMin: 40, scoreMax: 69 },
  { id: 'ejemplo-etapa-3', name: 'Listo para agendar', color: '#F79009', scoreMin: 70, scoreMax: 100 },
]
/* Cuántos leads propios puede tener una cuenta antes de negarse a cargar los
 * de ejemplo por primera vez. Protege a un cliente al que se le encienda el
 * extra por error. */
const TOPE_REALES = 30

const MIN = 6e4
const DIA = 864e5
const dia = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

/** A tal hora, tantos días desde hoy. Los días futuros saltan el domingo. */
function a(dias, h, m = 0) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  if (dias > 0 && d.getDay() === 0) d.setDate(d.getDate() + 1)
  d.setHours(h, m, 0, 0)
  return d
}
const hace = (minutos) => new Date(Date.now() - minutos * MIN)
const enPalabras = d => d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })

/* charla: ['p' paciente | 'a' agente, texto]. Los mensajes van separados por un
 * minuto y terminan en `ultimo`. */
function pacientes() {
  const citaCarmen = a(7, 11)
  const consulta = (estado, value = 1200) => ({ name: 'Consulta de valoración', value, kind: 'real', status: estado })
  const pendiente = (name, value) => ({ name, value, kind: 'potencial', status: 'abierta' })
  return [
    /* En calentamiento */
    {
      id: 'sofia', name: 'Sofía', lastName: 'Ramírez', canal: 'instagram', score: 64, ultimo: hace(55),
      ops: [consulta('abierta'), pendiente('Cirugía refractiva', 32000)],
      charla: [
        ['p', 'Hola! cuánto cuesta la operación para dejar de usar lentes?'],
        ['a', 'Hola, Sofía. La cirugía refractiva cuesta entre $28,000 y $36,000 por los dos ojos. El costo exacto se define en la valoración, que es donde la doctora confirma si es candidata. ¿Desde hace cuánto usa lentes?'],
        ['p', 'Desde los 14. Me gustaría operarme antes de marzo'],
        ['a', 'Va con buen tiempo. La valoración cuesta $1,200. ¿Le queda mejor entre semana o en sábado?'],
      ],
    },
    {
      id: 'luis', name: 'Luis', lastName: 'Hernández', canal: 'whatsapp', score: 47, ultimo: hace(130),
      ops: [consulta('abierta')],
      charla: [
        ['p', 'Buenas tardes, soy diabético y últimamente veo borroso'],
        ['a', 'Buenas tardes, Luis. Con diabetes conviene revisar la retina aunque la molestia sea leve. ¿Hace cuánto fue su última revisión con un oftalmólogo?'],
        ['p', 'Como 3 años'],
        ['a', 'Entonces le recomiendo venir esta semana. La valoración cuesta $1,200. ¿Prefiere en la mañana o en la tarde?'],
      ],
    },
    {
      id: 'ana', name: 'Ana', lastName: 'Mendoza', canal: 'whatsapp', score: 41, ultimo: hace(260),
      ops: [consulta('abierta')],
      charla: [
        ['p', 'Hola, la doctora atiende niños? Mi hija tiene 6 años'],
        ['a', 'Hola, Ana. Sí, atiende desde los 5 años. ¿Su hija ya usa lentes o sería su primera revisión?'],
      ],
    },
    {
      id: 'patricia', name: 'Patricia', lastName: 'Núñez', canal: 'messenger', score: 22, ultimo: hace(400),
      ops: [],
      charla: [
        ['p', 'Aceptan seguro de gastos médicos?'],
        ['a', 'Hola, Patricia. Le damos factura y el informe médico para que lo tramite con su aseguradora. ¿Qué le gustaría revisarse?'],
      ],
    },
    /* Handoff */
    {
      id: 'carmen', name: 'Carmen', lastName: 'Ibarra', canal: 'whatsapp', score: 86, ultimo: a(-1, 21, 52), fase: 'handoff',
      ops: [consulta('abierta'), pendiente('Cirugía de catarata', 35000)],
      tareas: [['whatsapp', 'pendiente', a(6, 10), 'Recordarle su valoración: venir con acompañante, le van a dilatar las pupilas']],
      charla: [
        ['p', 'Buenas noches, la doctora opera cataratas? Es para mi mamá'],
        ['a', 'Buenas noches, Carmen. Sí, la doctora opera cataratas. ¿Su mamá ya tiene un diagnóstico o sería su primera valoración?'],
        ['p', 'Sería la primera. Tiene 71 años'],
        ['a', `Entonces empezamos con una valoración. Cuesta $1,200 y dura unos 40 minutos. Tengo lugar el ${enPalabras(citaCarmen)} a las 11:00. ¿Le queda bien?`],
        ['p', 'Sí, perfecto'],
        ['a', `Listo, su mamá queda el ${enPalabras(citaCarmen)} a las 11:00. Por favor venga con ella, porque le van a dilatar las pupilas y no va a poder manejar.`],
      ],
      cita: { cuando: citaCarmen, status: 'pending', agente: true, requirements: 'Venir con acompañante. Se dilatan las pupilas.', notes: 'Valoración de catarata para su mamá, de 71 años. Primera vez.' },
    },
    {
      /* Pidió a una persona y nadie le ha contestado: es el que sale arriba en
       * Actividad, en «Esperando respuesta». */
      id: 'jorge', name: 'Jorge', lastName: 'Tamez', canal: 'whatsapp', score: 90, ultimo: hace(18), fase: 'handoff', esperando: true,
      ops: [consulta('abierta'), pendiente('Cirugía de catarata', 35000)],
      charla: [
        ['p', 'Hola, ¿la cirugía de catarata se puede pagar a meses?'],
        ['a', 'Hola, Jorge. Sí hay opciones de pago. Para darle los detalles exactos le paso con una persona del consultorio, que le escribe en un momento.'],
        ['p', 'Va, gracias. Quedo atento'],
      ],
    },
    {
      id: 'marta', name: 'Marta', lastName: 'Cavazos', canal: 'whatsapp', score: 78, ultimo: hace(95), fase: 'handoff',
      ops: [consulta('abierta')],
      tareas: [['llamada', 'pendiente', a(0, 16, 30), 'Prefiere explicarlo por teléfono: llamarle después de las 4']],
      charla: [
        ['p', 'Me pueden marcar? Prefiero explicarlo por teléfono'],
        ['a', 'Claro, Marta. Le aviso al consultorio para que le llamen. ¿A qué hora le queda mejor?'],
        ['p', 'Después de las 4'],
        ['a', 'Perfecto, le llaman después de las 4:00.'],
      ],
    },
    /* Cierre */
    {
      id: 'rosa', name: 'Rosa Elena', lastName: 'Garza', canal: 'whatsapp', score: 93, ultimo: a(-12, 13, 5), fase: 'secure_opportunity',
      ops: [consulta('ganada'), pendiente('Cirugía de catarata', 35000)],
      tareas: [
        ['llamada', 'hecha', a(-5, 12), 'Lo está platicando con sus hijos. Quedamos de llamarle para proponerle fecha.'],
        ['llamada', 'pendiente', a(-1, 11), 'Llamarle para proponer fecha de su cirugía de catarata'],
      ],
      charla: [
        ['a', 'Buenas tardes, Rosa Elena. Gracias por venir a su valoración. ¿Le gustaría que le proponga fechas para su cirugía?'],
        ['p', 'Déjeme platicarlo con mis hijos y le aviso'],
        ['a', 'Con gusto. Aquí estoy para lo que necesiten.'],
      ],
      cita: { cuando: a(-12, 10), status: 'completed', notes: 'Valoración. Se le indicó cirugía de catarata.' },
    },
    {
      id: 'hector', name: 'Héctor', lastName: 'Salinas', canal: 'instagram', score: 81, ultimo: a(-9, 18, 20), fase: 'secure_opportunity',
      ops: [consulta('ganada'), pendiente('Cirugía refractiva', 32000)],
      tareas: [['whatsapp', 'pendiente', a(0, 12), 'Mandarle las fechas disponibles para su cirugía refractiva']],
      charla: [
        ['a', 'Hola, Héctor. La doctora confirmó que es candidato a la cirugía. ¿Tiene alguna duda antes de elegir fecha?'],
        ['p', 'Cuántos días no puedo trabajar?'],
        ['a', 'Normalmente de dos a tres días. La doctora se lo confirma según su caso.'],
      ],
      cita: { cuando: a(-9, 12), status: 'completed', notes: 'Valoración. Candidato a cirugía refractiva.' },
    },
    {
      id: 'raul', name: 'Raúl', lastName: 'Treviño', canal: 'whatsapp', score: 88, ultimo: a(-2, 10, 15), fase: 'secure_opportunity',
      ops: [consulta('ganada'), pendiente('Tratamiento de retina', 22000)],
      tareas: [['llamada', 'pendiente', a(1, 10), 'Confirmar su tratamiento de retina']],
      charla: [
        ['p', 'A qué hora es mi cita?'],
        ['a', 'Hola, Raúl. Es a las 9:00. Lo esperamos.'],
      ],
      cita: { cuando: a(2, 9), status: 'pending', notes: 'Tratamiento de retina.' },
    },
    {
      id: 'elena', name: 'Elena', lastName: 'Prado', canal: 'whatsapp', score: 80, ultimo: a(-3, 17, 40), fase: 'closed',
      ops: [consulta('ganada'), { name: 'Cirugía de catarata', value: 35000, kind: 'potencial', status: 'ganada' }],
      charla: [
        ['p', 'Ya veo muy bien, muchas gracias a la doctora'],
        ['a', 'Qué gusto, Elena. Se lo paso a la doctora. Nos vemos en su revisión.'],
      ],
      cita: { cuando: a(4, 10, 30), status: 'pending', notes: 'Revisión después de su cirugía.' },
    },
  ]
}

async function enLotes(tareas) {
  for (let i = 0; i < tareas.length; i += 400) {
    const lote = writeBatch(db)
    tareas.slice(i, i + 400).forEach(t => t(lote))
    await lote.commit()
  }
}

/** Deja los pacientes de ejemplo como nuevos, con fechas alrededor de hoy.
 *  Sin `forzar`, no hace nada si ya se prepararon hoy: otra persona puede
 *  estar a media demo en la misma cuenta. */
export async function prepararEjemplos(orgId, uid, { forzar = false } = {}) {
  const org = (...ruta) => doc(db, 'organizations', orgId, ...ruta)
  const col = (...ruta) => collection(db, 'organizations', orgId, ...ruta)

  const embudo = await getDoc(org('pipelines', EMBUDO))
  if (embudo.exists()) {
    if (!forzar && embudo.data().ejemplosAl === dia()) return false
  } else {
    const propios = await getDocs(query(col('leads'), limit(TOPE_REALES + 1)))
    if (propios.size > TOPE_REALES) {
      throw new Error('Esta cuenta tiene pacientes reales. El modo demo solo funciona en la cuenta de demostración.')
    }
  }

  const lista = pacientes()
  const t = Timestamp.fromDate
  const ahora = Timestamp.now()
  const borrar = []
  const escribir = []

  /* Lo que alguien haya movido o agregado en una demo anterior. */
  const viejos = await Promise.all([
    ...lista.flatMap(p => ['conversations', 'interactions', 'opportunities', 'activities']
      .map(sub => getDocs(col('leads', PREFIJO + p.id, sub)))),
    getDocs(query(col('appointments'), where('leadId', '>=', PREFIJO), where('leadId', '<', 'ejemplo.'))),
  ])
  viejos.forEach(s => s.docs.forEach(d => borrar.push(l => l.delete(d.ref))))

  /* El embudo se crea una sola vez: después puede tener su agente y sus
   * precios configurados, y reescribirlo los borraría. La fecha vieja lo deja
   * primero en la lista, que es el que abre el Pipeline. */
  if (!embudo.exists()) {
    escribir.push(l => l.set(org('pipelines', EMBUDO), {
      name: 'Clínica Aurora · Oftalmología', purpose: null,
      descripcion: 'Consultorio inventado para demostraciones',
      handoffBoundDays: 3, handoffBoundActive: false, autoAssign: false,
      createdAt: t(new Date(2020, 0, 1)), updatedAt: ahora,
    }))
    ETAPAS.forEach(({ id, ...e }, i) => escribir.push(l => l.set(org('pipeline_stages', id), {
      ...e, order: i + 1, pipelineId: EMBUDO, createdAt: ahora, updatedAt: ahora,
    })))
  }

  for (const p of lista) {
    const id = PREFIJO + p.id
    const inicio = new Date(p.ultimo.getTime() - (p.charla.length - 1) * MIN)
    const creado = p.fase && p.fase !== 'handoff' ? new Date(p.ultimo.getTime() - 8 * DIA) : inicio
    const ops = p.ops.map(o => ({
      ...o,
      productId: null, probability: 'media', auto: true, reason: '', createdBy: 'agent', createdAt: t(creado),
      ...(o.status === 'ganada'
        ? { closePrice: o.value, closedAt: t(p.ultimo), closedBy: uid, orgId, pipelineId: EMBUDO, closedMonth: mesMexico(p.ultimo) }
        : {}),
    }))
    const stats = totalesDe(ops)

    escribir.push(l => l.set(org('leads', id), {
      name: p.name, lastName: p.lastName, company: '', email: '', phone: '', address: '', notes: '',
      source: p.canal, lastMessageChannel: p.canal,
      lastMessage: p.charla.at(-1)[1], lastMessageAt: t(p.ultimo),
      hasUnread: !!p.esperando, agentPaused: !!p.esperando,
      value: ops[0]?.value || 0, score: p.score, profileB: false, productId: null,
      pipelineId: EMBUDO,
      stageId: p.fase ? null : ETAPAS.find(e => p.score <= e.scoreMax).id,
      systemStage: p.fase || null,
      ...(p.fase ? { systemStageAt: t(p.ultimo), assignedTo: uid, assignedAt: t(p.ultimo), handoffAt: t(p.ultimo) } : { assignedTo: null }),
      ...(stats.won ? { closedAt: t(p.ultimo) } : {}),
      opportunityStats: stats,
      discarded: false, ejemplo: true,
      createdAt: t(creado), updatedAt: ahora,
    }))
    p.charla.forEach(([quien, text], i) => escribir.push(l => l.set(org('leads', id, 'conversations', `m${i}`), {
      role: quien === 'p' ? 'user' : 'assistant', text, channel: p.canal,
      createdAt: t(new Date(inicio.getTime() + i * MIN)),
    })))
    ops.forEach((o, i) => escribir.push(l => l.set(org('leads', id, 'opportunities', `o${i}`), o)))
    /* Lo que su equipo tiene que hacer: la pantalla de Actividad. Van a nombre
     * de quien prepara el demo, que es quien la enseña. */
    ;(p.tareas || []).forEach(([tipo, estado, cuando, resumen], i) => escribir.push(l => l.set(org('leads', id, 'activities', `t${i}`), {
      orgId, leadId: id, leadNombre: `${p.name} ${p.lastName}`, pipelineId: EMBUDO, opportunityId: null,
      tipo, estado, resumen,
      occurredAt: estado === 'hecha' ? t(cuando) : null,
      dueAt: estado === 'pendiente' ? t(cuando) : null,
      ownerUid: uid, ownerNombre: '', createdAt: estado === 'hecha' ? t(cuando) : ahora,
      createdByUid: uid, createdByNombre: '', ejemplo: true,
    })))
    if (p.cita) {
      escribir.push(l => l.set(org('appointments', id), {
        leadId: id, leadName: `${p.name} ${p.lastName}`, type: 'presencial',
        scheduledAt: t(p.cita.cuando), duration: 40, platform: null, link: '',
        location: 'Consultorio', requirements: p.cita.requirements || '', notes: p.cita.notes,
        assignedTo: uid, status: p.cita.status, ...(p.cita.status === 'completed' ? { attended: true, completedAt: t(p.cita.cuando) } : { completedAt: null }),
        outcome: null, outcomeNotes: '', paymentDate: null, discardCategory: null,
        createdAt: t(p.cita.agente ? p.ultimo : creado), createdBy: p.cita.agente ? 'agent' : uid,
      }))
    }
  }

  await enLotes(borrar)
  await enLotes(escribir)
  /* Al final y aparte: si algo falla a la mitad, la próxima vez se repite. */
  await enLotes([l => l.update(org('pipelines', EMBUDO), { ejemplosAl: dia() })])
  return true
}
