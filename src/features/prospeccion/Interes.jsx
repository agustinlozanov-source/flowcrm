/* La puntuación de una invitación y, al tocarla, todo lo que hizo el médico. */
import { useState } from 'react'
import clsx from 'clsx'
import { X } from 'lucide-react'
import { alTocarFondo } from '@/lib/alTocarFondo'
import { EVENTOS, NIVELES, interesDe } from '@/lib/interes'
import { VENTAJAS } from '@/lib/invitacion'

const cuando = (t) => t?.toDate?.().toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) || ''

export default function Interes({ inv }) {
  const [abierto, setAbierto] = useState(false)
  const i = interesDe(inv)
  if (!i) return null
  const n = NIVELES[i.nivel]
  const pasos = [...(inv.recorrido || [])].reverse()
  const cerrar = () => setAbierto(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} title="Ver lo que ha hecho"
        className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] font-semibold', n.clase)}>
        {i.puntos > 0 && <b>{i.puntos}</b>} {n.texto}
      </button>
      {abierto && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4" {...alTocarFondo(cerrar)}>
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-card bg-surface p-5 shadow-card-md">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[17px] font-extrabold text-primary">{inv.medico?.nombre}</h2>
                <p className="text-[12.5px] text-tertiary">{i.puntos} de 100 · {n.texto}</p>
              </div>
              <button onClick={cerrar} aria-label="Cerrar" className="p-1 text-tertiary hover:text-primary"><X size={18} /></button>
            </div>
            {i.hechos.length === 0 && <p className="text-[13px] text-secondary">Todavía no abre el enlace. Si le mandaste el PDF, aquí solo se ve cuando toca un botón.</p>}
            <ul className="space-y-1.5">
              {i.hechos.map(e => (
                <li key={e} className="flex justify-between gap-3 text-[13px] text-secondary"><span>{EVENTOS[e].texto}</span><b className="text-primary">+{EVENTOS[e].puntos}</b></li>
              ))}
            </ul>
            {pasos.length > 0 && (
              <>
                <h3 className="mb-2 mt-5 text-[13px] font-bold text-primary">Paso a paso</h3>
                <ul className="space-y-1.5">
                  {pasos.map((x, k) => (
                    <li key={k} className="flex justify-between gap-3 text-[12.5px] text-secondary">
                      <span>{EVENTOS[x.e]?.texto || x.e}{x.d && `: ${VENTAJAS.find(v => v.id === x.d)?.titulo || x.d}`}</span>
                      <span className="shrink-0 text-tertiary">{cuando(x.t)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
