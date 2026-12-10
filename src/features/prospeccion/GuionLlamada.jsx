/* El guion para llamarle a un médico que mostró interés en su invitación.
 *
 * Es el mismo para todos; cambian el nombre, quién llama, cuándo se le mandó
 * y, sobre todo, el tema: lo que tocó en su invitación. Eso se usa para llegar
 * preparado y no se le dice: saber que lo estuvimos viendo lo incomoda.
 *
 * El texto está escrito para decirse en voz alta. Si se cambia, que siga
 * sonando a una persona hablando. */
import { X, Phone } from 'lucide-react'
import { alTocarFondo } from '@/lib/alTocarFondo'
import { EVENTOS, interesDe } from '@/lib/interes'
import { VENTAJAS, trato } from '@/lib/invitacion'
import { numerosDe } from '@/lib/tareasProspeccion'

const DIA = 86400000

function cuandoSeMando(inv) {
  const d = inv?.enviadaEn?.toDate?.()
  if (!d) return 'Hace unos días'
  if (Date.now() - d.getTime() < 6 * DIA) {
    const hoy = new Date().toDateString() === d.toDateString()
    return hoy ? 'Hoy' : `El ${d.toLocaleDateString('es-MX', { weekday: 'long' })}`
  }
  return `El ${d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}`
}

const Dice = ({ children }) => (
  <p className="my-2 rounded-card border-l-4 border-accent-blue bg-surface-2 px-3.5 py-2.5 text-[14px] leading-relaxed text-primary">«{children}»</p>
)
const Nota = ({ children }) => <p className="my-2 text-[13px] leading-relaxed text-secondary">{children}</p>
const Titulo = ({ children }) => <h3 className="mb-1 mt-5 font-display text-[14.5px] font-extrabold text-primary">{children}</h3>

export default function GuionLlamada({ p, inv, quien, onCerrar }) {
  const t = trato(p?.nombre || inv?.medico?.nombre, p?.tratamiento || inv?.medico?.tratamiento) || 'doctor'
  const doctor = /^Dra\./.test(t) ? 'la doctora' : 'el doctor'
  const aQuien = /^Dra\./.test(t) ? `a la ${t}` : /^Dr\./.test(t) ? `al ${t}` : `a ${t}`
  const yo = String(quien || '').split(/\s+/)[0] || 'tu nombre'
  const saludo = new Date().getHours() < 12 ? 'Buenos días' : 'Buenas tardes'
  const cuando = cuandoSeMando(inv)
  const i = interesDe(inv)
  const hechos = i?.hechos || []
  const ventajas = [...new Set((inv?.recorrido || []).filter(x => x.e === 'ventaja' && x.d).map(x => x.d))]
    .map(id => VENTAJAS.find(v => v.id === id)?.titulo).filter(Boolean)
  const { celular, consultorio } = numerosDe(p)

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-4" {...alTocarFondo(onCerrar)}>
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-card bg-surface p-6 shadow-card-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-extrabold text-primary">Guion para llamarle {aQuien}</h2>
            <p className="text-[12.5px] text-tertiary">Lo que buscamos es una sola cosa: apartar los 30 minutos de su demo.</p>
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1 text-tertiary hover:text-primary"><X size={18} /></button>
        </div>

        {(celular || consultorio) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {celular && <a href={`tel:${celular}`} className="inline-flex items-center gap-1.5 rounded-btn bg-accent-blue px-3 py-2 text-[13px] font-bold text-white no-underline"><Phone size={14} /> Su celular · {celular}</a>}
            {consultorio && <a href={`tel:${consultorio}`} className="inline-flex items-center gap-1.5 rounded-btn border border-border px-3 py-2 text-[13px] font-semibold text-primary no-underline"><Phone size={14} /> Consultorio · {consultorio}</a>}
          </div>
        )}

        <Titulo>Antes de marcar</Titulo>
        {hechos.length > 0 ? (
          <>
            <Nota>Esto hizo en su invitación. Te sirve para llegar preparado; no se lo digas.</Nota>
            <ul className="ml-4 list-disc text-[13px] text-secondary">
              {hechos.map(e => <li key={e}>{EVENTOS[e].texto}</li>)}
            </ul>
          </>
        ) : <Nota>Todavía no sabemos qué vio: si le mandaste el PDF, solo se registra cuando toca un botón.</Nota>}
        {hechos.includes('agente') && !hechos.includes('demo') && (
          <Nota><b className="text-primary">Tocó «Agendar mi demo» y no terminó.</b> Algo lo detuvo: ningún horario le quedó o se distrajo. Es la llamada más fácil; ve directo a los dos horarios.</Nota>
        )}
        {hechos.includes('asesor') && (
          <Nota><b className="text-primary">Tocó «Hablar con una persona».</b> Revisa tu WhatsApp antes de marcar: puede que ya te haya escrito.</Nota>
        )}
        <Nota>Ten dos horarios listos en tu agenda.</Nota>

        <Titulo>Si contesta {doctor}</Titulo>
        <Dice>{saludo}, {t}. Habla {yo}, de Flow Hub. {cuando} le mandamos una invitación por WhatsApp. ¿Tiene dos minutos?</Dice>
        <Nota>Si dice que sí:</Nota>
        <Dice>Gracias. Le llamo porque prefiero explicárselo de viva voz y no por mensaje. ¿Hubo algo de la invitación que le llamara la atención?</Dice>
        <Nota><b className="text-primary">{doctor === 'la doctora' ? 'Déjala' : 'Déjalo'} hablar.</b> Lo que conteste es el tema de la llamada.{ventajas.length > 0 && <> Si no se acuerda, empieza por {ventajas.map(v => `«${v}»`).join(' y ')}, que fue lo que abrió.</>} Si contesta vago, sigue con esto:</Nota>
        <Dice>Le cuento en corto. En casi todos los consultorios que vemos, la agenda tiene buen movimiento. Lo que se nos va es una parte de los pacientes que ya escribieron: un mensaje que contestamos tarde, una cotización a la que nadie le dio seguimiento. Eso es lo que le enseñamos en la demostración, con su consultorio como ejemplo.</Dice>
        <Nota>Una sola pregunta, de las que sabe de memoria:</Nota>
        <Dice>Para que la demo le sirva, ¿quién le lleva hoy la agenda, usted o su asistente?</Dice>
        <Nota>Si es la asistente, invítala también: ella va a usar el sistema todos los días.</Nota>
        <Dice>Son 30 minutos por videollamada. ¿Le queda mejor el [día] a las [hora] o el [día] a las [hora]?</Dice>
        <Dice>Listo. Le mando la confirmación por WhatsApp a este número.</Dice>

        <Titulo>Si contesta la asistente</Titulo>
        <Nota>Es lo más probable si marcas al consultorio. Cuida la agenda de {doctor} y es quien más gana con la demo.</Nota>
        <Dice>{saludo}, habla {yo}, de Flow Hub. {cuando} le mandamos {aQuien} una invitación por WhatsApp, y le llamo para darle seguimiento. ¿Usted le lleva la agenda?</Dice>
        <Dice>La demostración es de 30 minutos y trata justo de cómo dar seguimiento a los pacientes que les escriben, así que también le va a servir a usted. ¿Me ayuda a apartarle un espacio? Puede ser el [día] a las [hora] o el [día] a las [hora].</Dice>
        <Nota>Si ella no puede decidir:</Nota>
        <Dice>Entiendo. ¿A qué hora me conviene llamarle directamente?</Dice>
        <Nota>Al cerrar la tarea, deja la siguiente a esa hora exacta.</Nota>

        <Titulo>Si pone una objeción</Titulo>
        <Nota><b className="text-primary">«Mándeme la información»</b></Nota>
        <Dice>Claro. La invitación ya la trae. En la demo le enseño cómo se vería con los números de su consultorio, y eso por mensaje no se puede. ¿Le aparto el [día]?</Dice>
        <Nota><b className="text-primary">«Ya tengo una agencia»</b></Nota>
        <Dice>Qué bueno, eso ayuda mucho. La agencia trae a los pacientes; nosotros trabajamos lo que pasa después de que escriben. Las dos cosas se complementan.</Dice>
        <Nota><b className="text-primary">«¿Cuánto cuesta?»</b></Nota>
        <Dice>Depende de cuántos pacientes le escriben al mes. En la demo le doy el número exacto para su caso.</Dice>
        <Nota><b className="text-primary">«No tengo tiempo»</b></Nota>
        <Dice>Lo entiendo. Por eso es media hora y por videollamada. ¿Le acomoda más temprano o al terminar consulta?</Dice>

        <Titulo>Lo que no se dice</Titulo>
        <ul className="ml-4 list-disc text-[13px] leading-relaxed text-secondary">
          <li>Que vimos que abrió la invitación, cuántas veces o qué tocó. Se siente vigilado y se cae la llamada.</li>
          <li>Nada que suene a que le faltan pacientes o a que tiene que vender. Atiende; vender y dar seguimiento es trabajo de su equipo.</li>
        </ul>

        <Titulo>Al colgar</Titulo>
        <Nota>Marca la tarea como hecha y elige cómo te fue. Si agendó, aparta el horario desde su invitación para que le llegue la confirmación.</Nota>
      </div>
    </div>
  )
}
