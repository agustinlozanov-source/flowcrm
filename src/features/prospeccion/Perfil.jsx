/* El perfil del médico: la cuenta de su consulta, cuatro señales de un toque y,
 * con eso, su rate. Las cirugías con monto son opcionales: investigarlas una
 * por una frenaba la prospección. Las reglas están en src/lib/prospeccion.js. */
import { useState } from 'react'
import clsx from 'clsx'
import { ExternalLink, Plus, Trash2 } from 'lucide-react'
import { CALCULO_VACIO, CIRUGIAS_POR_100, DONDE_BUSCAR, GUIA_OCUPACION, PERFILES, SENALES, buscarEn, calcularIngreso, ocupacionDe, perfilDe } from '@/lib/prospeccion'
import Campo from './Campo'

const pesos = (n) => '$' + Math.round(n || 0).toLocaleString('es-MX')
const pista = (k) => <span className="block text-[11px] text-tertiary mt-1">{DONDE_BUSCAR[k]}</span>

function Filas({ titulo, ayuda, filas, cambiar, conDonde }) {
  const set = (i, k, v) => cambiar(filas.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  return (
    <div>
      <p className="text-[12px] font-semibold text-secondary">{titulo}</p>
      {pista(ayuda)}
      <div className="mt-2 space-y-1.5">
        {filas.map((x, i) => (
          <div key={i} className="grid gap-1.5 grid-cols-[minmax(0,1fr)_110px_80px_auto] items-center">
            <input className="input" placeholder={conDonde ? 'Cirugía o procedimiento' : 'Concepto'} value={x.nombre || ''} onChange={e => set(i, 'nombre', e.target.value)} />
            <input className="input" inputMode="numeric" placeholder="Precio" value={x.precio || ''} onChange={e => set(i, 'precio', e.target.value.replace(/[^\d]/g, ''))} />
            <input className="input" inputMode="numeric" placeholder="Al mes" value={x.alMes || ''} onChange={e => set(i, 'alMes', e.target.value.replace(/[^\d.]/g, ''))} />
            <button type="button" onClick={() => cambiar(filas.filter((_, j) => j !== i))} aria-label="Quitar" className="p-1.5 text-tertiary hover:text-red-600"><Trash2 size={14} /></button>
            {conDonde && <input className="input col-span-3" placeholder="Dónde lo hace (clínica, hospital…)" value={x.donde || ''} onChange={e => set(i, 'donde', e.target.value)} />}
          </div>
        ))}
        <button type="button" onClick={() => cambiar([...filas, { nombre: '', precio: '', alMes: '', donde: '' }])} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-blue">
          <Plus size={13} /> Agregar
        </button>
      </div>
    </div>
  )
}

const Abrir = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-accent-blue">{children} <ExternalLink size={11} /></a>
)

export default function Perfil({ p, cambiar, especialidad, minimo, referencia, guardarReferencia }) {
  const c = { ...CALCULO_VACIO, ...(p.calculo || {}) }
  const r = perfilDe(p)
  const [masIngresos, setMasIngresos] = useState(() => !!(c.procedimientos.length || c.otros.length))
  const ir = buscarEn(p, especialidad)

  const poner = (cambio) => {
    const calculo = { ...c, ...cambio }
    // Con los cupos libres la ocupación sale sola.
    const o = ocupacionDe(calculo)
    if (o !== null) calculo.ocupacion = o
    else if ('cuposLibres' in cambio) calculo.ocupacion = ''
    const i = calcularIngreso(calculo)
    cambiar({ calculo, ...(i.total ? { ingresoMensual: String(i.total), ingresoComo: i.texto } : {}) })
  }
  const set = (k) => (e) => poner({ [k]: e.target.value.replace(/[^\d.]/g, '') })
  const esCandidato = r.rate !== null && r.rate >= minimo

  return (
    <section className="rounded-card border border-border bg-surface p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[14px] font-extrabold text-primary">Su perfil</p>
        <div className="flex gap-3 text-[12px] font-semibold">
          {referencia && <button type="button" onClick={() => poner(referencia)} className="text-accent-blue">Usar referencias de {especialidad}</button>}
          {c.precioConsulta && <button type="button" onClick={() => guardarReferencia({ precioConsulta: c.precioConsulta, minutos: c.minutos })} className="text-secondary hover:text-primary">Guardar como referencia</button>}
        </div>
      </div>

      <div>
        <p className="text-[12px] font-semibold text-secondary mb-2">1. Su consulta <span className="ml-1"><Abrir href={ir.doctoralia}>Doctoralia</Abrir></span></p>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
          <Campo etiqueta="Precio"><input className="input" inputMode="numeric" value={c.precioConsulta} onChange={set('precioConsulta')} placeholder="$" /></Campo>
          <Campo etiqueta="Horas por semana"><input className="input" inputMode="numeric" value={c.horasSemana} onChange={set('horasSemana')} /></Campo>
          <Campo etiqueta="Minutos por cita"><input className="input" inputMode="numeric" value={c.minutos} onChange={set('minutos')} /></Campo>
          <Campo etiqueta="Cupos libres en 7 días"><input className="input" inputMode="numeric" value={c.cuposLibres} onChange={set('cuposLibres')} /></Campo>
        </div>
        {c.cuposLibres === '' && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px] text-tertiary">
            Si no se ven los cupos, usa su próxima cita libre:
            {GUIA_OCUPACION.map(g => (
              <button key={g.cuando} type="button" onClick={() => poner({ ocupacion: g.ocupacion })}
                className={clsx('rounded-full border px-2 py-0.5', Number(c.ocupacion) === g.ocupacion ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-secondary')}>{g.cuando}</button>
            ))}
          </div>
        )}
        {r.agenda && (
          <div className="mt-3 grid gap-2 grid-cols-3">
            {[['Agenda ocupada', `${Math.round(r.agenda.ocupacion)}%`], ['Factura en consultas', `${pesos(r.agenda.factura)} al mes`], ['Le queda sin llenar', `${pesos(r.agenda.vacio)} al mes`]].map(([t, v]) => (
              <div key={t} className="rounded-btn bg-surface-2 px-3 py-2">
                <div className="text-[11px] text-secondary">{t}</div>
                <div className="text-[14px] font-bold text-primary">{v}</div>
              </div>
            ))}
          </div>
        )}
        {r.agenda?.cirugias > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-btn bg-surface-2 px-3 py-2 text-[12.5px] text-secondary">
            <span><b className="text-primary">Cerca de {r.agenda.cirugias} cirugías al mes</b>{r.agenda.deCirugias > 0 && <> · <b className="text-primary">{pesos(r.agenda.deCirugias)}</b></>}</span>
            <label className="flex items-center gap-2">a <input className="input !w-[110px] !py-1 !bg-surface" inputMode="numeric" value={c.precioCirugia} onChange={set('precioCirugia')} placeholder="Precio" aria-label="Precio de su cirugía más común" /> cada una</label>
            <span className="text-[11px] text-tertiary">Aproximado: {CIRUGIAS_POR_100[p.especialidad]} de cada 100 consultas en su especialidad. No cuenta para el rate.</span>
          </div>
        )}
      </div>

      <div>
        <p className="text-[12px] font-semibold text-secondary mb-2">2. Lo que se ve desde fuera</p>
        <div className="space-y-2.5">
          {SENALES.map(s => (
            <div key={s.id} className="grid gap-1.5 sm:grid-cols-[130px_minmax(0,1fr)] sm:items-center">
              <div className="flex gap-2 sm:block">
                <div className="text-[12.5px] font-semibold text-primary">{s.nombre}</div>
                <div className="flex gap-2">{(ir[s.id] || []).map(([t, href]) => <Abrir key={t} href={href}>{t}</Abrir>)}</div>
              </div>
              <div className="grid gap-1.5 grid-cols-3">
                {s.niveles.map((t, n) => {
                  const on = p.senales?.[s.id] === n
                  return (
                    <button key={t} type="button" aria-pressed={on} onClick={() => cambiar({ senales: { ...p.senales, [s.id]: on ? null : n } })}
                      className={clsx('rounded-btn border px-1 py-2 text-[11.5px] sm:text-[12px] leading-tight', on ? 'border-primary bg-primary text-white font-semibold' : 'border-border bg-surface text-secondary hover:text-primary')}>{t}</button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {masIngresos ? (
        <div className="space-y-4">
          <Filas titulo="Cirugías y procedimientos con monto" ayuda="procedimientos" filas={c.procedimientos} cambiar={v => poner({ procedimientos: v })} conDonde />
          <Filas titulo="Otros ingresos" ayuda="otros" filas={c.otros} cambiar={v => poner({ otros: v })} />
        </div>
      ) : (
        <button type="button" onClick={() => setMasIngresos(true)} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-blue">
          <Plus size={13} /> Agregar cirugías con monto (opcional, para cuando haya interés)
        </button>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4">
        <div className={clsx('font-display text-[38px] leading-none font-extrabold', esCandidato ? 'text-green-700' : 'text-primary')}>{r.rate ?? '—'}</div>
        <div className="flex-1 min-w-[200px]">
          <p className="text-[14px] font-bold text-primary">
            {r.rate === null ? 'Rate pendiente' : esCandidato ? 'Es candidato' : 'Por ahora no'}{r.tipo && ` · ${PERFILES[r.tipo].nombre}`}
          </p>
          <p className="text-[12px] text-secondary">{r.rate === null ? `Falta: ${r.faltan.join(', ')}.` : `De 100. Candidato desde ${minimo}.`} {r.tipo && PERFILES[r.tipo].ayuda}</p>
        </div>
      </div>
    </section>
  )
}
