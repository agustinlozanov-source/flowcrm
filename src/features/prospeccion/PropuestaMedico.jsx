/* Las propuestas del médico, en su ficha de Prospección: la que se le mandó al
 * colgar la demo (ver netlify/functions/propuesta.js). Si la abrió, cuánto le
 * queda, si pagó y su factura. Para las transferencias, aquí se confirma que
 * llegó el dinero: eso la marca pagada, le deja a quien cerró «agéndele el
 * arranque» y timbra la factura si dejó sus datos. */
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { BadgeCheck, Banknote, ExternalLink, FileText, Receipt } from 'lucide-react'
import { auth, db } from '@/lib/firebase'

const pesos = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fecha = (t) => {
  const ms = t?.toMillis ? t.toMillis() : Number(t) || 0
  return ms ? new Date(ms).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
}

/** Una etiqueta corta para la lista de médicos: «Pagó» o «Propuesta». */
export function EtiquetaPropuesta({ p }) {
  const u = p?.ultimaPropuesta
  if (!u) return null
  return u.pagada
    ? <span className="inline-flex items-center gap-1 rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-bold text-white"><BadgeCheck size={12} /> Pagó</span>
    : <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700"><Receipt size={12} /> Propuesta</span>
}

export default function PropuestaMedico({ orgId, prospectoId }) {
  const [lista, setLista] = useState(null)
  const [confirmando, setConfirmando] = useState(null)
  useEffect(() => {
    if (!orgId || !prospectoId) return undefined
    return onSnapshot(query(collection(db, 'organizations', orgId, 'propuestas'), where('prospectoId', '==', prospectoId)),
      s => setLista(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.creadaEn?.toMillis?.() || 0) - (a.creadaEn?.toMillis?.() || 0))),
      () => setLista([]))
  }, [orgId, prospectoId])

  if (!lista?.length) return null

  const confirmar = async (pr) => {
    if (!window.confirm(`¿Ya llegó la transferencia de ${pr.codigo}?\n\nSe marca pagada, se le avisa a quien cerró y se timbra su factura si dejó sus datos.`)) return
    setConfirmando(pr.id)
    try {
      const r = await fetch('/.netlify/functions/propuesta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
        body: JSON.stringify({ accion: 'transferencia', o: orgId, i: pr.id }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      toast.success(d.factura === 'timbrada' ? 'Pagada, y su factura ya salió' : d.factura === 'error' ? `Pagada. La factura no salió: ${d.motivo}` : 'Pagada')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setConfirmando(null)
    }
  }

  return (
    <section className="rounded-card border border-border px-4 py-3 space-y-2.5">
      <p className="text-[13px] font-semibold text-primary">Propuesta de cierre</p>
      {lista.map((pr, n) => {
        const pagada = pr.pago?.estado === 'pagada'
        const vence = pr.vence?.toMillis?.() || 0
        const vigente = vence > Date.now()
        const total = pr.pago?.cuenta?.total ?? (pr.pago?.ultimaSesion ? pr.pago?.sesiones?.[pr.pago.ultimaSesion]?.cuenta?.total : undefined)
        return (
          <div key={pr.id} className={clsx('rounded-btn border px-3 py-2.5 text-[12.5px]', pagada ? 'border-green-300 bg-green-50' : 'border-border', n > 0 && 'opacity-70')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-primary">{pr.codigo}</b>
                <span className="text-secondary">{pr.arranque?.nombre}{(pr.extras || []).length ? ` + ${pr.extras.map(e => e.nombre.toLowerCase()).join(', ')}` : ''}</span>
                {pagada
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-bold text-white"><BadgeCheck size={12} /> Pagó {pesos(pr.pago.monto)} por {pr.pago.metodo}</span>
                  : <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', vigente ? 'bg-blue-50 text-blue-700' : 'bg-surface-2 text-tertiary')}>{vigente ? `Vence ${fecha(pr.vence)}` : `Venció ${fecha(pr.vence)}`}</span>}
              </div>
              <a href={`/propuesta/${orgId}/${pr.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-blue font-semibold">Abrir <ExternalLink size={11} /></a>
            </div>
            <p className="mt-1 text-tertiary">
              {pr.vistas ? `La abrió ${pr.vistas} ${pr.vistas === 1 ? 'vez' : 'veces'}${pr.ultimaVistaEn ? `, la última el ${fecha(pr.ultimaVistaEn)}` : ''}` : 'Todavía no la abre'}
              {pr.clics?.tarjeta ? ' · entró al pago con tarjeta' : ''}
              {pr.clics?.transferencia ? ' · vio los datos de transferencia' : ''}
              {pr.cierra?.nombre ? ` · cierra ${pr.cierra.nombre}` : ''}
              {total && !pagada ? ` · intentó pagar ${pesos(total)}` : ''}
            </p>
            {pagada && pr.pago.pagadaEn && <p className="mt-0.5 text-green-800">Pagada el {fecha(pr.pago.pagadaEn)}. A quien cerró le quedó «agéndele el arranque» en Actividad.</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {!pagada && (
                <button type="button" onClick={() => confirmar(pr)} disabled={confirmando === pr.id}
                  className="inline-flex items-center gap-1.5 rounded-btn border border-border bg-white px-2.5 py-1.5 text-[12px] font-semibold text-secondary hover:text-primary disabled:opacity-40">
                  <Banknote size={13} /> {confirmando === pr.id ? 'Confirmando…' : 'Llegó su transferencia'}
                </button>
              )}
              <span className="inline-flex items-center gap-1 text-tertiary">
                <FileText size={12} />
                {pr.factura?.estado === 'timbrada' ? `Factura timbrada${pr.factura.prueba ? ' (de prueba)' : ''}${pr.factura.enviada ? ', enviada a su correo' : ''}`
                  : pr.factura?.estado === 'error' ? <span className="text-red-700">La factura no salió: {pr.factura.motivo}</span>
                    : pr.fiscal ? 'Dejó sus datos: la factura sale al pagar'
                      : 'No ha pedido factura'}
              </span>
            </div>
          </div>
        )
      })}
    </section>
  )
}
