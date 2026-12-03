/* La página que abre el médico: /invitacion/:orgId/:id
 *
 * Sin sesión y fuera del marco del CRM. Con ?imprimir=1 se abre el diálogo de
 * impresión, que es de donde sale el PDF: «Guardar como PDF» conserva los
 * botones como enlaces que se pueden apretar.
 */
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import InvitacionDoc from '@/features/prospeccion/InvitacionDoc'

const CSS_IMPRESION = `
@page { size: letter; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  .no-imprimir { display: none !important; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
}
`

export default function InvitacionPublica() {
  const { orgId, id } = useParams()
  const [q] = useSearchParams()
  const imprimir = q.get('imprimir') === '1'
  const [inv, setInv] = useState(null)
  const [error, setError] = useState('')
  const contada = useRef(false)

  const evento = (tipo) => fetch('/.netlify/functions/invitacion', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ o: orgId, i: id, evento: tipo }), keepalive: true,
  }).catch(() => {})

  useEffect(() => {
    // Solo en desarrollo: /invitacion/muestra/muestra pinta una invitación de
    // ejemplo, para revisar el diseño sin base ni funciones.
    if (import.meta.env.DEV && orgId === 'muestra') {
      import('@/features/prospeccion/muestraInvitacion').then(m => setInv(m.default))
      return
    }
    fetch(`/.netlify/functions/invitacion?o=${encodeURIComponent(orgId)}&i=${encodeURIComponent(id)}`)
      .then(r => r.json().then(d => (r.ok ? d : Promise.reject(new Error(d.error)))))
      .then(d => {
        setInv(d)
        document.title = `Para ${d.medico?.nombre || 'usted'} · Flow Hub`
        // Las vistas cuentan al médico, no al asesor que imprime el PDF.
        if (!imprimir && !contada.current) { contada.current = true; evento('vista') }
        if (imprimir) setTimeout(() => window.print(), 600)
      })
      .catch(e => setError(e.message || 'No se pudo abrir'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, id])

  if (error) return <div className="min-h-screen grid place-items-center bg-[#f5f5f7] p-6 text-center text-[15px] text-[#3a3a3c]">{error}</div>
  if (!inv) return <div className="min-h-screen grid place-items-center bg-[#f5f5f7] text-[14px] text-[#8e8e93]">Cargando…</div>

  return (
    <div className="min-h-screen bg-[#f5f5f7] sm:py-10 print:bg-white print:py-0">
      <style>{CSS_IMPRESION}</style>
      <div className="mx-auto max-w-[820px] sm:rounded-3xl overflow-hidden shadow-[0_8px_40px_rgba(0,0,0,0.08)] print:shadow-none print:rounded-none">
        <InvitacionDoc inv={inv} onCta={imprimir ? null : (tipo, url) => { evento(tipo); window.open(url, '_blank', 'noopener') }} />
      </div>
    </div>
  )
}
