/* La página que abre el médico: /invitacion/:orgId/:id
 *
 * Sin sesión y fuera del marco del CRM.
 *   ?imprimir=1   abre el diálogo de impresión, que es de donde sale el PDF:
 *                 «Guardar como PDF» conserva los botones como enlaces.
 *   ?ir=<evento>  registra el clic y manda a su destino. Los botones del PDF
 *                 pasan por aquí, porque un PDF no puede avisar de nada. Los de
 *                 los videos y la agenda se quedan en esta página y los abren.
 *
 *   ?revision=1   el enlace para mandarse entre el equipo: no registra nada y la
 *                 agenda es de muestra, sin importar en qué equipo se abra.
 *
 * Lo que hace el equipo no cuenta: si hay una sesión de FlowHub abierta en este
 * navegador, no se registra, y se avisa arriba.
 */
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { auth } from '@/lib/firebase'
import { enlacesDe } from '@/lib/invitacion'
import InvitacionDoc from '@/features/prospeccion/InvitacionDoc'

const CSS_IMPRESION = `
@page { size: letter; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  .no-imprimir { display: none !important; }
  article { zoom: 0.8; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
}
`

export default function InvitacionPublica() {
  const { orgId, id } = useParams()
  const [q] = useSearchParams()
  const imprimir = q.get('imprimir') === '1'
  const ir = q.get('ir')
  const revision = q.get('revision') === '1'
  const [inv, setInv] = useState(null)
  const [error, setError] = useState('')
  const [equipo, setEquipo] = useState(false)
  const iniciada = useRef(false)
  const pagina = useRef(null)

  const evento = async (tipo, detalle) => {
    if (imprimir || revision || orgId === 'muestra' || auth.currentUser) return
    // keepalive: el aviso sale aunque la página se cierre al seguir el enlace.
    await fetch('/.netlify/functions/invitacion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ o: orgId, i: id, evento: tipo, detalle }), keepalive: true,
    }).catch(() => {})
  }

  useEffect(() => {
    if (iniciada.current) return
    iniciada.current = true
    // Solo en desarrollo: /invitacion/muestra/muestra pinta una invitación de
    // ejemplo, para revisar el diseño sin base ni funciones.
    if (import.meta.env.DEV && orgId === 'muestra') {
      import('@/features/prospeccion/muestraInvitacion').then(m => setInv(m.default))
      return
    }
    ;(async () => {
      const r = await fetch(`/.netlify/functions/invitacion?o=${encodeURIComponent(orgId)}&i=${encodeURIComponent(id)}`)
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      // Sin esperar esto, la sesión del equipo todavía no se conoce.
      await auth.authStateReady()
      const destino = new Map(Object.entries(enlacesDe(d))).get(ir)
      const aqui = ['sitio', 'video', 'agente'].includes(ir)
      if (destino || aqui) evento(ir)
      if (destino && !aqui) {
        window.location.replace(destino)
        return
      }
      setEquipo(!!auth.currentUser)
      setInv(d)
      document.title = `Para ${d.medico?.nombre || 'usted'} · Flow Hub`
      evento('vista')
      if (imprimir) setTimeout(() => window.print(), 600)
    })().catch(e => setError(e.message || 'No se pudo abrir'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, id])

  // Llegar al final cuenta como haberla leído. Una sola vez.
  useEffect(() => {
    const final = pagina.current?.querySelector('[data-final]')
    if (!inv || !final) return
    const ojo = new IntersectionObserver(([x]) => {
      if (!x.isIntersecting) return
      ojo.disconnect()
      evento('leyo')
    })
    ojo.observe(final)
    return () => ojo.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inv])

  if (error) return <div className="min-h-screen grid place-items-center bg-[#f5f5f7] p-6 text-center text-[15px] text-[#3a3a3c]">{error}</div>
  if (!inv) return <div className="min-h-screen grid place-items-center bg-[#f5f5f7] text-[14px] text-[#6e6e73]">{ir ? 'Abriendo…' : 'Cargando…'}</div>

  return (
    <div ref={pagina} className="min-h-screen bg-[#f5f5f7] sm:py-10 print:bg-white print:py-0">
      <style>{CSS_IMPRESION}</style>
      {revision && (
        <p className="no-imprimir mx-auto mb-4 max-w-[820px] rounded-xl bg-amber-100 px-4 py-2.5 text-[13px] text-amber-900">
          Enlace de revisión: nada de lo que hagas aquí se registra. Al médico mándale el otro enlace.
        </p>
      )}
      {equipo && !revision && !imprimir && (
        <p className="no-imprimir mx-auto mb-4 max-w-[820px] rounded-xl bg-amber-100 px-4 py-2.5 text-[13px] text-amber-900">
          La estás viendo como equipo: tus clics no suman. Para probar el registro, abre el enlace en una ventana de incógnito.
        </p>
      )}
      <div className="mx-auto max-w-[820px] sm:rounded-3xl overflow-hidden shadow-[0_8px_40px_rgba(0,0,0,0.08)] print:shadow-none print:rounded-none">
        <InvitacionDoc inv={inv} onEvento={evento} rastreo={imprimir ? `${window.location.origin}/invitacion/${orgId}/${id}` : ''} abrir={ir} agenda={orgId === 'muestra' || revision ? null : { orgId, id }} />
      </div>
    </div>
  )
}
