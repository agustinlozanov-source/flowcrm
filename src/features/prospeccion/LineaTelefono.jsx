/* La leyenda bajo cada teléfono de la ficha: celular (tiene WhatsApp) o fijo.
 *
 * Se consulta sola cuando el número queda completo (10 dígitos de México), y el
 * resultado se guarda en la ficha (`lineas`, por los 10 dígitos) para no volver
 * a preguntar. Cada consulta nueva la cobra Zernio: el servidor además la
 * recuerda para todas las organizaciones (ver netlify/functions/prospecto-google.js).
 */
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Loader2, MessageCircle, Phone, AlertTriangle } from 'lucide-react'
import { pedirGoogle } from './CompletarGoogle'

export const diezDigitos = (n) => {
  const d = String(n || '').replace(/\D/g, '')
  if (d.length === 10) return d
  if (d.length === 12 && d.startsWith('52')) return d.slice(2)
  if (d.length === 13 && d.startsWith('521')) return d.slice(3)
  return ''
}

// Para no pagar dos veces el mismo número si dos campos lo traen a la vez.
const enCamino = new Map()

const LEYENDA = {
  mobile: { texto: 'Celular · tiene WhatsApp', Icono: MessageCircle, clase: 'text-emerald-700' },
  landline: { texto: 'Fijo · para WhatsApp, busca otro número', Icono: Phone, clase: 'text-secondary' },
  voip: { texto: 'Línea por internet · puede no tener WhatsApp', Icono: Phone, clase: 'text-amber-700' },
  'toll-free': { texto: 'Número 800 · sin WhatsApp', Icono: Phone, clase: 'text-secondary' },
  unknown: { texto: 'No se reconoce: revisa que esté bien escrito', Icono: AlertTriangle, clase: 'text-red-700' },
}

/** @param guardar  (digitos, resultado) => void · lo deja en `lineas` de la ficha */
export default function LineaTelefono({ orgId, numero, lineas, guardar }) {
  const d = diezDigitos(numero)
  const ya = d ? lineas?.[d] : null
  const [cargando, setCargando] = useState(false)
  const [fallo, setFallo] = useState(false)

  useEffect(() => {
    if (!d || ya) return
    setFallo(false)
    // Espera a que se deje de escribir.
    const t = setTimeout(async () => {
      setCargando(true)
      try {
        if (!enCamino.has(d)) enCamino.set(d, pedirGoogle(orgId, 'linea', { numero: d }).finally(() => setTimeout(() => enCamino.delete(d), 5000)))
        const r = await enCamino.get(d)
        guardar(d, { tipo: r.tipo, compania: r.compania || '' })
      } catch { setFallo(true) }
      setCargando(false)
    }, 900)
    return () => clearTimeout(t)
  }, [d, !!ya]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return null
  if (cargando) return <span className="mt-1 flex items-center gap-1 text-[11px] text-tertiary"><Loader2 size={11} className="animate-spin" /> Revisando si es celular…</span>
  if (fallo) return <span className="mt-1 block text-[11px] text-tertiary">No se pudo revisar si es celular.</span>
  if (!ya) return null
  const l = LEYENDA[ya.tipo] || LEYENDA.unknown
  return (
    <span className={clsx('mt-1 flex items-center gap-1 text-[11px] font-semibold', l.clase)}>
      <l.Icono size={11} /> {l.texto}
    </span>
  )
}
