/* La invitación, tal como la ve el médico.
 *
 * El mismo componente pinta la vista previa del editor, la página pública que
 * abre el médico y el PDF (la página impresa). Por eso no depende del tema de
 * la app: blanco y negro de Flow Hub con el degradado como acento, y estilos
 * que se imprimen igual que se ven.
 */
import { PILARES, waLink } from '@/lib/invitacion'
import { nombreEspecialidad } from '@/lib/prospeccion'

const DEGRADADO = 'linear-gradient(110deg, #1aab99, #0066ff, #3533cd)'
const pesos = (n, moneda = 'MXN') => `$${Math.round(Number(n) || 0).toLocaleString('es-MX')} ${moneda}`
const iniciales = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()

function Seccion({ etiqueta, children }) {
  return (
    <section className="py-7 border-t border-[#e8e8ed] break-inside-avoid">
      {etiqueta && <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8e8e93] mb-3">{etiqueta}</p>}
      {children}
    </section>
  )
}

/**
 * @param inv     la invitación (ver EditorInvitacion)
 * @param onCta   (tipo, url) => void · para contar el clic antes de abrir
 */
export default function InvitacionDoc({ inv, onCta }) {
  const m = inv.medico || {}
  const a = inv.asesor || {}
  const c = inv.cotizacion || {}
  const partidas = (c.partidas || []).filter(x => x.concepto || Number(x.precio))
  const total = partidas.reduce((s, x) => s + (Number(x.precio) || 0), 0)
  const textoAgente = `Hola, soy ${m.nombre || 'médico'}. Quiero agendar mi demo de Flow Hub. [${inv.codigo || ''}]`
  const urlAgente = inv.ctas?.agente ? waLink(inv.ctas.agente, textoAgente) : ''
  const urlAsesor = inv.ctas?.asesor ? waLink(inv.ctas.asesor, `Hola ${a.nombre?.split(' ')[0] || ''}, recibí la invitación de Flow Hub. [${inv.codigo || ''}]`) : ''
  const ir = (tipo, url) => (e) => {
    if (!onCta) return
    e.preventDefault()
    onCta(tipo, url)
  }

  return (
    <article className="bg-white text-[#070708] font-sans" style={{ fontFamily: "Inter, 'Helvetica Neue', Arial, sans-serif" }}>
      <div className="h-[6px]" style={{ background: DEGRADADO }} />
      <div className="px-8 sm:px-12 pt-8 pb-10">
        {/* Encabezado */}
        <header className="flex items-start justify-between gap-4 pb-8">
          <img src="/logo.png" alt="Flow Hub" className="h-7 w-auto" />
          <p className="text-right text-[11.5px] text-[#8e8e93]">
            Diagnóstico preparado para usted<br />
            {inv.fecha || new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </header>

        <div className="pb-8">
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#8e8e93] mb-2">Atención</p>
          <h1 className="text-[30px] sm:text-[38px] font-extrabold leading-[1.1] tracking-tight" style={{ fontFamily: "'Plus Jakarta Sans', Inter, Arial, sans-serif" }}>
            {m.tratamiento && !/^dra?\.?\s/i.test(m.nombre || '') ? `${m.tratamiento} ` : ''}{m.nombre || 'Nombre del médico'}
          </h1>
          <p className="mt-2 text-[15px] text-[#3a3a3c]">
            {[m.especialidadNombre || nombreEspecialidad(m.especialidad), m.atiende, [m.ciudad, m.estado].filter(Boolean).join(', ')].filter(x => x && x !== '—').join(' · ')}
          </p>
        </div>

        {/* El gancho */}
        <Seccion etiqueta="Lo que encontramos">
          <h2 className="text-[24px] sm:text-[28px] font-extrabold leading-[1.15] tracking-tight" style={{ fontFamily: "'Plus Jakarta Sans', Inter, Arial, sans-serif" }}>
            {inv.gancho?.titulo}
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[#3a3a3c]">{inv.gancho?.texto}</p>
          {inv.costo && (
            <div className="mt-5 rounded-2xl bg-[#f5f5f7] px-5 py-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8e8e93] mb-1">La oportunidad</p>
              <p className="text-[15px] leading-relaxed font-semibold">{inv.costo}</p>
            </div>
          )}
        </Seccion>

        {/* La propuesta */}
        <Seccion etiqueta="Lo que proponemos">
          <p className="text-[15px] leading-relaxed text-[#3a3a3c]">{inv.propuesta}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {PILARES.map(p => (
              <div key={p.titulo} className="rounded-2xl border border-[#e8e8ed] px-4 py-4">
                <div className="h-[3px] w-8 rounded-full mb-3" style={{ background: DEGRADADO }} />
                <p className="text-[14px] font-bold">{p.titulo}</p>
                <p className="mt-1 text-[13px] leading-snug text-[#3a3a3c]">{p.texto}</p>
              </div>
            ))}
          </div>
        </Seccion>

        {/* La prueba */}
        {inv.prueba && (
          <Seccion etiqueta="En la industria médica">
            <div className="rounded-2xl bg-[#070708] text-white px-6 py-5">
              <p className="text-[15px] leading-relaxed">{inv.prueba}</p>
            </div>
          </Seccion>
        )}

        {/* La cotización, solo cuando aplica */}
        {c.incluir && partidas.length > 0 && (
          <Seccion etiqueta="Propuesta económica">
            <table className="w-full text-[14px]">
              <tbody>
                {partidas.map((x, i) => (
                  <tr key={i} className="border-b border-[#e8e8ed]">
                    <td className="py-3 pr-4 align-top">
                      <p className="font-semibold">{x.concepto}</p>
                      {x.detalle && <p className="text-[12.5px] text-[#8e8e93] mt-0.5">{x.detalle}</p>}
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
              <p className="mt-3 text-[12.5px] text-[#8e8e93]">{[c.nota, c.vigencia && `Vigencia: ${c.vigencia}.`].filter(Boolean).join(' ')}</p>
            )}
          </Seccion>
        )}

        {/* Las acciones */}
        <Seccion>
          <div className="rounded-3xl px-6 py-7 text-center text-white" style={{ background: DEGRADADO }}>
            <p className="text-[22px] font-extrabold leading-tight" style={{ fontFamily: "'Plus Jakarta Sans', Inter, Arial, sans-serif" }}>
              Véalo funcionando con sus propios pacientes
            </p>
            <p className="mt-2 text-[14px] text-white/85">Una demostración de 30 minutos, sin compromiso.</p>
            <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-3">
              {urlAgente && (
                <a href={urlAgente} target="_blank" rel="noreferrer" onClick={ir('agente', urlAgente)}
                  className="inline-flex items-center justify-center rounded-full bg-[#070708] px-7 py-3.5 text-[15px] font-bold text-white no-underline min-w-[240px]">
                  Agendar mi demo
                </a>
              )}
              {urlAsesor && (
                <a href={urlAsesor} target="_blank" rel="noreferrer" onClick={ir('asesor', urlAsesor)}
                  className="inline-flex items-center justify-center rounded-full bg-white px-7 py-3.5 text-[15px] font-bold text-[#070708] no-underline min-w-[240px]">
                  Hablar con {a.nombre?.split(' ')[0] || 'una persona'}
                </a>
              )}
            </div>
            {urlAgente && <p className="mt-3 text-[12px] text-white/80">«Agendar mi demo» lo atiende nuestro asistente por WhatsApp y le da la cita en el momento.</p>}
          </div>
        </Seccion>

        {/* El asesor */}
        <Seccion etiqueta="Quién lo atiende">
          <div className="flex items-center gap-4">
            {a.foto
              ? <img src={a.foto} alt="" className="size-16 shrink-0 rounded-full object-cover" />
              : <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#070708] text-white text-[18px] font-bold">{iniciales(a.nombre)}</span>}
            <div className="text-[14px] leading-relaxed">
              <p className="text-[17px] font-extrabold">{a.nombre || 'Tu nombre'}</p>
              <p className="text-[#3a3a3c]">{[a.puesto, 'Flow Hub'].filter(Boolean).join(' · ')}</p>
              <p className="text-[#3a3a3c]">
                {[a.correo, a.whatsapp].filter(Boolean).join(' · ')}
                {a.linkedin && <> · <a href={a.linkedin} target="_blank" rel="noreferrer" className="text-[#0066ff] font-semibold no-underline">LinkedIn</a></>}
              </p>
            </div>
          </div>
        </Seccion>

        <footer className="pt-6 border-t border-[#e8e8ed] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8e8e93]">
          <span>Diagnóstico preparado con información pública de su consultorio. Ref. {inv.codigo}</span>
          <span className="font-bold text-[#070708]">flowhub.team</span>
        </footer>
      </div>
    </article>
  )
}
