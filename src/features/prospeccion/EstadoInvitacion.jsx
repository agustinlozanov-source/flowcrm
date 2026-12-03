/* En qué va la invitación: sin enviar, enviada o respondió. Marcarlo también
 * mueve al médico en el embudo (ver marcarInvitacion). */
import { useState } from 'react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { marcarInvitacion } from './useProspectos'

const TONO = { '': 'border-border text-secondary', enviada: 'border-blue-200 bg-blue-50 text-blue-700', respondio: 'border-green-200 bg-green-50 text-green-700' }
export const estadoDe = (inv) => (inv?.respondio ? 'respondio' : inv?.enviada ? 'enviada' : '')

/** Guarda el estado y avisa a dónde entró el médico. */
export async function cambiarEstado({ orgId, uid, inv, prospecto, estado }) {
  try {
    const r = await marcarInvitacion(orgId, inv, prospecto, estado, uid)
    toast.success(r ? `${prospecto.nombre} → ${r.embudo} · ${r.etapa}` : 'Invitación actualizada')
  } catch (e) {
    console.error('[invitacion]', e)
    toast.error(e.message)
  }
}

export default function EstadoInvitacion({ orgId, uid, inv, prospecto, alCambiar }) {
  const [ocupado, setOcupado] = useState(false)
  const estado = estadoDe(inv)
  const cambiar = async (nuevo) => {
    setOcupado(true)
    alCambiar?.({ enviada: !!nuevo, respondio: nuevo === 'respondio' })
    await cambiarEstado({ orgId, uid, inv, prospecto, estado: nuevo })
    setOcupado(false)
  }
  return (
    <select value={estado} disabled={ocupado} onChange={e => cambiar(e.target.value)} aria-label="Estado de la invitación"
      className={clsx('rounded-full border px-2 py-0.5 text-[11.5px] font-semibold outline-none disabled:opacity-50', TONO[estado])}>
      <option value="">Sin enviar</option>
      <option value="enviada">Enviada</option>
      <option value="respondio">Respondió</option>
    </select>
  )
}
