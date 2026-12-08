/* La invitación, tal como la ve el médico.
 *
 * El mismo componente pinta la vista previa del editor, la página pública que
 * abre el médico y el PDF (la página impresa). Por eso no depende del tema de
 * la app: blanco y negro de Flow Hub con el degradado como acento, y estilos
 * que se imprimen igual que se ven.
 *
 * Cada botón avisa con `onEvento`, que es de donde sale la puntuación de
 * interés (ver src/lib/interes.js).
 */
import { useCallback, useState } from 'react'
import {
  SearchCheck, TrendingUp, Rocket, Stethoscope, ReceiptText, CalendarCheck, MessageCircle, Play, Globe, ChevronDown,
  BotMessageSquare, Headset, UserRoundCheck, Database, LineChart, FileBarChart, Cpu, Compass, GraduationCap, Linkedin, Mail, LayoutGrid,
} from 'lucide-react'
import { PILARES, PRUEBA_BASE, PRUEBA_VIEJA, VENTAJAS, afirmaAlgo, enlacesDe, trato } from '@/lib/invitacion'
import { nombreEspecialidad } from '@/lib/prospeccion'
import VideosFlowHub from './VideosFlowHub'
import AgendarDemo from './AgendarDemo'
import { SeccionGoogle } from './GoogleEnInvitacion'

const DEGRADADO = 'linear-gradient(110deg, #1aab99, #0066ff, #3533cd)'
const TITULAR = { fontFamily: "'Plus Jakarta Sans', Inter, Arial, sans-serif" }
const ICONO_PILAR = [Cpu, Compass, GraduationCap]
// Tonos del degradado de la marca, oscurecidos lo justo para leer blanco encima.
const PAD = {
  vendedor: { Icono: BotMessageSquare, color: '#0d7a6d' },
  atencion: { Icono: Headset, color: '#0a6f9c' },
  seguimiento: { Icono: UserRoundCheck, color: '#0058db' },
  base: { Icono: Database, color: '#2447d6' },
  predictibilidad: { Icono: LineChart, color: '#3533cd' },
  reporte: { Icono: FileBarChart, color: '#070708' },
}
const pesos = (n, moneda = 'MXN') => `$${Math.round(Number(n) || 0).toLocaleString('es-MX')} ${moneda}`
const iniciales = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()

function Seccion({ Icono, titulo, children }) {
  return (
    <section className="py-8 border-t border-[#e8e8ed] break-inside-avoid">
      {titulo && (
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: DEGRADADO }}><Icono size={22} /></span>
          <h2 className="text-[22px] sm:text-[25px] font-extrabold leading-tight tracking-tight" style={TITULAR}>{titulo}</h2>
        </div>
      )}
      {children}
    </section>
  )
}

function Ventaja({ v, alTocar }) {
  const [abierta, setAbierta] = useState(false)
  const { Icono, color } = PAD[v.id]
  return (
    <button type="button" aria-expanded={abierta} onClick={() => { if (!abierta) alTocar(); setAbierta(!abierta) }}
      className="flex flex-col items-start rounded-2xl p-4 text-left text-white break-inside-avoid" style={{ background: color }}>
      <span className="flex w-full items-start justify-between">
        <Icono size={30} strokeWidth={1.75} />
        <ChevronDown size={18} className={`print:hidden opacity-80 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </span>
      <span className="mt-4 text-[16px] font-extrabold leading-tight" style={TITULAR}>{v.titulo}</span>
      <span className={`${abierta ? 'block' : 'hidden'} print:block mt-2 text-[13.5px] leading-snug`}>{v.texto}</span>
    </button>
  )
}

/**
 * @param inv       la invitación (ver EditorInvitacion)
 * @param onEvento  (evento, detalle) => void · registra lo que toca el médico
 * @param rastreo   enlace público de la invitación. Con él los botones pasan
 *                  primero por ahí: es lo que permite contar los del PDF.
 * @param abrir     'sitio', 'video' o 'agente' · llega del PDF o del correo y abre
 *                  los videos o la agenda de una vez
 * @param agenda    { orgId, id } · sin esto la agenda es de ejemplo
 */
export default function InvitacionDoc({ inv, onEvento, rastreo, abrir, agenda }) {
  // Qué panel de videos está abierto: 'lista', 'video' o nada.
  const [videos, setVideos] = useState(abrir === 'video' ? 'video' : abrir === 'sitio' ? 'lista' : '')
  const [agendando, setAgendando] = useState(abrir === 'agente')
  const m = inv.medico || {}
  const a = inv.asesor || {}
  const c = inv.cotizacion || {}
  const partidas = (c.partidas || []).filter(x => x.concepto || Number(x.precio))
  const total = partidas.reduce((s, x) => s + (Number(x.precio) || 0), 0)
  const enlaces = enlacesDe(inv)
  const saludo = trato(m.nombre, m.tratamiento)
  const avisar = (e, d) => onEvento?.(e, d)
  const cerrarVideos = useCallback(() => setVideos(''), [])
  const cerrarAgenda = useCallback(() => setAgendando(false), [])
  const boton = (e) => ({
    href: rastreo && e !== 'correo' ? `${rastreo}?ir=${e}` : enlaces[e] || '#',
    ...(e === 'correo' ? {} : { target: '_blank', rel: 'noreferrer' }),
    onClick: (ev) => {
      avisar(e)
      if (rastreo || !['sitio', 'video', 'agente'].includes(e)) return
      ev.preventDefault()
      if (e === 'agente') setAgendando(true)
      else setVideos(e === 'video' ? 'video' : 'lista')
    },
  })
  const clase = 'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-bold no-underline'

  return (
    <article className="bg-white text-[#070708] font-sans" style={{ fontFamily: "Inter, 'Helvetica Neue', Arial, sans-serif" }}>
      {videos && <VideosFlowHub video={enlaces.video} sitio={enlaces.sitio} inicial={videos} onEvento={avisar} onCerrar={cerrarVideos} />}
      {agendando && <AgendarDemo invitacion={agenda} asesor={a.nombre} whatsapp={enlaces.agente || enlaces.asesor} onCerrar={cerrarAgenda} />}
      {/* Portada */}
      <header className="bg-[#070708] text-white">
        <div className="h-[6px]" style={{ background: DEGRADADO }} />
        <div className="px-6 sm:px-12 pt-8 pb-10">
          <div className="flex items-center justify-between gap-4">
            <img src="/flowhub-logo2.png" alt="Flow Hub" className="h-9 w-auto" />
            <p className="text-right text-[12.5px] text-white/70">
              {inv.fecha || new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div className="mt-12 flex flex-col-reverse gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[17px] font-semibold text-white/80">Atención</p>
              <h1 className="mt-1 text-[34px] sm:text-[46px] font-extrabold leading-[1.05] tracking-tight" style={TITULAR}>
                {m.tratamiento && !/^dra?\.?\s/i.test(m.nombre || '') ? `${m.tratamiento} ` : ''}{m.nombre || 'Nombre del médico'}
              </h1>
              <p className="mt-3 text-[16px] text-white/80">
                {[m.especialidadNombre || nombreEspecialidad(m.especialidad), m.atiende, [m.ciudad, m.estado].filter(Boolean).join(', ')].filter(x => x && x !== '—').join(' · ')}
              </p>
            </div>
            {m.foto && <img src={m.foto} alt="" className="size-32 sm:size-44 shrink-0 rounded-full object-cover" />}
          </div>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            {enlaces.video && <a {...boton('video')} className={`${clase} bg-white text-[#070708]`}><Play size={18} /> Vea cómo funciona</a>}
            <a {...boton('agente')} className={`${clase} text-white`} style={{ background: '#0058db' }}><CalendarCheck size={18} /> Agendar mi demo</a>
          </div>
        </div>
      </header>

      <div className="px-6 sm:px-12 pb-10">
        {/* El gancho. «Encontramos» solo si de verdad se comprobó algo. */}
        <section className="py-8 break-inside-avoid">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: DEGRADADO }}><SearchCheck size={22} /></span>
            <p className="text-[17px] font-bold text-[#3a3a3c]">{afirmaAlgo(inv.gancho?.id) ? 'Lo que encontramos' : 'Lo que vale la pena revisar'}{/^Dra?\. /.test(saludo) && `, ${saludo}`}</p>
          </div>
          <h2 className="text-[27px] sm:text-[34px] font-extrabold leading-[1.12] tracking-tight" style={TITULAR}>{inv.gancho?.titulo}</h2>
          <p className="mt-4 text-[16.5px] leading-relaxed text-[#3a3a3c]">{inv.gancho?.texto}</p>
        </section>

        <SeccionGoogle google={inv.google} Seccion={Seccion} TITULAR={TITULAR} />

        {inv.costo && (
          <Seccion Icono={TrendingUp} titulo="La oportunidad">
            <p className="text-[17px] leading-relaxed font-semibold">{inv.costo}</p>
          </Seccion>
        )}

        <Seccion Icono={Rocket} titulo="Lo que proponemos">
          <p className="text-[16px] leading-relaxed text-[#3a3a3c]">{inv.propuesta}</p>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            {PILARES.map((p, i) => {
              const Icono = ICONO_PILAR[i]
              return (
                <div key={p.titulo}>
                  <Icono size={28} strokeWidth={1.75} className="text-[#0058db]" />
                  <p className="mt-2 text-[16px] font-extrabold">{p.titulo}</p>
                  <p className="mt-1 text-[14px] leading-snug text-[#3a3a3c]">{p.texto}</p>
                </div>
              )
            })}
          </div>
        </Seccion>

        <Seccion Icono={LayoutGrid} titulo="Lo que gana su consultorio">
          <p className="print:hidden -mt-2 mb-4 text-[14px] text-[#3a3a3c]">Toque la que más le interese.</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {VENTAJAS.map(v => <Ventaja key={v.id} v={v} alTocar={() => avisar('ventaja', v.id)} />)}
          </div>
        </Seccion>

        {inv.prueba && (
          <Seccion Icono={Stethoscope} titulo="En la industria médica">
            <p className="text-[17px] leading-relaxed font-semibold">{PRUEBA_VIEJA.test(inv.prueba) ? PRUEBA_BASE : inv.prueba}</p>
          </Seccion>
        )}

        {/* La cotización, solo cuando aplica */}
        {c.incluir && partidas.length > 0 && (
          <Seccion Icono={ReceiptText} titulo="Propuesta económica">
            <table className="w-full text-[15px]">
              <tbody>
                {partidas.map((x, i) => (
                  <tr key={i} className="border-b border-[#e8e8ed]">
                    <td className="py-3 pr-4 align-top">
                      <p className="font-semibold">{x.concepto}</p>
                      {x.detalle && <p className="text-[13px] text-[#6e6e73] mt-0.5">{x.detalle}</p>}
                    </td>
                    <td className="py-3 text-right align-top whitespace-nowrap font-semibold">{pesos(x.precio, c.moneda)}</td>
                  </tr>
                ))}
                {partidas.length > 1 && (
                  <tr>
                    <td className="pt-3 font-extrabold">Total</td>
                    <td className="pt-3 text-right font-extrabold whitespace-nowrap">{pesos(total, c.moneda)}</td>
                  </tr>
                )}
              </tbody>
            </table>
            {(c.nota || c.vigencia) && (
              <p className="mt-3 text-[13px] text-[#6e6e73]">{[c.nota, c.vigencia && `Vigencia: ${c.vigencia}.`].filter(Boolean).join(' ')}</p>
            )}
          </Seccion>
        )}

        {/* Las acciones */}
        <div className="rounded-3xl px-6 py-9 text-center text-white break-inside-avoid" style={{ background: 'linear-gradient(110deg, #0d7a6d, #0058db, #3533cd)' }}>
          <p className="text-[26px] font-extrabold leading-tight" style={TITULAR}>Véalo funcionando en su consultorio</p>
          <p className="mt-2 text-[15px]">Una demostración de 30 minutos, sin compromiso.</p>
          <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-3">
            <a {...boton('agente')} className={`${clase} bg-[#070708] text-white`}><CalendarCheck size={18} /> Agendar mi demo</a>
            {enlaces.asesor && <a {...boton('asesor')} className={`${clase} bg-white text-[#070708]`}><MessageCircle size={18} /> Hablar con {a.nombre?.split(' ')[0] || 'una persona'}</a>}
            <a {...boton('sitio')} className={`${clase} border border-white/60 text-white`}><Globe size={18} /> Conocer más de Flow Hub</a>
          </div>
          <p className="mt-4 text-[13px]">Elija el día y la hora. La confirmación le llega a su correo.</p>
        </div>

        {/* El asesor, sin título: la foto y los datos se explican solos. */}
        <section className="py-12 break-inside-avoid">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {a.foto
              ? <img src={a.foto} alt="" className="size-24 shrink-0 rounded-full object-cover" />
              : <span className="grid size-24 shrink-0 place-items-center rounded-full bg-[#070708] text-white text-[26px] font-bold">{iniciales(a.nombre)}</span>}
            <div>
              <p className="text-[20px] font-extrabold">{a.nombre || 'Tu nombre'}</p>
              <p className="text-[15px] text-[#3a3a3c]">{[a.puesto, 'Flow Hub'].filter(Boolean).join(' · ')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {enlaces.asesor && <a {...boton('asesor')} className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] px-4 py-2 text-[13.5px] font-semibold text-[#070708] no-underline"><MessageCircle size={16} /> WhatsApp</a>}
                {enlaces.linkedin && <a {...boton('linkedin')} className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] px-4 py-2 text-[13.5px] font-semibold text-[#070708] no-underline"><Linkedin size={16} /> LinkedIn</a>}
                {enlaces.correo && <a {...boton('correo')} className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] px-4 py-2 text-[13.5px] font-semibold text-[#070708] no-underline"><Mail size={16} /> {a.correo}</a>}
              </div>
            </div>
          </div>
        </section>

        <footer data-final className="pt-6 border-t border-[#e8e8ed] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6e6e73]">
          <span>Preparado con información pública de su consultorio. Ref. {inv.codigo}</span>
          <span className="font-bold text-[#070708]">flowhub.team</span>
        </footer>
      </div>
    </article>
  )
}
