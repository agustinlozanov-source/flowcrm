/* La prueba de WhatsApp en la ficha. Cada toque se guarda en el momento: entre
 * el mensaje y la respuesta pasan horas y la ficha se cierra. Las reglas están
 * en src/lib/atencion.js. */
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { MessageCircle, RotateCcw } from 'lucide-react'
import { FALTAS, MENSAJE_PRUEBA, QUIEN_CONTESTO, atencionDe, duracion, nivelNecesidad } from '@/lib/atencion'
import { waLink } from '@/lib/invitacion'
import Campo from './Campo'

const aCampo = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')
const opcion = (on) => clsx('rounded-btn border px-2.5 py-1.5 text-[12px]', on ? 'border-primary bg-primary text-white font-semibold' : 'border-border bg-surface text-secondary hover:text-primary')
const principal = 'inline-flex items-center gap-1.5 rounded-btn bg-primary px-3.5 py-2 text-[13px] font-bold text-white'

export default function Atencion({ p, cambiar }) {
  const a = p.atencion || {}
  const [, refrescar] = useState(0)
  useEffect(() => { const t = setInterval(() => refrescar(n => n + 1), 60000); return () => clearInterval(t) }, [])
  const r = atencionDe(p)
  const poner = (c) => cambiar({ ...a, ...c })
  const fecha = (k) => (e) => { const t = new Date(e.target.value).getTime(); if (t) poner({ [k]: t }) }
  const numero = p.whatsapp || p.telefono || p.telefonoClinica

  return (
    <section className="rounded-card border border-border bg-surface p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-[14px] font-extrabold text-primary">Cómo atiende por WhatsApp</p>
        {r && <button type="button" onClick={() => window.confirm('¿Borrar esta prueba y empezar otra?') && cambiar(null)} className="inline-flex items-center gap-1 text-[12px] font-semibold text-secondary hover:text-primary"><RotateCcw size={12} /> Repetir</button>}
      </div>

      {!r && (
        <>
          <p className="rounded-btn bg-surface-2 px-3 py-2 text-[13px] text-primary">{MENSAJE_PRUEBA}</p>
          <div className="flex flex-wrap items-center gap-3">
            {numero
              ? <a href={waLink(numero, MENSAJE_PRUEBA)} target="_blank" rel="noreferrer" onClick={() => poner({ enviadaEn: Date.now() })} className={principal}><MessageCircle size={15} /> Escribirle como paciente</a>
              : <span className="text-[12.5px] text-tertiary">Falta su WhatsApp o un teléfono.</span>}
            <span className="text-[12px] text-tertiary">Mándalo en su horario de consulta. El tiempo empieza a correr al abrirlo.</span>
          </div>
        </>
      )}

      {r && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Le escribimos"><input type="datetime-local" className="input" value={aCampo(a.enviadaEn)} onChange={fecha('enviadaEn')} /></Campo>
          {a.contestaronEn && <Campo etiqueta="Contestaron"><input type="datetime-local" className="input" value={aCampo(a.contestaronEn)} onChange={fecha('contestaronEn')} /></Campo>}
        </div>
      )}

      {['esperando', 'por_confirmar'].includes(r?.estado) && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => poner({ contestaronEn: Date.now() })} className={principal}>Ya contestaron</button>
          {r.estado === 'por_confirmar' && <button type="button" onClick={() => poner({ sinRespuesta: true })} className="rounded-btn border border-border px-3.5 py-2 text-[13px] font-semibold">No contestaron</button>}
          <span className="text-[12.5px] text-secondary">Esperando respuesta desde hace {duracion(r.minutos)}.</span>
        </div>
      )}

      {r?.estado === 'contesto' && (
        <>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-secondary">Quién contestó</p>
            <div className="flex flex-wrap gap-1.5">{QUIEN_CONTESTO.map(q => <button key={q.id} type="button" aria-pressed={a.quien === q.id} onClick={() => poner({ quien: q.id })} className={opcion(a.quien === q.id)}>{q.nombre}</button>)}</div>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-secondary">Qué faltó en la respuesta</p>
            <div className="flex flex-wrap gap-1.5">{FALTAS.map(f => {
              const on = (a.faltas || []).includes(f.id)
              return <button key={f.id} type="button" aria-pressed={on} onClick={() => poner({ faltas: on ? a.faltas.filter(x => x !== f.id) : [...(a.faltas || []), f.id] })} className={opcion(on)}>{f.nombre}</button>
            })}</div>
          </div>
        </>
      )}

      {r && ['contesto', 'sin_respuesta'].includes(r.estado) && (
        <div className="flex items-center gap-5 border-t border-border pt-4">
          <div className={clsx('font-display text-[38px] leading-none font-extrabold', r.puntos >= 60 ? 'text-green-700' : 'text-primary')}>{r.puntos ?? '—'}</div>
          <div>
            <p className="text-[14px] font-bold text-primary">{r.puntos === null ? 'Marca quién contestó' : nivelNecesidad(r.puntos)}</p>
            <p className="text-[12px] text-secondary">De 100. {r.hecho[0].toUpperCase() + r.hecho.slice(1)}.{r.lenta && ' Es el gancho sugerido para su invitación.'}</p>
          </div>
        </div>
      )}
    </section>
  )
}
