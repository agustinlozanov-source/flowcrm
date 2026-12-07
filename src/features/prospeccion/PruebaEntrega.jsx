/* La prueba de entrega en Prospección: las dos formas lado a lado, y en cada
 * médico qué forma le tocó y si ya le toca seguimiento o llamada. */
import clsx from 'clsx'
import { ENTREGAS, pasoDeEntrega, resumenEntregas } from '@/lib/invitacion'

const pct = (n, de) => (de ? `${Math.round(n / de * 100)}%` : '—')

export default function PruebaEntrega({ invitaciones }) {
  const r = resumenEntregas(invitaciones)
  if (!Object.values(r).some(x => x.enviadas)) return null
  return (
    <div className="mb-4 bg-surface border border-border rounded-card shadow-card p-3.5 overflow-x-auto">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-bold text-primary">Prueba de entrega</h2>
        <span className="text-[11.5px] text-tertiary">Cada porcentaje es sobre las enviadas de esa forma</span>
      </div>
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-[11.5px] text-secondary">
            <th className="py-1 pr-3 font-semibold">Forma</th>
            <th className="py-1 px-3 font-semibold text-right">Enviadas</th>
            <th className="py-1 px-3 font-semibold text-right">Respondieron</th>
            <th className="py-1 px-3 font-semibold text-right">Abrieron</th>
            <th className="py-1 px-3 font-semibold text-right">Demos</th>
            <th className="py-1 pl-3 font-semibold text-right">Pendientes</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(ENTREGAS).map(([k, f]) => {
            const x = r[k]
            return (
              <tr key={k} className="border-t border-border">
                <td className="py-1.5 pr-3"><b className="text-primary">{f.letra} · {f.nombre}</b></td>
                <td className="py-1.5 px-3 text-right font-semibold text-primary">{x.enviadas}</td>
                <td className="py-1.5 px-3 text-right">{x.respondieron} <span className="text-tertiary">· {pct(x.respondieron, x.enviadas)}</span></td>
                <td className="py-1.5 px-3 text-right">{x.abrieron} <span className="text-tertiary">· {pct(x.abrieron, x.enviadas)}</span></td>
                <td className="py-1.5 px-3 text-right">{x.demos} <span className="text-tertiary">· {pct(x.demos, x.enviadas)}</span></td>
                <td className="py-1.5 pl-3 text-right text-secondary">{x.seguimiento} seguimiento · {x.llamada} llamada</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const TONO = { seguimiento: 'border-amber-300 bg-amber-50 text-amber-900', llamada: 'border-red-200 bg-red-50 text-red-700' }
const TEXTO = { seguimiento: 'Toca seguimiento', llamada: 'Toca llamar' }

/** La forma que le tocó a un médico y, si aplica, lo que sigue. */
export function FormaDe({ inv }) {
  const f = ENTREGAS[inv?.entrega]
  if (!f) return null
  const paso = pasoDeEntrega(inv)
  return (
    <>
      <span title={`Prueba ${f.letra} · ${f.nombre}. ${f.explica}`} className="whitespace-nowrap rounded-full border border-border px-2 py-0.5 text-[11.5px] font-semibold text-secondary">{f.letra}</span>
      {paso && <span className={clsx('whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] font-semibold', TONO[paso])}>{TEXTO[paso]}</span>}
    </>
  )
}
