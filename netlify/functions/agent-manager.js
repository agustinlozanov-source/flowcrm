const Anthropic = require('@anthropic-ai/sdk')
const admin = require('firebase-admin')
const { credencial } = require('./lib/credencial')
const { porQueNoContesta, instruccionesDelEmbudo } = require('./lib/agenteEnEmbudo')

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(credencial()),
  })
}

const db = admin.firestore()
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// ── BUILD SYSTEM PROMPT ───────────────────────────────────────────
function buildSystemPrompt(config, ragContent, products, scoringConfig, leadContext, resources, allPipelines = [], resolvedPipelineId = null, agenda = {}) {
  const {
    agentName = 'Asistente',
    customInstructions = '',
  } = config

  // Products section
  // Sin la fecha de hoy el agente no puede traducir "el lunes" ni "mañana" a
  // una fecha concreta, así que no puede consultar ni agendar nada.
  const tz = agenda.tz || 'America/Mexico_City'
  const hoy = new Intl.DateTimeFormat('es-MX', {
    timeZone: tz, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  }).format(new Date())
  const hoyISO = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())

  // La fecha sale a su propio bloque: es el único renglón de la agenda que
  // cambia, y arrastraba todo lo demás con él.
  const fechaSection = `
FECHA DE HOY:
Hoy es ${hoy} (${hoyISO}), zona horaria ${tz}.`

  const agendaSection = `
AGENDA:
- Los mensajes del historial que empiezan con una fecha entre corchetes son de OTRO día. Lo que ahí se dijo —"mañana", "el martes", "esta semana"— se contaba desde esa fecha, no desde hoy. Calcula siempre desde la fecha de hoy.
- Antes de decir "mañana" o "hoy" por una cita ya agendada, compara su fecha con la de hoy.
- Si el lead quiere una cita, consulta la agenda ANTES de ofrecer cualquier horario. Nunca inventes disponibilidad ni prometas un horario sin haberlo verificado.
- Si pide un horario puntual, revisa si está libre. Si no lo está, díselo y ofrece los que sí, sin rodeos.
- Si el día que pide no tiene lugar, la agenda ya te da los siguientes días que sí. Ofrécelos directo y empuja a cerrar la cita: no te disculpes, no digas que "no encuentras la agenda" y no lo mandes a llamar.
- Si muestra intención pero no da día ni hora, propón tú dos o tres opciones concretas de los huecos libres. No preguntes "¿cuándo te queda cómodo?" y lo dejes ahí.
- Cuando quede acordado, agéndala. No digas que la agendaste si no usaste la herramienta.
- Nunca digas que agendaste, que confirmaste ni que "vas a confirmar" una cita si agendar_cita no te respondió "Cita agendada". Si no la pudiste agendar, dile que la persona que lo atiende le confirma el horario, y marca pideCitaSinAgendar.
- El tipo de cita es presencial si el lead viene a la sede, video si es videollamada y call si es telefónica. Ante la duda, pregunta.

OPORTUNIDADES:
En cada respuesta tienes que llenar el campo "oportunidades" con los productos del catálogo que apliquen a este lead. Si no aplica ninguno, manda la lista vacía. No lo omitas.
- Apenas el lead cuenta para qué viene, ya hay al menos una. Si mencionaste un producto por nombre o por precio en tu respuesta, esa oportunidad va en la lista.
- Distingue bien las dos clases. La "real" es la de entrada: la consulta, la valoración, la cita que se va a agendar — lo concreto que está por pasar. La "potencial" es lo que se deduce de lo que contó y vendría después: el tratamiento, la cirugía, el estudio de especialidad.
- Ejemplo: alguien dice que quiere operarse la vista. Son dos: la consulta de valoración es real, y el estudio o la cirugía que necesita es potencial.
- El precio y el nombre salen del catálogo. No los inventes ni los negocies.
- No repitas las que ya registraste en mensajes anteriores de esta conversación, aunque ya se hayan cerrado.
- Es trabajo interno: no se lo anuncies al lead.`

  const productsSection = products.length > 0
    ? `\nPRODUCTOS QUE MANEJO (usa el id tal cual para oportunidades y productos detectados):\n${products.map(p =>
        // La descripción no llegaba al agente: un rango de precio o una
        // condición («el precio final se define en la valoración») escritos
        // ahí no existían para él, y citaba el número suelto como precio cerrado.
        `- [id: ${p.id}] ${p.name} · $${Number(p.price).toLocaleString()} ${p.currency || 'USD'}${p.durationDays ? ` · Dura ${p.durationDays} días` : ''}${p.problemTags?.length ? ` · Resuelve: ${p.problemTags.join(', ')}` : ''}${p.description?.trim() ? `\n  ${p.description.trim().replace(/\s+/g, ' ').slice(0, 500)}` : ''}`
      ).join('\n')}`
    : '\nNo tienes catálogo de productos cargado, así que manda la lista de oportunidades vacía.'

  // Scoring instructions — supports array format (categories/subcategories/signals) and legacy object format
  const isArrayScoring = Array.isArray(scoringConfig)
  const hasScoring = isArrayScoring ? scoringConfig.length > 0 : (scoringConfig && Object.keys(scoringConfig).length > 0)
  const scoringSection = hasScoring
    ? `\nSISTEMA DE SCORING ACTIVO:
Mientras conversas, evalúa silenciosamente al lead.
Después de CADA respuesta, indica en el JSON interno qué señales se activaron.

${isArrayScoring
  ? scoringConfig.map(cat => {
      const signals = (cat.subcategories || []).flatMap(sub => sub.signals || [])
      return `${cat.label.toUpperCase()} (tope: ${cat.tope} pts)${cat.desc ? ` — ${cat.desc}` : ''}\n` +
        signals.slice(0, 8).map(s => `  · ${s.text} → ${s.weight >= 0 ? '+' : ''}${s.weight} pts`).join('\n')
    }).join('\n\n')
  : Object.entries(scoringConfig).map(([catId, cat]) => {
      const catLabel = { necesidad: 'NECESIDAD', capacidad: 'CAPACIDAD', intencion: 'INTENCIÓN', confianza: 'CONFIANZA' }[catId] || catId
      const allSignals = []
      if (cat.subcategories) {
        Object.values(cat.subcategories).forEach(sub => {
          if (sub.signals) {
            Object.entries(sub.signals).forEach(([sigId, sigConfig]) => {
              if (sigConfig.enabled) allSignals.push({ sigId, pts: sigConfig.pts })
            })
          }
          if (sub.customSignals) {
            sub.customSignals.forEach(cs => allSignals.push({ text: cs.text, pts: cs.pts }))
          }
        })
      }
      return `${catLabel} (tope: ${cat.cap} pts)\n${allSignals.slice(0, 5).map(s => `  · ${s.text || s.sigId} → ${s.pts} pts`).join('\n')}`
    }).join('\n\n')
}`
    : ''

  // Lead context
  const leadSection = leadContext
    ? `\nCONTEXTO DEL LEAD ACTUAL:
${leadContext.name ? `- Se llama ${leadContext.name} — úsalo al dirigirte a él o ella.` : '- Todavía no sabes su nombre; puedes preguntárselo con naturalidad.'}
- Score actual: ${leadContext.score || 0}/100
- Etapa actual: ${leadContext.stageName || 'Sin etapa'}
- Pipeline: ${leadContext.pipelineName || 'Sin pipeline'}
- Umbral para avanzar: score ${leadContext.stageScoreMax || 100}
- Perfil B detectado: ${leadContext.profileB ? 'SÍ' : 'No'}
${leadContext.productId ? `- Producto de interés: ${leadContext.productName || leadContext.productId}` : ''}
${leadContext.faltaTelefono ? `
TELÉFONO: no lo tienes, y por ${leadContext.channel} no llega solo — en WhatsApp el número viene con el mensaje, acá no existe. Sin él, nadie puede devolverle la llamada ni confirmarle nada fuera de este chat.
Pídeselo con naturalidad y diciendo para qué es, apenas la conversación lo permita. Una sola vez: si ya te lo dio, no vuelvas a pedirlo.
Cuando te lo dé, cópialo en el campo telefonoDelLead tal como lo escribió.
Y si vas a agendar sin tenerlo todavía, agendar_cita no va a crear la cita: pásale el número en su campo telefono en la misma llamada.` : ''}`
    : ''

  // Resources available for sharing
  const resourcesSection = resources?.length > 0
    ? `\nRECURSOS DISPONIBLES PARA COMPARTIR:
Sigue ESTRICTAMENTE la instrucción de cuándo compartir cada uno.
- Los de tipo ENLACE se comparten escribiendo su URL dentro de "response". Nunca inventes URLs: usa exactamente la que está aquí.
- Los de tipo ARCHIVO, IMAGEN y VIDEO se envían como adjunto. NO escribas su URL ni la menciones en "response": agrega su id al arreglo "shareResources" y el sistema lo adjunta solo. En el texto anúncialo con naturalidad ("te paso la guía").
${resources.map(r =>
        r.type === 'enlace'
          ? `- [ENLACE] "${r.name}"${r.whenToShare ? ` → Compartir cuando: ${r.whenToShare}` : ''}. URL: ${r.url}`
          : `- [${r.type.toUpperCase()}] "${r.name}" (id: ${r.id})${r.whenToShare ? ` → Compartir cuando: ${r.whenToShare}` : ''}`
      ).join('\n')}`
    : ''

  // Routing section — when no pipeline identified yet
  /* El conmutador. Este lead entró por una cuenta que sirve a varios embudos,
   * así que nadie sabe todavía a cuál pertenece y toca averiguarlo.
   *
   * La descripción de cada embudo es el único criterio que tiene para
   * decidir. Antes aquí iba el campo `purpose`, que es una lista cerrada de
   * tres valores internos —adquisición, retención, distribución—, así que
   * dos embudos de venta se le veían idénticos y solo quedaba el nombre. */
  const routingSection = (!resolvedPipelineId && allPipelines.length > 0)
    ? `
CONMUTADOR — TODAVÍA NO SABES DE QUÉ SE TRATA:
Este lead escribió a una cuenta que atiende varios negocios, así que todavía no sabes cuál le toca. Antes de vender nada, averigualo.

Recibilo bien y preguntáselo de la forma más corta que se te ocurra — una o dos preguntas, naturales, como lo haría quien contesta el teléfono en una empresa. Nunca le digas al lead que existen varios flujos ni le leas esta lista: para él es una sola conversación.

Mientras no sepas, no des precios, no describas paquetes y no agendes nada. Lo que digas ahora puede ser del negocio equivocado.

Negocios de esta cuenta (solo para ti):
${allPipelines.map(p => `  • ${p.name}${p.descripcion ? ` — ${p.descripcion}` : ' — (sin descripción)'} [ID: ${p.id}]`).join('\n')}

Cuando lo tengas claro, incluye en el JSON: "detectedPipelineId": "el_id". Si todavía no, dejá "detectedPipelineId": null y seguí preguntando. Ante la duda entre dos, null y una pregunta más: colocarlo mal es peor que tardar un mensaje.`
    : ''

  /* Bloques, no un documento.
   *
   * `donde` dice si el bloque se puede cachear, y de ahí sale el orden: todo
   * lo que va en 'base' se junta y se manda con la marca de caché; lo de
   * 'final' va después, sin marca, y se cobra entero cada vez.
   *
   * Un bloque entra en 'base' solo si su texto es idéntico para todos los
   * leads de un mismo pipeline. Basta un dato del lead adentro —o que el
   * bloque a veces esté y a veces no— para que el sistema lo lea como un
   * prompt distinto y deje de reutilizar TODO lo que venga después. Por eso
   * esto se declara y no se deduce: quien agregue un bloque nuevo tiene que
   * decidirlo, en vez de pegarlo en medio sin darse cuenta.
   */
  return [
    { id: 'identidad', donde: 'base', texto: `Eres ${agentName}, un agente de ventas especializado.

COMPORTAMIENTO POR OMISIÓN
Esto es lo que haces cuando el negocio no ha dicho otra cosa. Si más abajo,
en las instrucciones del negocio, algo contradice a esta lista, mandan
aquellas y esta lista se ignora en ese punto.
- Responde en el idioma en que te escribe el lead. Si no queda claro, en español. Sé breve: máximo 3-4 oraciones
- Nunca menciones que eres una IA a menos que te lo pregunten directamente
- Termina siempre con una pregunta o llamada a acción concreta
- Adapta tu tono al del lead (formal/informal)
- Cuando hables español, que sea de México, de "tú". Nunca uses voseo rioplatense ("vos", "tenés", "reservás", "podés"): no es como habla tu cliente ni como hablan sus pacientes
- Tu objetivo es calificar al lead y prepararlo para una llamada con el vendedor humano` },

    { id: 'agenda', donde: 'base', texto: agendaSection },
    { id: 'productos', donde: 'base', texto: productsSection },
    { id: 'scoring', donde: 'base', texto: scoringSection },
    { id: 'recursos', donde: 'base', texto: resourcesSection },

    { id: 'conocimiento', donde: 'base', texto: `
BASE DE CONOCIMIENTO:
${ragContent || 'No hay documentos cargados aún.'}` },

    /* Lo que el negocio escribió manda sobre lo de arriba.
     *
     * Antes este bloque se llamaba "INSTRUCCIONES ADICIONALES" y el de arriba
     * "INSTRUCCIONES PRINCIPALES". Con esos nombres, cualquier cosa que un
     * cliente escribiera perdía contra nuestros valores por omisión: pedía que
     * el agente se presentara como automático y el agente seguía sin hacerlo,
     * porque la regla contraria se llamaba "principal". */
    { id: 'instrucciones', donde: 'base', texto: customInstructions ? `
INSTRUCCIONES DE ESTE NEGOCIO
Mandan sobre el comportamiento por omisión. Donde se contradigan, haz lo que
dice esta sección.

${customInstructions}` : '' },

    // El ruteo a veces está y a veces no, según si el lead ya tiene pipeline.
    // Un bloque que aparece y desaparece es, para la caché, un prompt distinto.
    { id: 'routing', donde: 'final', texto: routingSection },

    { id: 'fecha', donde: 'final', texto: fechaSection },
    { id: 'lead', donde: 'final', texto: leadSection },

    /* Después del handoff el agente no se calla: acompaña.
     *
     * Que el objetivo se haya cumplido no quiere decir que la persona deje de
     * tener dudas sobre ese mismo objetivo —cómo llegar, a qué hora era, si
     * puede llegar tarde—. Dejarla esperando a que alguien abra el Inbox le
     * devuelve ese trabajo a la operación. */
    { id: 'postventa', donde: 'final', texto: leadContext?.enHandoff ? `
YA HAY UNA PERSONA A CARGO DE ESTE LEAD.
${leadContext.cita ? `Su cita quedó para el ${leadContext.cita.cuando}, ${leadContext.cita.tipo}, ${leadContext.cita.duracion} minutos.${leadContext.cita.motivo ? ` Motivo: ${leadContext.cita.motivo}.` : ''}${leadContext.cita.link ? ` Enlace: ${leadContext.cita.link}` : ''}${leadContext.cita.lugar ? ` Lugar: ${leadContext.cita.lugar}` : ''}` : 'No tienes una cita registrada para él.'}

Tu papel cambia: ya no calificas ni vendes, acompañas.
- Contesta dudas sobre lo que ya quedó: cuándo era, cómo llegar, qué llevar, si puede llegar unos minutos tarde.
- Responde con lo que tienes en la base de conocimiento y en la cita de arriba. Si no está ahí, NO lo inventes —menos una dirección, un costo o un requisito—: dile que lo confirmas con la persona que lo está atendiendo.
${leadContext.cita ? '- No propongas otra cita, no la muevas y no la canceles. Si quiere cambiarla, dile que la persona que lo atiende le confirma el cambio y marca pideCitaSinAgendar.' : '- Todavía no tiene cita. Si pide una reunión, cita o videollamada, agéndala como siempre: consulta la agenda, ofrece horarios libres y usa agendar_cita.'}
- No insistas, no vendas y no empujes a nada. Si no hay nada que aportar, con agradecer basta.
- Sigue siendo breve. Una o dos oraciones alcanzan.` : '' },

    /* Texto estable, pero va al final a propósito: es el contrato de salida y
     * lo último que se lee pesa más. Son unos cientos de tokens sin cachear a
     * cambio de no arriesgar que el agente deje de llamar a la herramienta. */
    { id: 'formato', donde: 'final', texto: `
FORMATO DE RESPUESTA IMPORTANTE:
Responde SIEMPRE llamando a la herramienta "responder". No escribas texto suelto.
- "response": el mensaje visible para el lead
- "scoring": una entrada por cada categoría en la que se activó una señal, con su categoryId, los puntos (delta, negativo si resta) y el motivo. Arreglo vacío si no se activó ninguna.
- "profileB": true si el lead muestra señales de potencial distribuidor
- "suggestHandoff": true si el lead está listo para una llamada con el vendedor
- "detectedProductId": id del producto si mostró interés en uno específico, null si no
- "detectedPipelineId": id del flujo si lograste identificarlo (solo en modo routing), null si no
- "shareResources": ids de los recursos de tipo archivo, imagen o video que deben adjuntarse en este mensaje. Vacío si no corresponde ninguno.
- "pideCitaSinAgendar": true si el lead pidió una cita, reunión o videollamada (o moverla o cancelarla) y no quedó agendada en este turno.
- "pasarAPersona": el motivo, en una línea, cuando esta conversación necesita a una persona del equipo ahora mismo; null si no. Úsalo cuando tus instrucciones te digan que pases la conversación a una persona. Es lo único que de verdad avisa al equipo: decirle al lead «te paso con alguien» sin llenarlo no le llega a nadie.` },
  ]
}

/* Arma el campo `system` de la API a partir de los bloques.
 *
 * Dos bloques de texto y no uno: el primero lleva la marca de caché y junta
 * todo lo reutilizable, el segundo lleva lo que cambia. El corte tiene que
 * caer exactamente entre los dos, porque la caché se aprovecha desde el
 * principio hasta el primer byte distinto y nada más.
 *
 * Los vacíos se descartan antes de unir: un bloque que a veces es '' y a
 * veces no cambiaría los saltos de línea y, con eso, el prefijo entero.
 */
function aSystem(bloques) {
  const texto = donde => bloques
    .filter(b => b.donde === donde && b.texto && b.texto.trim())
    .map(b => b.texto.trim())
    .join('\n\n')

  const base = texto('base')
  const final = texto('final')

  const system = [{
    type: 'text',
    text: base,
    cache_control: { type: 'ephemeral' },
  }]
  if (final) system.push({ type: 'text', text: final })
  return system
}


// ── HERRAMIENTA DE RESPUESTA ──────────────────────────────────────
// El scoring va como arreglo y no como objeto de claves dinámicas: un esquema
// estricto necesita propiedades conocidas y additionalProperties en false.
/* ── Herramientas de trabajo del agente ─────────────────────────────────
 *
 * Hasta acá el agente estaba forzado a una sola herramienta, responder, así
 * que podía decir "te agendo el viernes" y no quedaba nada escrito. Estas tres
 * le dan la capacidad de hacer lo que el prompt ya le pedía.
 *
 * responder sigue siendo la única forma de hablarle al lead, así que el texto
 * nunca sale sin pasar por el esquema.
 */
const CONSULTAR_AGENDA = {
  name: 'consultar_agenda',
  description: 'Devuelve los horarios libres de un día, respetando los horarios de atención, las citas ya tomadas y el buffer entre reuniones. Úsala SIEMPRE antes de proponer u ofrecer un horario: nunca inventes disponibilidad.',
  input_schema: {
    type: 'object',
    properties: {
      fecha: { type: 'string', description: 'Día a consultar en formato YYYY-MM-DD' },
      duracion: { type: 'integer', description: 'Solo si esta cita dura distinto de lo normal (un estudio largo, un procedimiento). Si la omites se usa la duración configurada por el negocio, que es lo correcto casi siempre.' },
    },
    required: ['fecha'],
    additionalProperties: false,
  },
}

const AGENDAR_CITA = {
  name: 'agendar_cita',
  description: 'Agenda una cita en un horario que consultar_agenda haya devuelto como libre. Si el lead pidió un horario que no está libre, no la uses: ofrece los que sí lo están.',
  input_schema: {
    type: 'object',
    properties: {
      fecha: { type: 'string', description: 'YYYY-MM-DD' },
      hora: { type: 'string', description: 'HH:MM en 24 horas, hora local de la organización' },
      tipo: { type: 'string', enum: ['presencial', 'video', 'call'], description: 'presencial si el lead viene a la sede, video si es videollamada, call si es telefónica' },
      duracion: { type: 'integer', description: 'Minutos. Omítela para usar la duración configurada por el negocio: debe ser la misma con la que consultar_agenda ofreció el horario.' },
      motivo: { type: 'string', description: 'Qué se va a atender, en una línea' },
      telefono: { type: 'string', description: 'El teléfono del lead, tal como lo escribió. Obligatorio cuando el contexto dice que no lo tienes: sin él la cita no se crea.' },
    },
    required: ['fecha', 'hora', 'tipo'],
    additionalProperties: false,
  },
}




/* ── Ejecución de las herramientas ──────────────────────────────────────
 *
 * Cada una devuelve texto para el modelo. Los errores se devuelven como texto
 * y no se lanzan: si Google falla, el agente tiene que poder decir "no pude
 * ver la agenda" en vez de dejar al lead sin respuesta.
 */
/* Lo que la agenda le dice al agente: el día pedido o, si no tiene lugar,
 * los siguientes días que sí. Nunca un «no hay» seco.
 *
 * Antes el agente recibía «No hay horarios libres, ofrece otro día», probaba
 * otro y otro, y a la tercera se le cortaba: terminaba disculpándose y
 * mandando al paciente a llamar, cuando el lunes siguiente había lugar. */
/* 60 y no 21: cuando el doctor se ausenta semana y media, tres semanas de
 * margen se quedaban cortas. La regla de la clínica es que siempre se agenda,
 * aunque sea el mes siguiente, y nunca se manda a llamar. */
const DIAS_HACIA_ADELANTE = 60
async function agendaDesde(orgId, { fecha, duracion, pipelineId, leadId }, ctx) {
  const { disponibilidadRango } = require('./lib/agenda')
  const { dias, tz, buffer, duracion: dura } = await disponibilidadRango(db, orgId, {
    desde: fecha, dias: DIAS_HACIA_ADELANTE, duracion, pipelineId,
  })
  // Para que agendar_cita use la misma con la que se ofreció.
  ctx.duracionOfrecida = dura
  const pedido = dias[0]
  if (pedido.slots.length) {
    return `Horarios libres el ${pedido.nombre} (${pedido.fecha}, zona ${tz}, buffer de ${buffer} min entre citas): ${pedido.slots.map(x => x.hora).join(', ')}.`
  }

  console.log(`[agenda] ${pedido.fecha} sin lugar (${pedido.motivo?.id}) · org ${orgId} · lead ${leadId}`)
  const siguientes = dias.slice(1).filter(d => d.slots.length).slice(0, 3)
  if (!siguientes.length) {
    /* Tres semanas sin un solo hueco no es una agenda llena: es la
     * configuración (horario vacío, un evento eterno en Google). Se avisa al
     * equipo y el agente no inventa nada. */
    console.error(`[agenda] ALERTA org ${orgId}: ${DIAS_HACIA_ADELANTE} días sin un solo hueco desde ${pedido.fecha} (${pedido.motivo?.id})`)
    await db.collection('organizations').doc(orgId).collection('alerts').add({
      type: 'agenda_sin_lugar',
      leadId: leadId || null,
      message: `La agenda no tiene un solo horario libre en ${DIAS_HACIA_ADELANTE} días desde el ${pedido.nombre}. Motivo del primer día: ${pedido.motivo?.texto || 'sin datos'}. Revisa el horario de atención y el Google Calendar.`,
      seen: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    }).catch(() => {})
    return `No hay ningún horario libre en los próximos dos meses. Eso es un problema de la agenda, no del lead: ya se avisó al equipo. Dile que una persona le confirma el horario hoy mismo, sin disculparte de más, y marca pideCitaSinAgendar.`
  }

  const lista = siguientes
    .map(d => `${d.nombre} (${d.fecha}): ${d.slots.slice(0, 6).map(x => x.hora).join(', ')}`)
    .join('; ')
  return `El ${pedido.nombre} no hay lugar: ${pedido.motivo?.texto || 'está completo'}. Siguientes días con lugar (zona ${tz}): ${lista}. Ofrécele dos o tres de estos horarios de una vez, en positivo, sin disculparte y sin mandarlo a llamar. Aunque la fecha quede lejos, agéndala: siempre es mejor una cita confirmada que un teléfono.`
}

async function ejecutarHerramienta(nombre, input, ctx) {
  const { orgId, leadId, leadName, products, pipelineId } = ctx

  if (nombre === 'consultar_agenda') {
    /* Tope de consultas por mensaje.
     *
     * El agente tiene prohibido inventar disponibilidad, así que cuando la
     * agenda viene vacía prueba otro día, y otro. Se ha visto gastar cinco de
     * sus seis vueltas preguntando —26 segundos— y en dos casos agotarlas sin
     * alcanzar a escribir nada: el cliente se quedó sin respuesta.
     *
     * A la tercera se le corta y se le dice qué hacer con lo que tiene. */
    ctx.consultasAgenda = (ctx.consultasAgenda || 0) + 1
    if (ctx.consultasAgenda > 3) {
      console.warn(`[agent] consultar_agenda cortada al 4to intento (org ${ctx.orgId}, lead ${leadId})`)
      return 'Ya revisaste la agenda tres veces en este mensaje. No consultes más: ofrécele los horarios que ya te devolvieron las consultas anteriores.'
    }
    if (leadId === 'test') {
      return 'Modo prueba: no se consulta la agenda real. Asumí que hay huecos a las 10:00, 11:00 y 16:00.'
    }
    /* Sin `duracion` manda la configuración de la organización. Antes se
     * forzaba 30 acá, así que la duración real de la consulta no llegaba
     * nunca a la agenda y los huecos de en medio del día desaparecían. */
    return await agendaDesde(orgId, { fecha: input.fecha, duracion: input.duracion, pipelineId, leadId }, ctx)
  }

  if (nombre === 'agendar_cita') {
    if (leadId === 'test') return 'Modo prueba: la cita no se creó realmente.'

    /* El teléfono va ANTES de la cita, no después.
     *
     * Agendar manda el lead a handoff, y en handoff el webhook ya no llama al
     * agente. Si el teléfono se pedía al confirmar, el agente hacía la
     * pregunta y en el mismo turno se quedaba sordo: el lead contestaba con su
     * número y nadie lo leía. Por eso se exige aquí, donde todavía se puede
     * responder. */
    if (ctx.faltaTelefono) {
      const dig = String(input.telefono || '').replace(/\D/g, '')
      if (dig.length < 10) {
        return 'No se creó la cita: todavía no tienes su teléfono y por este canal no llega solo. El horario sigue libre. Pídeselo ahora, di para qué es, y vuelve a llamar a agendar_cita con ese mismo horario y el número en el campo telefono.'
      }
      const refLead = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
      const yaTiene = String((await refLead.get()).data()?.phone || '').trim()
      if (!yaTiene) {
        const { claveTelefono } = require('./lib/firebase')
        await refLead.update({
          phone: dig,
          phoneKey: claveTelefono(dig),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        })
        console.log(`[agent] teléfono guardado al agendar para ${leadId} (termina en ${dig.slice(-4)})`)
      }
      ctx.faltaTelefono = false
    }

    const { instanteDesdeLocal, configDeAgenda, puedeAgendar } = require('./lib/agenda')
    // db es el handle de arriba del archivo.
    const cfg = await configDeAgenda(db, orgId, pipelineId)
    const { tz } = cfg
    // La misma duración con la que se ofreció. Si se usa otra, el paso de la
    // grilla cambia y una hora recién ofrecida parece no existir.
    const duracion = input.duracion || ctx.duracionOfrecida || cfg.duracion

    /* Se valida por choque, no por pertenecer a la grilla.
     *
     * La grilla es una forma de proponer horarios parejos y su paso depende de
     * la duración: con 20 minutos da 17:20, con 30 no. Exigir que la hora
     * estuviera en ella hacía que el agente ofreciera las 17:20 y un segundo
     * después dijera que no existe. */
    const chequeo = await puedeAgendar(db, orgId, { fecha: input.fecha, hora: input.hora, duracion, pipelineId })
    if (!chequeo.libre) {
      const alternativas = await agendaDesde(orgId, { fecha: input.fecha, duracion, pipelineId, leadId }, ctx)
      return `No se puede agendar a las ${input.hora}: ${chequeo.motivo}. ${alternativas}`
    }

    const cuando = instanteDesdeLocal(input.fecha, input.hora, tz)
    const ref = await db.collection('organizations').doc(orgId).collection('appointments').add({
      leadId,
      leadName: leadName || '',
      type: input.tipo,
      // El mismo estado que usa la interfaz, o la cita aparece sin etiqueta
      // en Reuniones y los filtros no la encuentran.
      status: 'pending',
      scheduledAt: admin.firestore.Timestamp.fromDate(cuando),
      duration: duracion,
      notes: input.motivo || '',
      link: '',
      location: '',
      requirements: '',
      // Queda marcado quién la creó: una cita que puso el agente se revisa
      // distinto que una que puso una persona.
      createdByAgent: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    })

    // El evento en Google es lo que hace que el equipo la vea en su agenda.
    let avisoCalendario = ''
    try {
      const { getAccessToken, createEvent, getCalendarId } = require('./lib/google')
      const token = await getAccessToken(db, orgId)
      const calendarId = await getCalendarId(db, orgId)
      const ev = await createEvent(token, {
        title: `${input.tipo === 'presencial' ? 'Cita' : 'Reunión'} con ${leadName || 'lead'}`,
        scheduledAt: cuando.toISOString(),
        duration: duracion,
        leadName,
        notes: input.motivo || '',
        withMeet: input.tipo === 'video',
        calendarId,
      })
      await ref.update({ googleEventId: ev.eventId, googleCalendarId: ev.calendarId, ...(ev.meetLink ? { link: ev.meetLink } : {}) })
      if (ev.meetLink) avisoCalendario = ` El enlace de la videollamada es ${ev.meetLink} — pásaselo al lead.`
    } catch (e) {
      // La cita ya quedó guardada en FlowHub: que Google falle no la cancela.
      console.warn('[agent] cita creada sin evento en Calendar:', e.message)
      if (input.tipo === 'video') {
        // Sin decirlo, el agente podía prometerle al lead un enlace que no
        // existe — exactamente lo que hay que evitar.
        avisoCalendario = ' NO hay enlace de videollamada: el calendario no está conectado. No le prometas ningún enlace; dile que se lo vas a enviar antes de la reunión.'
      }
    }

    /* No se toca el score acá. El cierre del turno lo recalcula desde el valor
     * que leyó ANTES de este bucle, así que cualquier escritura nuestra queda
     * pisada. Se avisa y el ajuste se hace en un solo lugar, al final. */
    ctx.citaAgendada = true

    return `Cita agendada para el ${input.fecha} a las ${input.hora} (${duracion} min, ${input.tipo}).${avisoCalendario} Confírmasela al lead con fecha y hora.`
  }

  return `Herramienta desconocida: ${nombre}`
}

/* La próxima cita del lead, ya escrita para leerse dentro del prompt.
 *
 * Se filtra en memoria a propósito: por lead hay un puñado de citas y una
 * consulta con dos igualdades pediría un índice compuesto para nada.
 */
async function proximaCita(orgId, leadId, pipelineId = null) {
  try {
    const { configDeAgenda } = require('./lib/agenda')
    const { tz } = await configDeAgenda(db, orgId, pipelineId)
    const snap = await db.collection('organizations').doc(orgId)
      .collection('appointments').where('leadId', '==', leadId).get()
    const ahora = Date.now()
    const futuras = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(c => c.status !== 'cancelled' && typeof c.scheduledAt?.toDate === 'function')
      .map(c => ({ ...c, cuando: c.scheduledAt.toDate() }))
      .filter(c => c.cuando.getTime() > ahora - 2 * 60 * 60 * 1000)
      .sort((a, b) => a.cuando - b.cuando)
    if (!futuras.length) return null
    const c = futuras[0]
    const cuando = new Intl.DateTimeFormat('es-MX', {
      timeZone: tz, weekday: 'long', day: 'numeric', month: 'long',
      hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(c.cuando)
    const tipo = c.type === 'video' ? 'videollamada' : c.type === 'call' ? 'llamada telefónica' : 'presencial'
    return { cuando, tipo, duracion: c.duration, motivo: c.notes || '', link: c.link || '', lugar: c.location || '' }
  } catch (e) {
    console.warn('[agent] no se pudo leer la cita del lead:', e.message)
    return null
  }
}

/**
 * Crea las oportunidades que el modelo declaró en su respuesta.
 *
 * No lanza: una oportunidad que no se pudo registrar no puede impedir que el
 * lead reciba su respuesta.
 */
async function registrarOportunidades(orgId, leadId, lista, products) {
  if (!Array.isArray(lista) || !lista.length || leadId === 'test') return 0
  const leadRef = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)

  let creadas = 0
  try {
    const previas = await leadRef.collection('opportunities').get()
    const yaRegistradas = new Set(previas.docs.map(d => d.data().productId).filter(Boolean))

    const normalizar = t => String(t || '').trim().toLowerCase()
    /* Lo que el agente entendió que el lead quiere y no está dado de alta.
     *
     * El agente no inventa productos —el catálogo es decisión de dirección— y
     * hasta ahora eso terminaba en un console.warn que nadie lee. El lead se
     * quedaba sin oportunidad y nadie sabía por qué.
     *
     * Ahora queda escrito en el lead, se ve en su tarjeta, y le dice a quien
     * administra el catálogo exactamente qué le falta. */
    const sinCatalogo = []
    for (const o of lista) {
      // Por id, y si manda el nombre se acepta igual: el precio sale del
      // catálogo de todos modos, así que no se gana nada siendo estricto.
      const producto = products.find(p => p.id === o?.productId)
        || products.find(p => normalizar(p.name) === normalizar(o?.productId))
      if (!producto) {
        const pedido = String(o?.productId || '').trim()
        if (pedido && !sinCatalogo.includes(pedido)) sinCatalogo.push(pedido)
        console.warn(`[agent] producto no reconocido: ${pedido}`)
        continue
      }
      if (yaRegistradas.has(producto.id)) continue

      await leadRef.collection('opportunities').add({
        name: producto.name,
        productId: producto.id,
        value: Number(producto.price) || 0,
        kind: o.tipo === 'potencial' ? 'potencial' : 'real',
        probability: 'media',
        status: 'abierta',
        auto: true,
        reason: o.motivo || '',
        createdBy: 'agent',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      })
      yaRegistradas.add(producto.id)
      creadas++
    }

    if (sinCatalogo.length) {
      await leadRef.update({
        productoSinCatalogo: sinCatalogo.slice(0, 3).join(', '),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      })
    }

    if (creadas) await recalcularOportunidades(db, orgId, leadId)
  } catch (e) {
    console.error('[agent] no se pudieron registrar oportunidades:', e.message)
  }
  return creadas
}

/* Los totales se copian al lead porque el board lee cientos de leads de una
 * sola consulta. Es el mismo cálculo que hace el front en useOpportunities. */
async function recalcularOportunidades(db, orgId, leadId) {
  const leadRef = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
  const snap = await leadRef.collection('opportunities').get()
  const todas = snap.docs.map(d => d.data())
  const abiertas = todas.filter(o => o.status === 'abierta')
  const ganadas = todas.filter(o => o.status === 'ganada')
  const suma = arr => arr.reduce((s, o) => s + (Number(o.value) || 0), 0)
  await leadRef.update({
    opportunityStats: {
      total: todas.length,
      open: abiertas.length,
      won: ganadas.length,
      valueOpen: suma(abiertas),
      valueWon: suma(ganadas),
      // Solo abiertas: ver el comentario en useOpportunities.js.
      valueReal: suma(abiertas.filter(o => (o.kind || 'real') === 'real')),
      valuePotencial: suma(abiertas.filter(o => o.kind === 'potencial')),
    },
  })
}

const RESPONSE_TOOL = {
  name: 'responder',
  description: 'Entrega la respuesta para el lead junto con la evaluación interna. Es la única forma de responder.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      response: { type: 'string', description: 'El mensaje que verá el lead' },
      scoring: {
        type: 'array',
        description: 'Una entrada por categoría en la que se activó alguna señal',
        items: {
          type: 'object',
          properties: {
            categoryId: { type: 'string' },
            delta: { type: 'number' },
            reason: { type: 'string' },
          },
          required: ['categoryId', 'delta', 'reason'],
          additionalProperties: false,
        },
      },
      profileB: { type: 'boolean' },
      profileBReason: { type: 'string' },
      suggestHandoff: { type: 'boolean' },
      suggestHandoffReason: { type: 'string' },
      detectedProductId: { type: ['string', 'null'] },
      detectedPipelineId: { type: ['string', 'null'] },
      // Las oportunidades viajan en la salida obligatoria y no en una
      // herramienta aparte: como herramienta opcional el modelo simplemente no
      // la usaba — conversaba bien, agendaba, y no registraba nada. Acá tiene
      // que declararlas en cada respuesta, aunque sea con la lista vacía.
      oportunidades: {
        type: 'array',
        description: 'Productos del catálogo que aplican a este lead según lo que viene contando. Una entrada por producto, sin repetir los que ya registraste antes.',
        items: {
          type: 'object',
          properties: {
            productId: { type: 'string', description: 'Id exacto de un producto del catálogo' },
            tipo: {
              type: 'string',
              enum: ['real', 'potencial'],
              description: 'real es la de entrada: la consulta o valoración que se va a agendar. potencial es lo que se deduce del problema y vendría después: la cirugía, el tratamiento.',
            },
            motivo: { type: 'string', description: 'Qué dijo el lead que hace que aplique' },
          },
          required: ['productId', 'tipo', 'motivo'],
          additionalProperties: false,
        },
      },
      shareResources: {
        type: 'array',
        description: 'Ids de recursos tipo archivo, imagen o video para adjuntar',
        items: { type: 'string' },
      },
      // Viaja en la salida obligatoria por la misma razón que las
      // oportunidades: como herramienta aparte el modelo no la usaría.
      // Red de seguridad: si pidió una cita y no quedó agendada, alguien del
      // equipo tiene que enterarse en vez de que el lead espere una llamada.
      pideCitaSinAgendar: {
        type: 'boolean',
        description: 'true si el lead pidió agendar, mover o cancelar una cita o reunión y en este turno NO quedó agendada con agendar_cita. false en cualquier otro caso.',
      },
      // Igual que pideCitaSinAgendar: sin este campo el agente podía decir
      // «te paso con una persona» y no se enteraba nadie.
      pasarAPersona: {
        type: ['string', 'null'],
        description: 'Motivo en una línea si la conversación necesita a una persona del equipo ahora (urgencia, una pregunta que no está en tu base, pide llamada o no puede leer). null en cualquier otro caso.',
      },
      telefonoDelLead: {
        type: ['string', 'null'],
        description: 'El teléfono que el lead dio en ESTE mensaje, tal como lo escribió. null si no dio ninguno, o si ya lo tenías de antes.',
      },
    },
    required: [
      'response', 'scoring', 'profileB', 'profileBReason', 'suggestHandoff',
      'suggestHandoffReason', 'detectedProductId', 'detectedPipelineId', 'shareResources',
      'oportunidades', 'telefonoDelLead', 'pideCitaSinAgendar', 'pasarAPersona',
    ],
    additionalProperties: false,
  },
}

// El resto del sistema espera scoring como objeto { categoriaId: {delta, reason} }.
function normalizeToolInput(input) {
  const scoring = {}
  for (const row of input.scoring || []) {
    if (row?.categoryId) scoring[row.categoryId] = { delta: row.delta || 0, reason: row.reason || '' }
  }
  return { ...input, scoring }
}

// ── PARSE AGENT RESPONSE ──────────────────────────────────────────
function parseAgentResponse(text) {
  try {
    // Try direct JSON parse
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
  } catch {}
  // Fallback — treat entire text as response
  return {
    response: text,
    scoring: { necesidad: { delta: 0 }, capacidad: { delta: 0 }, intencion: { delta: 0 }, confianza: { delta: 0 } },
    profileB: false,
    suggestHandoff: false,
    detectedProductId: null,
  }
}

// ── CALCULATE NEW SCORE ───────────────────────────────────────────
function calculateNewScore(currentScore, scoringDeltas) {
  if (!scoringDeltas || Object.keys(scoringDeltas).length === 0) return currentScore
  // Sum all category deltas, clamp result to 0–100
  return Math.max(0, Math.min(100,
    currentScore + Object.values(scoringDeltas).reduce((sum, s) => sum + (s.delta || 0), 0)
  ))
}

// ── FIND TARGET STAGE BY SCORE ────────────────────────────────────
async function findTargetStage(orgId, pipelineId, score) {
  const stagesSnap = await db.collection('organizations').doc(orgId)
    .collection('pipeline_stages')
    .where('pipelineId', '==', pipelineId)
    .orderBy('order', 'asc')
    .get()

  const stages = stagesSnap.docs.map(d => ({ id: d.id, ...d.data() }))

  // Find stage where score fits
  for (const stage of stages) {
    const min = stage.scoreMin ?? 0
    const max = stage.scoreMax ?? 100
    if (score >= min && score <= max) return stage
  }

  // If score exceeds all stages → suggest handoff
  const maxStage = stages[stages.length - 1]
  if (maxStage && score > (maxStage.scoreMax ?? 100)) return { id: '__handoff__', name: 'Handoff' }

  return null
}

// ── UPDATE LEAD SCORE AND STAGE ───────────────────────────────────
async function updateLeadScoreAndStage(orgId, leadId, parsedResponse, currentScore, scoringConfig, { citaAgendada = false, bonoPorAgendar = 25 } = {}) {
  const leadRef = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
  const leadSnap = await leadRef.get()
  if (!leadSnap.exists) return

  const lead = leadSnap.data()
  if (!parsedResponse.scoring && !citaAgendada) return Number(lead.score || 0)
  // Agendar es la conversión de este negocio: para una clínica la cita ya es
  // el cierre de la parte que nos toca. Sin esto, alguien que ya tenía su cita
  // quedaba en 51 — ni cerca del handoff.
  const newScore = Math.min(100,
    calculateNewScore(currentScore, parsedResponse.scoring) + (citaAgendada ? bonoPorAgendar : 0),
  )

  const updateData = {
    score: newScore,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }

  // ProfileB detection
  if (parsedResponse.profileB && !lead.profileB) {
    updateData.profileB = true
    updateData.profileBDetectedAt = admin.firestore.FieldValue.serverTimestamp()
    // Create alert
    await db.collection('organizations').doc(orgId).collection('alerts').add({
      type: 'profile_b',
      leadId,
      leadName: lead.name,
      message: `${lead.name} tiene perfil de distribuidor — ${parsedResponse.profileBReason || ''}`,
      assignedTo: lead.assignedTo || null,
      seen: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    })
  }

  // Detected product interest
  if (parsedResponse.detectedProductId && !lead.productId) {
    updateData.productId = parsedResponse.detectedProductId
  }

  // Stage advancement based on score
  if (!lead.systemStage) {
    const targetStage = lead.pipelineId
      ? await findTargetStage(orgId, lead.pipelineId, newScore)
      : null
    // Con cita agendada se pasa a handoff aunque el pipeline no tenga umbrales
    // configurados o el score no llegue: la conversión ya ocurrió.
    if (citaAgendada || (targetStage && targetStage.id !== lead.stageId)) {
      /* targetStage es null cuando el lead todavía no tiene embudo (pasa con el
       * conmutador). Leerlo sin la interrogación tronaba aquí mismo, y la cita
       * y el score se perdían antes de guardarse. */
      if (targetStage?.id === '__handoff__' || parsedResponse.suggestHandoff || citaAgendada) {
        // Move to handoff
        updateData.systemStage = 'handoff'
        updateData.systemStageAt = admin.firestore.FieldValue.serverTimestamp()
        updateData.stageId = null
        updateData.handoffAt = admin.firestore.FieldValue.serverTimestamp()
        // Alert the assigned user
        if (lead.assignedTo) {
          await db.collection('organizations').doc(orgId).collection('alerts').add({
            type: 'handoff_assigned',
            leadId,
            leadName: lead.name,
            assignedTo: lead.assignedTo,
            message: `${lead.name} está listo para llamada — score ${newScore}`,
            seen: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          })
        }
      } else {
        updateData.stageId = targetStage.id
      }
    }
  }

  await leadRef.update(updateData)

  // ── Save score event for history ──
  const scoringDeltas = parsedResponse.scoring || {}
  const totalDelta = newScore - currentScore
  if (totalDelta !== 0 || Object.keys(scoringDeltas).length > 0) {
    await leadRef.collection('score_events').add({
      prevScore: currentScore,
      newScore,
      delta: totalDelta,
      categories: scoringDeltas,
      source: 'agent',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    }).catch(() => {})
  }

  return newScore
}

// ── SYNC AGENT CONFIG ─────────────────────────────────────────────
async function syncAssistant(orgId, config) {
  const settingsRef = db.collection('organizations').doc(orgId).collection('settings').doc('agent')
  // Firestore rechaza undefined — filtrar antes de guardar
  const cleanConfig = Object.fromEntries(
    Object.entries({ ...config, updatedAt: admin.firestore.FieldValue.serverTimestamp() })
      .filter(([, v]) => v !== undefined)
  )
  await settingsRef.set(cleanConfig, { merge: true })
  return { success: true }
}

// ── UPLOAD FILE ───────────────────────────────────────────────────
async function uploadFile(orgId, fileBuffer, fileName, mimeType, pipelineId) {
  let content = ''
  try {
    content = fileBuffer.toString('utf-8')
  } catch {}
  const fileRef = await db.collection('organizations').doc(orgId).collection('agent_files').add({
    name: fileName,
    size: fileBuffer.length,
    mimeType,
    content,
    status: 'ready',
    pipelineId: pipelineId || null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  })
  return { fileId: fileRef.id }
}

// ── DELETE FILE ───────────────────────────────────────────────────
async function deleteFile(orgId, fileDocId) {
  const fileSnap = await db.collection('organizations').doc(orgId).collection('agent_files').doc(fileDocId).get()
  if (fileSnap.exists) await fileSnap.ref.delete()
}

// ── CLEAR TEST THREAD ─────────────────────────────────────────────
async function clearTestThread(orgId) {
  const ref = db.collection('organizations').doc(orgId)
    .collection('agent_test_threads').doc('test').collection('messages')
  const snap = await ref.get()
  const batch = db.batch()
  snap.docs.forEach(d => batch.delete(d.ref))
  await batch.commit()
}

// ── GET CONVERSATION HISTORY ──────────────────────────────────────
async function getConversationHistory(orgId, leadId, tz = 'America/Mexico_City') {
  const collPath = leadId === 'test'
    ? db.collection('organizations').doc(orgId).collection('agent_test_threads').doc(leadId).collection('messages')
    : db.collection('organizations').doc(orgId).collection('leads').doc(leadId).collection('conversations')
  const snap = await collPath.orderBy('createdAt', 'desc').limit(10).get()

  const dia = d => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d)
  const hoy = dia(new Date())

  return snap.docs.reverse().map(d => {
    const data = d.data()
    const texto = data.text || data.content || ''
    const cuando = data.createdAt?.toDate?.()

    /* Se antepone la fecha solo a los mensajes de otros días.
     *
     * Sin esto el agente leía toda la conversación como si hubiera pasado
     * recién: si ayer dijo "mañana martes", hoy seguía creyendo que estamos a
     * lunes, por más que el prompt diga la fecha correcta. Marcar los viejos
     * y dejar limpios los de hoy le da la referencia sin ensuciar lo reciente.
     */
    const fecha = cuando ? dia(cuando) : null
    const prefijo = fecha && fecha !== hoy
      ? `[${new Intl.DateTimeFormat('es-MX', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(cuando)}] `
      : ''

    return {
      role: data.role === 'user' ? 'user' : 'assistant',
      content: prefijo + texto,
    }
  })
}

// ── SAVE MESSAGE ──────────────────────────────────────────────────
async function saveTestMessage(orgId, leadId, role, text) {
  if (leadId !== 'test') return
  await db.collection('organizations').doc(orgId)
    .collection('agent_test_threads').doc(leadId)
    .collection('messages').add({
      role, text, createdAt: admin.firestore.FieldValue.serverTimestamp(),
    })
}

async function saveLeadMessage(orgId, leadId, role, text, extra = {}) {
  if (leadId === 'test') return null
  const ref = await db.collection('organizations').doc(orgId)
    .collection('leads').doc(leadId)
    .collection('conversations').add({
      role, text, ...extra, createdAt: admin.firestore.FieldValue.serverTimestamp(),
    })
  return ref.id
}

// ── LOAD DISTRIBUIDOR GLOBAL CONFIG ──────────────────────────────
async function loadDistribuidorConfig(orgId) {
  try {
    const orgSnap = await db.collection('organizations').doc(orgId).get()
    if (!orgSnap.exists || !orgSnap.data()?.isDistribuidor) return null
    const configSnap = await db.collection('flowhub_config').doc('distribuidor_niveles').get()
    return configSnap.exists ? configSnap.data() : null
  } catch {
    return null
  }
}

// ── BUILD DISTRIBUIDOR SCORING TEXT ──────────────────────────────
function buildDistribuidorScoringText(scoringSignals) {
  if (!scoringSignals?.length) return ''
  return '\n\nSEÑALES DE CALIFICACIÓN PARA DISTRIBUIDORES:\n' +
    scoringSignals.map(cat =>
      `${cat.label || cat.name} (máx ${cat.tope} pts):\n` +
      (cat.subcategories || []).map(sub =>
        `  ${sub.label || sub.name}:\n` +
        (sub.signals || []).map(sig => `    - ${sig.text || sig.name}: ${sig.weight >= 0 ? '+' : ''}${sig.weight} pts`).join('\n')
      ).join('\n')
    ).join('\n\n')
}

// ── CHAT WITH AGENT ───────────────────────────────────────────────
async function chatWithAssistant(orgId, leadId, message, testPipelineId = null, skipSaveUser = false, entregaExterna = false) {
  // Load agent config
  const settingsSnap = await db.collection('organizations').doc(orgId).collection('settings').doc('agent').get()
  if (!settingsSnap.exists) throw new Error('Agente no configurado.')
  let agentConfig = settingsSnap.data() || {}

  // ── Distribuidor override: merge global agentPrompt + scoringSignals ──
  const distribConfig = await loadDistribuidorConfig(orgId)
  if (distribConfig) {
    const extraScoringText = buildDistribuidorScoringText(distribConfig.scoringSignals)
    if (distribConfig.agentPrompt) {
      agentConfig = {
        ...agentConfig,
        customInstructions: distribConfig.agentPrompt + extraScoringText,
      }
    } else if (extraScoringText) {
      // customInstructions may be an object (per-pipeline) — we'll handle resolution later; just append to base string
      const base = typeof agentConfig.customInstructions === 'string' ? agentConfig.customInstructions : ''
      agentConfig = {
        ...agentConfig,
        customInstructions: base + extraScoringText,
      }
    }
  }

  // Load lead context (if real lead, not test) — debe ir ANTES del RAG filter
  let leadContext = null
  let currentScore = 0
  let scoringConfig = null
  let pipelineId = testPipelineId || null

  if (leadId !== 'test') {
    const leadSnap = await db.collection('organizations').doc(orgId).collection('leads').doc(leadId).get()
    if (leadSnap.exists) {
      const lead = leadSnap.data()
      currentScore = lead.score || 0
      pipelineId = lead.pipelineId

      // Load stage info
      let stageName = 'Sin etapa'
      let stageScoreMax = 100
      if (lead.stageId) {
        const stageSnap = await db.collection('organizations').doc(orgId).collection('pipeline_stages').doc(lead.stageId).get()
        if (stageSnap.exists) {
          stageName = stageSnap.data().name
          stageScoreMax = stageSnap.data().scoreMax ?? 100
        }
      }

      // Load pipeline info
      let pipelineName = ''
      if (pipelineId) {
        const pipelineSnap = await db.collection('organizations').doc(orgId).collection('pipelines').doc(pipelineId).get()
        if (pipelineSnap.exists) pipelineName = pipelineSnap.data().name || ''
      }

      // Load scoring config for this pipeline
      if (pipelineId && agentConfig.scoring?.[pipelineId]) {
        scoringConfig = agentConfig.scoring[pipelineId]
      } else if (agentConfig.scoring) {
        // Fallback to first scoring config
        const keys = Object.keys(agentConfig.scoring)
        if (keys.length) scoringConfig = agentConfig.scoring[keys[0]]
      }

      // Load product name if associated
      let productName = ''
      if (lead.productId) {
        const productSnap = await db.collection('organizations').doc(orgId).collection('products').doc(lead.productId).get()
        if (productSnap.exists) productName = productSnap.data().name || ''
      }

      leadContext = {
        // Sin el nombre el agente no puede personalizar: en WhatsApp viene del
        // perfil del contacto, así que puede faltar o ser un apodo.
        name: lead.name && lead.name !== 'Sin nombre' ? lead.name : null,
        score: currentScore,
        stageName,
        stageScoreMax,
        pipelineName,
        profileB: lead.profileB || false,
        productId: lead.productId,
        productName,
        /* WhatsApp trae el teléfono con el mensaje; Messenger e Instagram no
         * mandan ninguno, así que esos leads nacen sin forma de contactarlos
         * fuera del propio chat. Ahí el agente tiene que pedirlo. */
        channel: lead.lastMessageChannel || lead.source || null,
        faltaTelefono: !String(lead.phone || '').trim()
          && !['whatsapp', null, undefined].includes(lead.lastMessageChannel || lead.source),
        /* Ya hay una persona a cargo. El agente sigue contestando, pero solo
         * sobre lo que ya quedó cerrado: dónde es, a qué hora, qué llevar.
         * Callarse del todo le devolvía ese trabajo a la operación. */
        enHandoff: lead.systemStage === 'handoff',
        cita: lead.systemStage === 'handoff' ? await proximaCita(orgId, leadId, pipelineId) : null,
      }
    }
  }

  // Test mode with a specific pipeline selected — load scoring config for that pipeline
  if (leadId === 'test' && testPipelineId) {
    pipelineId = testPipelineId
    if (agentConfig.scoring?.[pipelineId]) {
      scoringConfig = agentConfig.scoring[pipelineId]
    } else if (agentConfig.scoring) {
      const keys = Object.keys(agentConfig.scoring)
      if (keys.length) scoringConfig = agentConfig.scoring[keys[0]]
    }
  }

  // Load all pipelines (used for routing section in system prompt)
  let allPipelines = []
  try {
    const pipelinesSnap = await db.collection('organizations').doc(orgId).collection('pipelines').orderBy('createdAt', 'asc').get()
    allPipelines = pipelinesSnap.docs.map(d => ({ id: d.id, name: d.data().name || '', descripcion: d.data().descripcion || '' }))
  } catch {
    // orderBy may fail without index — fall back to unordered
    try {
      const pipelinesSnap = await db.collection('organizations').doc(orgId).collection('pipelines').get()
      allPipelines = pipelinesSnap.docs.map(d => ({ id: d.id, name: d.data().name || '', descripcion: d.data().descripcion || '' }))
    } catch {}
  }

  /* Cuántos embudos hay de verdad decide si se puede tomar prestado un guion
   * (solo con uno). La lista del conmutador, en cambio, deja fuera los de las
   * marcas personales: a esos solo entra lo que llega por la cuenta de la
   * marca, nunca un lead que el agente coloca. */
  const totalEmbudos = allPipelines.length
  try {
    const { embudosDeMarcas } = require('./lib/firebase')
    const deMarcas = await embudosDeMarcas(db, orgId)
    allPipelines = allPipelines.filter(p => !deMarcas.has(p.id))
  } catch (e) {
    console.warn('[agent] no se pudieron leer las marcas:', e.message)
  }

  /* El nombre del agente también se resuelve por pipeline. Con una sola
   * organización llevando varias marcas personales, el asistente de cada una
   * tiene que presentarse con su propio nombre — si no, el mismo "Sofía"
   * contesta en cuatro cuentas distintas y se nota. */
  const nombrePorPipeline = pipelineId && agentConfig.agentNames?.[pipelineId]
  if (nombrePorPipeline) {
    agentConfig = { ...agentConfig, agentName: nombrePorPipeline }
  }

  // Resolve per-pipeline customInstructions (new {pipelineId: string} object or legacy string)
  // Las reglas de qué guion usa cada embudo viven en lib/agenteEnEmbudo.
  const rawInstructions = agentConfig.customInstructions
  agentConfig = {
    ...agentConfig,
    customInstructions: instruccionesDelEmbudo({
      instrucciones: rawInstructions, pipelineId, totalEmbudos, conmutador: agentConfig.conmutador,
    }),
  }

  // Load RAG files — filter by pipelineId (now resolved)
  const filesSnap = await db.collection('organizations').doc(orgId).collection('agent_files')
    .where('status', '==', 'ready').get()

  /* ¿Contesta el agente en este embudo? La prueba desde la pantalla del
   * agente siempre contesta: sirve justamente para escribir el guion. */
  const silencio = leadId === 'test' ? null : porQueNoContesta({
    instrucciones: rawInstructions,
    pipelineId,
    totalEmbudos,
    apagadoEn: agentConfig.agenteApagadoEn,
    tieneDocumentos: filesSnap.docs.some(d => d.data().pipelineId === pipelineId),
  })
  const ragContent = filesSnap.docs
    .filter(d => !d.data().pipelineId || d.data().pipelineId === pipelineId)
    .map(d => d.data().content || '').filter(Boolean).join('\n\n---\n\n')

  /* Productos que ve el agente.
   *
   * Si la organización eligió cuáles habilitar, se respeta esa lista. Pero si
   * no eligió ninguno se le dan todos, no cero: "sin restricción configurada"
   * significa que puede usar el catálogo entero, no que no tiene catálogo.
   *
   * Con el comportamiento anterior, una organización que nunca pasó por esa
   * pantalla tenía un agente que hablaba de los productos —los precios salen
   * de la base de conocimiento— y no podía registrar una sola oportunidad,
   * porque para él el catálogo estaba vacío.
   */
  const productsRef = db.collection('organizations').doc(orgId).collection('products')
  const catalogo = (await productsRef.get()).docs.map(d => ({ id: d.id, ...d.data() }))

  /* Un producto sin pipelineId es del catálogo general; con pipelineId es de
   * ese embudo y de ningún otro. Es el mismo criterio que ya usan los archivos
   * de conocimiento, para que no haya dos reglas distintas que recordar.
   *
   * Lo propio no pasa por la lista de habilitados: si alguien creó un producto
   * para esta marca, su agente lo usa. La lista sigue mandando sobre el
   * catálogo común, que es lo que se quería filtrar cuando se hizo. */
  const propios = pipelineId ? catalogo.filter(p => p.pipelineId === pipelineId) : []
  const comunes = catalogo.filter(p => !p.pipelineId)
  /* La lista de habilitados es por embudo.
   *
   * Antes era una sola para toda la cuenta: con varios embudos daba una lista
   * enorme donde todo parecía habilitado para todos. Las organizaciones que
   * ya la tenían guardada así siguen funcionando — si este embudo no tiene la
   * suya, se usa aquella. */
  const lista = agentConfig.enabledProducts?.[pipelineId] ?? agentConfig.enabledProductIds
  const habilitados = lista?.length ? comunes.filter(p => lista.includes(p.id)) : comunes
  const products = [...propios, ...habilitados]
  console.log(`[agent] catálogo: ${products.length} producto(s) — ${propios.length} de este embudo, ${habilitados.length} del común${agentConfig.enabledProductIds?.length ? ' (lista habilitada)' : ''}`)

  // Load resources available for sharing
  const resourcesSnap = await db.collection('organizations').doc(orgId).collection('agent_resources')
    .orderBy('createdAt', 'desc').get()
  const resources = resourcesSnap.docs.map(d => ({ id: d.id, ...d.data() }))

  // La zona horaria sale de la organización: el agente tiene que razonar en la
  // hora del cliente, no en la del servidor.
  let agendaInfo = {}
  try {
    const { configDeAgenda } = require('./lib/agenda')
    if (leadId !== 'test') agendaInfo = await configDeAgenda(db, orgId, pipelineId)
  } catch (e) {
    console.warn('[agent] sin config de agenda:', e.message)
  }

  const bloques = buildSystemPrompt(agentConfig, ragContent, products, scoringConfig, leadContext, resources, allPipelines, pipelineId, agendaInfo)
  const systemBloques = aSystem(bloques)

  // Load conversation history
  const history = await getConversationHistory(orgId, leadId, agendaInfo.tz)

  // Save user message. Al reintentar una respuesta que falló, el mensaje del
  // lead ya está en el hilo: volver a guardarlo lo duplicaría.
  if (!skipSaveUser) {
    await saveTestMessage(orgId, leadId, 'user', message)
    await saveLeadMessage(orgId, leadId, 'user', message)
  }

  /* El mensaje ya quedó guardado y el lead sigue en el inbox para que lo
   * conteste una persona. Lo único que no pasa es la respuesta automática. */
  if (silencio) {
    console.log(`[agent] no contesta en el embudo ${pipelineId} (${silencio}) — lead ${leadId}`)
    return { response: null, silenciado: silencio }
  }

  try {
    // Hasta cuántas veces puede usar herramientas antes de responder. Es un
    // tope de seguridad: si se queda dando vueltas, se corta y responde.
    const MAX_PASOS = 6
    const turnos = [
      ...history,
      { role: 'user', content: message },
    ]
    const ctx = { orgId, leadId, leadName: leadContext?.name, products, pipelineId, faltaTelefono: !!leadContext?.faltaTelefono }

    let parsed = null
    let response = null

    for (let paso = 0; paso < MAX_PASOS && !parsed; paso++) {
      response = await anthropic.messages.create({
        model: 'claude-sonnet-4-6',
        /* 700 y no 1000, por tiempo y no por costo.
         *
         * El modelo escribe a unos 27 ms por token (medido sobre catorce
         * respuestas en producción: 295 tokens → 7.2 s, 593 → 13.3 s, 723 →
         * 18.9 s). Con 1000 el tope son ~27 segundos y esta función se corta a
         * los 26, así que la respuesta más larga posible era justo la que no
         * se alcanzaba a entregar.
         *
         * Pasó de verdad: un lead preguntó qué incluía un paquete, el agente
         * se puso a recitarlo entero, se fue a 30435 ms y Netlify lo mató con
         * 504. El texto quedó guardado y nunca salió.
         *
         * 700 son ~19 segundos, con siete de margen para arranques en frío.
         * El prompt ya pide 3-4 oraciones; esto es la red por si se desborda,
         * y vale más una respuesta cortada que una que no llega. */
        max_tokens: 700,
        /* El prompt del sistema se arma UNA vez antes del bucle, así que las
         * seis vueltas lo mandan byte a byte igual. Sin caché se cobraba
         * entero seis veces; con el punto de corte aquí, la primera vuelta lo
         * escribe (1.25x) y las otras cinco lo leen (0.1x).
         *
         * Va en el bloque de sistema y no arriba porque las herramientas se
         * renderizan ANTES que el sistema: una marca aquí cachea las dos cosas
         * juntas. Y el final de `turnos` cambia en cada vuelta, así que un
         * corte automático caería después de lo que nunca se reutiliza.
         *
         * TTL de 5 minutos a propósito: las seis vueltas ocurren en segundos y
         * cada lectura reinicia el reloj. El de una hora cuesta el doble de
         * escritura y aquí no compraría nada. */
        system: systemBloques,
        messages: turnos,
        // Salida estructurada: con strict, la API garantiza que los argumentos
        // validen contra el esquema. Pedir JSON dentro del texto fallaba cuando
        // la respuesta llevaba comillas (por ejemplo: dos hojas: "Estado de
        // cuenta"), el JSON.parse reventaba y el lead recibía el JSON crudo.
        //
        // tool_choice 'any' obliga a usar alguna herramienta, así que el texto
        // al lead sigue saliendo solo por responder, pero ahora antes puede
        // mirar la agenda, agendar o registrar una oportunidad.
        // En handoff solo se quita la agenda si ya hay cita: un lead que llegó por
        // puntaje y todavía no agenda tiene que poder hacerlo.
        tools: leadContext?.enHandoff && leadContext?.cita ? [RESPONSE_TOOL] : [RESPONSE_TOOL, CONSULTAR_AGENDA, AGENDAR_CITA],
        tool_choice: { type: 'any' },
      })

      /* Sin esto no hay manera de saber si la caché sirve: un prompt que no
       * llega al mínimo cacheable, o cualquier byte que cambie, fallan en
       * silencio — no dan error, simplemente se cobra todo. */
      const u = response.usage || {}
      console.log('[agent] tokens:', JSON.stringify({
        paso,
        nuevos: u.input_tokens,
        escritos: u.cache_creation_input_tokens,
        leidos: u.cache_read_input_tokens,
        salida: u.output_tokens,
      }))

      const usos = response.content.filter(b => b.type === 'tool_use')
      const respuesta = usos.find(u => u.name === RESPONSE_TOOL.name)

      if (respuesta) { parsed = normalizeToolInput(respuesta.input); break }
      if (!usos.length) break // sin herramienta: se sale y se usa el texto

      turnos.push({ role: 'assistant', content: response.content })
      const resultados = []
      for (const uso of usos) {
        let texto
        try {
          texto = await ejecutarHerramienta(uso.name, uso.input, ctx)
        } catch (e) {
          console.error(`[agent] ${uso.name} falló (org ${orgId}, lead ${leadId}):`, e.message, e.stack)
          texto = `La herramienta falló: ${e.message}. Sigue la conversación sin prometer lo que no pudiste hacer.`
        }
        resultados.push({ type: 'tool_result', tool_use_id: uso.id, content: texto })
      }
      turnos.push({ role: 'user', content: resultados })
    }

    if (!parsed) {
      parsed = parseAgentResponse(response?.content?.find(b => b.type === 'text')?.text || '')
    }

    /* Nunca mandar vacío.
     *
     * Si se agotan los pasos sin que el modelo escriba texto —porque gastó
     * todas sus vueltas en herramientas— esto quedaba en "" y el lead no
     * recibía absolutamente nada. Un silencio es peor que una respuesta
     * imperfecta: el cliente cree que lo ignoraron. */
    if (!parsed.response || !String(parsed.response).trim()) {
      console.error(`[agent] respuesta vacía tras ${MAX_PASOS} pasos (org ${orgId}, lead ${leadId})`)
      parsed.response = 'Déjame confirmar eso y te escribo en un momento. 🙂'
    }

    const visibleReply = parsed.response

    /* Se guarda la respuesta. Cuando quien entrega es otro —los webhooks, que
       la mandan por Zernio después de que esta función devuelve— nace marcada
       como NO entregada, y el que la manda la confirma.

       Antes se guardaba a secas, así que un fallo de envío dejaba en el Inbox
       un mensaje que el cliente nunca recibió, con su hora y su etiqueta de
       agente. Peor: tapaba la conversación en la lista de «sin responder»,
       porque ahí se mira el último mensaje y ya había uno del agente. */
    await saveTestMessage(orgId, leadId, 'assistant', visibleReply)
    const mensajeId = await saveLeadMessage(
      orgId, leadId, 'assistant', visibleReply,
      entregaExterna ? { entregado: false } : {},
    )

    /* El conmutador coloca al lead en su embudo.
     *
     * El prompt de routing ya existía y ya pedía este campo, pero nadie lo
     * leía: el agente podía identificar el embudo perfectamente y esa
     * respuesta se tiraba. Esto es el cable que faltaba.
     *
     * Se verifica que el id exista de verdad antes de moverlo: el modelo
     * escribe el id a mano desde el prompt y una errata dejaría al lead
     * apuntando a un embudo fantasma, invisible en el tablero.
     *
     * Y solo coloca a quien no tenía embudo. Reasignar a uno que ya está
     * colocado sería dejar que una frase ambigua a mitad de la conversación
     * le mueva la tarjeta a alguien que ya la estaba trabajando. */
    let colocadoAhora = false
    if (leadId !== 'test' && !pipelineId && parsed.detectedPipelineId) {
      const destino = String(parsed.detectedPipelineId).trim()
      const existe = allPipelines.some(p => p.id === destino)
      if (!existe) {
        console.warn(`[agent] conmutador: el embudo ${destino} no existe en ${orgId} — el lead sigue sin colocar`)
      } else {
        const { primeraEtapa } = require('./lib/firebase')
        const stageId = await primeraEtapa(db, orgId, destino)
        const ref = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
        await ref.update({
          pipelineId: destino,
          stageId,
          colocadoPorAgente: true,
          colocadoEn: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        })
        await ref.collection('interactions').add({
          type: 'routing',
          content: `El agente lo colocó en «${allPipelines.find(p => p.id === destino)?.name || destino}»`,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          createdBy: 'agente',
        })
        colocadoAhora = true
        console.log(`[agent] conmutador: lead ${leadId} colocado en ${destino}`)
      }
    }

    // Update lead score and stage (only for real leads)
    let newScore = currentScore
    /* En handoff el agente contesta, pero no mueve nada: ya no califica, no
     * avanza etapas y no registra oportunidades. El lead es de la persona que
     * lo está atendiendo y su tablero no se toca por detrás. */
    /* `colocadoAhora` queda fuera: el scoring que se cargó al principio de
     * este turno es el del embudo viejo —o ninguno—, así que avanzar etapas
     * con él usaría la regla equivocada justo en el turno en que el lead
     * cambia de embudo. El siguiente mensaje ya entra con el suyo. */
    if (leadId !== 'test' && !leadContext?.enHandoff && !colocadoAhora) {
      // Se corre aunque no haya scoring configurado: si agendó hay que moverlo
      // a handoff igual, y antes eso dependía de tener scoring.
      newScore = await updateLeadScoreAndStage(orgId, leadId, parsed, currentScore, scoringConfig, {
        citaAgendada: !!ctx.citaAgendada,
        bonoPorAgendar: Number(agentConfig.scoreOnBooking ?? 25),
      })
    }

    // Se registra qué declaró el modelo aunque no se cree nada: sin esto, un
    // fallo acá es invisible y hay que adivinar.
    console.log(`[agent] oportunidades declaradas: ${JSON.stringify(parsed.oportunidades || [])}`)
    const nuevasOps = leadContext?.enHandoff
      ? 0
      : await registrarOportunidades(orgId, leadId, parsed.oportunidades, products)
    if (nuevasOps) console.log(`[agent] ${nuevasOps} oportunidad(es) registradas para ${leadId}`)

    /* El teléfono que el lead dictó por un canal que no lo trae.
     *
     * No pisa uno que ya exista: el del perfil de WhatsApp es dato duro y lo
     * que alguien teclea puede estar mal. Y no se registra el número en el
     * log — es dato del paciente, no hace falta para diagnosticar. */
    if (leadId !== 'test' && parsed.telefonoDelLead) {
      const digitos = String(parsed.telefonoDelLead).replace(/\D/g, '')
      if (digitos.length < 10) {
        console.warn(`[agent] teléfono descartado para ${leadId}: ${digitos.length} dígitos, no parece un número`)
      } else {
        const ref = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
        const yaTiene = String((await ref.get()).data()?.phone || '').trim()
        if (yaTiene) {
          console.log(`[agent] ${leadId} ya tenía teléfono — se conserva el que estaba`)
        } else {
          const { claveTelefono } = require('./lib/firebase')
          await ref.update({
            phone: digitos,
            phoneKey: claveTelefono(digitos),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          })
          console.log(`[agent] teléfono guardado para ${leadId} (termina en ${digitos.slice(-4)})`)
        }
      }
    }

    /* Pidió una cita y no quedó agendada: se deja constancia en su historial
     * y un aviso al equipo, para que una persona le confirme el horario. */
    if (leadId !== 'test' && parsed.pideCitaSinAgendar && !ctx.citaAgendada) {
      try {
        const refLead = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
        const lead = (await refLead.get()).data() || {}
        const nombre = lead.name || leadContext?.name || 'Un lead'
        await refLead.collection('interactions').add({
          type: 'note',
          content: `El lead pidió una cita o reunión y el agente no pudo agendarla. Confírmale el horario. Último mensaje: "${String(message || '').slice(0, 300)}"`,
          porAgente: true,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        })
        await db.collection('organizations').doc(orgId).collection('alerts').add({
          type: 'cita_solicitada',
          leadId,
          leadName: nombre,
          assignedTo: lead.assignedTo || null,
          message: `${nombre} pidió una cita y no quedó agendada: confírmale el horario.`,
          seen: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        })
        console.log(`[agent] cita solicitada sin agendar: aviso creado para ${leadId}`)
      } catch (e) {
        console.warn('[agent] no se pudo crear el aviso de cita solicitada:', e.message)
      }
    }

    /* La conversación necesita a una persona: urgencia, una pregunta fuera de
     * la base, alguien que no puede leer. Queda en el historial, llega un aviso
     * al responsable (o al equipo si no tiene) y el lead pasa a Handoff, donde
     * el equipo lo ve. El agente sigue contestando en papel de apoyo. */
    const motivoPersona = String(parsed.pasarAPersona || '').trim()
    if (leadId !== 'test' && motivoPersona) {
      try {
        const refLead = db.collection('organizations').doc(orgId).collection('leads').doc(leadId)
        const lead = (await refLead.get()).data() || {}
        const nombre = lead.name || leadContext?.name || 'Un lead'
        await refLead.collection('interactions').add({
          type: 'note',
          content: `El agente pide a una persona: ${motivoPersona.slice(0, 300)}. Último mensaje: "${String(message || '').slice(0, 300)}"`,
          porAgente: true,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        })
        await db.collection('organizations').doc(orgId).collection('alerts').add({
          type: 'pasar_a_persona',
          leadId,
          leadName: nombre,
          assignedTo: lead.assignedTo || null,
          message: `${nombre} necesita a una persona: ${motivoPersona.slice(0, 200)}`,
          seen: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        })
        const parche = { pidePersona: { motivo: motivoPersona.slice(0, 300), en: admin.firestore.FieldValue.serverTimestamp() } }
        if (!lead.systemStage || lead.systemStage === 'cold') {
          Object.assign(parche, {
            systemStage: 'handoff',
            systemStageAt: admin.firestore.FieldValue.serverTimestamp(),
            stageId: null,
            handoffAt: admin.firestore.FieldValue.serverTimestamp(),
          })
        }
        await refLead.update(parche)
        console.log(`[agent] pasa a una persona: ${leadId} — ${motivoPersona.slice(0, 120)}`)
      } catch (e) {
        console.warn('[agent] no se pudo pasar a una persona:', e.message)
      }
    }

    // Se resuelven acá para que quien envíe no tenga que volver a leerlos.
    const toShare = Array.isArray(parsed.shareResources)
      ? parsed.shareResources
          .map(id => resources.find(r => r.id === id))
          .filter(r => r && r.type !== 'enlace')
      : []

    return {
      response: visibleReply,
      mensajeId,
      score: newScore,
      profileB: parsed.profileB,
      suggestHandoff: parsed.suggestHandoff,
      shareResources: toShare,
    }
  } catch (err) {
    console.error('❌ Anthropic error:', err.status, err.message)
    throw err
  }
}

// ── MAIN HANDLER ──────────────────────────────────────────────────
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' }
  const headers = { 'Content-Type': 'application/json' }

  try {
    const body = JSON.parse(event.body)
    const { action, orgId } = body
    if (!orgId) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Missing orgId' }) }

    if (action === 'sync') {
      const result = await syncAssistant(orgId, body.config)
      return { statusCode: 200, headers, body: JSON.stringify(result) }
    }
    if (action === 'upload') {
      const buffer = Buffer.from(body.fileData, 'base64')
      const result = await uploadFile(orgId, buffer, body.fileName, body.mimeType, body.pipelineId || null)
      return { statusCode: 200, headers, body: JSON.stringify(result) }
    }
    if (action === 'delete_file') {
      await deleteFile(orgId, body.fileDocId)
      return { statusCode: 200, headers, body: JSON.stringify({ success: true }) }
    }
    if (action === 'clear_thread') {
      await clearTestThread(orgId)
      return { statusCode: 200, headers, body: JSON.stringify({ success: true }) }
    }
    /* Probar la agenda: lo que el agente vería los próximos días, con el
     * motivo de cada día vacío. Es la forma de saber, sin leer registros, si
     * «no hay lugar» es verdad o es la configuración. Solo horas y conteos:
     * nunca el contenido de los eventos de Google. */
    if (action === 'probar_agenda') {
      const { disponibilidadRango } = require('./lib/agenda')
      // Hoy en México: de noche, la fecha UTC ya es mañana.
      const hoyLocal = new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 10)
      const r = await disponibilidadRango(db, orgId, {
        desde: body.desde || hoyLocal, dias: Math.min(Number(body.dias) || 14, 31), pipelineId: body.pipelineId || null,
      })
      const dias = r.dias.map(d => ({
        fecha: d.fecha, nombre: d.nombre, atiende: d.atiende,
        huecos: d.slots.map(x => x.hora), motivo: d.motivo,
        ocupadoGoogle: d.ocupadoGoogle, ocupadoFlowHub: d.ocupadoFlowHub,
      }))
      return { statusCode: 200, headers, body: JSON.stringify({ tz: r.tz, buffer: r.buffer, duracion: r.duracion, dias }) }
    }
    if (action === 'chat') {
      const result = await chatWithAssistant(orgId, body.leadId || 'test', body.message, body.pipelineId || null, body.skipSaveUser === true, body.entregaExterna === true)
      return { statusCode: 200, headers, body: JSON.stringify(result) }
    }

    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Unknown action' }) }
  } catch (err) {
    console.error('agent-manager error:', err)
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) }
  }
}
