# Protocolo de demos

En la demo no se enseña el CRM: se enseña el negocio del prospecto funcionando.
Que vea a su cliente entrar, al agente contestarle con sus productos y sus
precios, y a su equipo con tareas al día siguiente.

Decidido el 1 de diciembre de 2026. Hay un número de WhatsApp asignado solo a
demos.

## Los tres momentos

### 1. Antes: el diagnóstico (24 a 48 horas antes)

Sin diagnóstico no hay demo. Es el primer filtro de interés y es lo que llena
la demo con sus datos.

1. Nombre del negocio y ciudad.
2. Giro (clínica, colegio, multinivel, otro).
3. De 3 a 5 productos o servicios con su precio.
4. Canal por donde más le escriben.
5. Cuántos mensajes o interesados le llegan al mes.
6. Cuántas personas los atienden.
7. Ticket promedio.
8. Cuántos de cada 10 interesados terminan comprando, aunque sea a ojo.
9. Dónde siente que se le caen las ventas.
10. Quién decide la compra y si va a estar en la demo.

### 2. La demo: 30 minutos

Asisten quien decide y quien atiende los mensajes hoy.

| Min | Qué pasa |
|---|---|
| 0–3 | Su problema en sus números, sacado del diagnóstico. |
| 3–8 | **El momento que vende**: el prospecto escribe por WhatsApp, desde su celular, al número de demo. El agente le contesta como su negocio y su lead aparece en vivo en la pantalla. |
| 8–18 | La vida de un lead: etapas, paso a una persona, cita, oportunidad con monto. |
| 18–25 | La gerencia: Gerente y Scorecard con sus datos de prueba. Lo que su equipo haría mañana y cuánto se le va con su volumen. |
| 25–30 | El cierre: la fase, el arranque con su plan y fecha, y la oferta vigente con su plazo de 72 horas. |

### 3. Después: la decisión, sin cuenta de prueba

Decidido el 8 de diciembre de 2026. La demo la da el líder de cierres, y él mismo
cierra y da el seguimiento. No se deja cuenta de prueba: para probar bien el CRM
habría que conectar un canal, y eso genera caos interno. Se cierra en la reunión
con una oferta específica, y si el médico lo quiere pensar se acuerda una llamada
o un mensaje para su decisión (días 2 y 6 como referencia).

Todo queda registrado desde Reuniones, en la cita de la demo, con «Iniciar» y
«Registrar resultado»:

- La cita queda como asistida.
- La tarjeta avanza sola: «Tiene fecha de pago» a Oportunidad segura, «Interesado
  pero sin fecha» a Oportunidad abierta, «No se va a cerrar» a descartado.
- En la ficha queda la reunión como actividad hecha, con las notas.
- Lo acordado queda pendiente en Actividad: la llamada o el WhatsApp de la
  decisión, o confirmar el pago en su fecha.

### La propuesta que paga el médico (13 de diciembre)

Al colgar, quien dio la demo crea su propuesta desde el final del guion y se la
manda por WhatsApp. Es una página pública (`/propuesta/:org/:id`) con la misma
cuenta de la lámina, el reloj de lo que le queda a la oferta y dos formas de pago:
tarjeta, hasta 12 meses sin intereses (Stripe Checkout), o transferencia.

- **El precio es el resultado de la cuenta.** No hay producto en Stripe: el total
  se calcula en el servidor (`netlify/functions/lib/propuesta.js`) con el
  arranque, los extras vigentes y el IVA, a la hora en que se abre el pago.
- **Quien da la demo es el asesor.** Se elige en «Quién da la demo» al preparar.
  La propuesta queda a su nombre, su WhatsApp va en la página y a él le caen las
  tareas: el WhatsApp del día siguiente y una llamada seis horas antes de que
  venza.
- **El pago.** Con tarjeta se marca pagada sola (`stripe-webhook`); por
  transferencia, el equipo lo confirma en la ficha del médico, en Prospección, con
  «Llegó su transferencia». Se cobra la cuenta de la hora en que pidió los datos
  de transferencia: si los pidió en plazo, conserva el descuento. En los dos
  casos se cancelan sus tareas pendientes, queda «agéndele el arranque» y la
  ficha y la lista de médicos dicen «Pagó» (`lib/propuestaPago.js`).
- **La factura.** En la página, «Quiero factura»: el médico pone RFC, razón
  social, régimen, código postal, uso del CFDI y correo. Si ya pagó, se timbra en
  ese momento con Facturapi; si no, al pagar. Forma de pago 04 con tarjeta y 03
  con transferencia. Con la llave de prueba se timbra sin enviar el correo.

La oferta vigente vive en `src/features/demo/ofertaVigente.js`: hoy es la página
web completa de Oh My Site!, empresa hermana, incluida con Consultoría y a mitad
de precio con Implementación, por 72 horas desde que termina la llamada.

## La cuenta de demo

Una sola organización, «Demo FlowHub», con el número de demo conectado y un
embudo por giro. Antes de cada demo:

1. Se elige qué embudo recibe los mensajes del número de demo (el `ruteo` de la
   organización). Ese día el número contesta como ese giro.
2. Se personaliza el embudo con el diagnóstico: nombre del negocio, productos y
   precios, nombre del agente. Son unos 15 minutos.
3. Se confirma que los datos de prueba del giro estén frescos (fechas de esta
   semana).

El botón «Crear demo desde diagnóstico» se construye después de 3 o 4 demos
hechas a mano, cuando sepamos qué datos sí importan.

### El modo demo

Un interruptor arriba de la barra lateral, que solo existe en la organización con
el extra «Modo demo» (Superadmin). Al encenderlo carga un consultorio de
oftalmología inventado, con fechas de esta semana, y abre una guía debajo de la
pantalla real. Los pacientes de ejemplo se renuevan solos una vez al día; el botón
de la flecha los deja como nuevos antes de una demo. Los que escribieron de verdad
al número de demo no se tocan.

Construido el 3 de diciembre: Inbox y Pipeline. Siguen Reuniones y Scorecard. Se
agrega en `src/features/demo/recorrido.js`.

### La presentación (8 de diciembre)

El demo para médicos completo, con sus nueve momentos, vive en el mismo CRM. Debajo
del interruptor está «Presentar», que abre `/presentar` en otra pestaña:

- **La pestaña de quien presenta** trae el guion del momento en curso, ya con el
  trato y el consultorio del médico. Los datos se traen pegando el enlace de su
  invitación (Prospección vive en otra cuenta) o se llenan a mano, junto con
  quién da la demo. Ahí se anotan las respuestas de la conversación, se marca la
  fase, se eligen el arranque, el plan y la fecha, se marca la oferta vigente y,
  al colgar, se crea la propuesta.
- **La pestaña que se comparte** es la app con el modo demo. En los momentos de
  conversación muestra láminas a pantalla completa y en el demo pasa sola a las
  pantallas reales. Las dos pestañas avanzan juntas.

El guion es copia del documento «El demo de Flow Hub · Estructura y primer guion»:
si cambia allá, se cambia en `src/features/demo/secuencia.js`, igual que los precios
si cambian en el Catálogo. En desarrollo, `/dev/laminas`, `/dev/presentar` y
`/dev/pantalla` sirven para revisarla sin sesión.

## Las tres plantillas

Cada plantilla trae: embudo, scoring, productos de ejemplo, instrucciones del
agente, unos 80 leads ficticios con conversaciones del giro, y problemas
sembrados a propósito para que el Gerente tenga qué señalar.

### Médicos de élite

**Por qué compran:** estatus. Quieren que su consultorio se sienta del nivel de
su consulta.

- **Embudo**: Primer contacto → Calificado → Cita agendada → Asistió →
  Tratamiento o cirugía.
- **Productos**: consulta, 3 o 4 estudios, 2 o 3 cirugías con rango de precio.
- **Agente**: trato de concierge, breve y cálido. Agenda solo, sin mandar a
  llamar. Pasa a una persona las urgencias.
- **Problemas sembrados**: pacientes que asistieron y no regresaron por su
  cirugía, citas sin marcar, gente que preguntó precio y nadie siguió.
- **Lo que hay que remarcar**: la cita se agenda en un minuto, a cualquier hora,
  con la imagen de un consultorio de primer nivel. Y el dinero que hay en los
  que asistieron y no se operaron.

### Colegios privados

**Por qué compran:** estatus, y la temporada de inscripciones. Hay que verlos por
partida doble.

- **Dos embudos**:
  - Admisiones (familias nuevas): Informes → Visita al plantel → Examen o
    entrevista → Inscripción.
  - Familias actuales: Reinscripción → Servicios adicionales (transporte,
    actividades, cursos de verano).
- **Agente**: da informes, agenda la visita al plantel y contesta dudas de
  familias actuales sin saturar a la recepción.
- **Problemas sembrados**: familias que visitaron y no se inscribieron, familias
  actuales que no han confirmado reinscripción.
- **Lo que hay que remarcar**: el flujo de mensajes es bajo casi todo el año y
  explota en temporada. El valor está en no perder ninguna familia en ese pico,
  y en la reinscripción, que es dinero que ya tienen y pueden perder.

### Ejecutivos de multinivel (salud y suplementos)

**Por qué compran:** un testimonio genera una avalancha de mensajes y hoy los
contestan a mano, tarde y sin orden.

- **Dos caminos en el mismo embudo**: quien quiere comprar el producto y quien
  quiere el negocio. El agente distingue al segundo (perfil de distribuidor) y lo
  pasa a una persona.
- **Agente**: rápido, cálido, sin promesas de salud. **Nunca afirma que un
  producto cura, trata o previene una enfermedad.**
- **Trafficker**: cada publicación con su código, para ver qué testimonio trajo
  ventas.
- **Problemas sembrados**: 40 mensajes de una misma publicación, la mitad sin
  respuesta; prospectos de negocio mezclados con compradores.
- **Lo que hay que remarcar**: la avalancha contestada en segundos, y saber qué
  publicación vendió.

### El número y el agente (8 de diciembre)

El +1 956 476 0388 es un número comprado en Zernio. Vive en el perfil «DEMO Flow
Hub CRM» y nunca se publica. Zernio amarra cada número comprado a un perfil: si
se conecta desde otra organización, lo rechaza con «el número vive en…», y hay
que moverlo antes en Zernio (Phone → All numbers → Move to profile).

Lo que entra por ese número cae en Clínica Aurora, que es el embudo más antiguo
(el conmutador está apagado). Ahí contesta Valeria, con sus instrucciones en
Agente › Conocimiento y cuatro servicios en el Catálogo: valoración ($1,200),
cirugía refractiva ($28,000 a $36,000), catarata (~$35,000 por ojo) y retina
(~$22,000). Son los mismos datos que enseñan los pacientes de ejemplo: si cambia
uno, se cambian los dos.

## Pendientes

- Escribir las conversaciones ficticias de cada giro (modelo económico, por
  centavos).
- Montar el diagnóstico como formulario en la landing.
