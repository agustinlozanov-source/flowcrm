/* Los dos videos que abre «Conocer más de Flow Hub»: cómo funciona y
 * quiénes somos. Los dos archivos viven en public/videos; el primero se puede
 * cambiar por otro enlace desde el editor de la invitación. */
import { useEffect, useState } from 'react'
import { ChevronLeft, Globe, Play, X } from 'lucide-react'

const TITULAR = { fontFamily: "'Plus Jakarta Sans', Inter, Arial, sans-serif" }
const deYoutube = (u) => u.match(/(?:youtu\.be\/|youtube\.com\/(?:shorts\/|embed\/|watch\?(?:.*&)?v=))([\w-]{11})/)?.[1]
const esArchivo = (u) => /\.(mp4|webm|mov)(\?|$)/i.test(u)

function Reproductor({ url, titulo }) {
  const marco = 'mx-auto block h-full w-full rounded-2xl bg-black'
  const yt = deYoutube(url)
  if (yt) return <iframe className={marco} src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&playsinline=1&rel=0`} title={titulo} allow="autoplay; fullscreen; encrypted-media" allowFullScreen />
  return <video className={`${marco} object-contain`} src={url} title={titulo} controls autoPlay playsInline />
}

export default function VideosFlowHub({ video, sitio, inicial = null, onEvento, onCerrar }) {
  const lista = [
    video && { id: 'video', titulo: 'Vea cómo funciona', color: '#0058db', url: video },
    { id: 'institucional', titulo: 'Conozca cómo trabajamos', color: '#0d7a6d', url: '/videos/flowhub-institucional.mp4' },
  ].filter(Boolean)
  const [viendo, setViendo] = useState(lista.find(v => v.id === inicial && (esArchivo(v.url) || deYoutube(v.url))) || null)

  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = '' }
  }, [onCerrar])

  const abrir = (v) => {
    onEvento?.(v.id)
    // Un enlace de Instagram o Drive no se puede poner aquí adentro.
    if (esArchivo(v.url) || deYoutube(v.url)) setViendo(v)
    else window.open(v.url, '_blank', 'noopener')
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Videos de Flow Hub" className="no-imprimir fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#070708] text-white">
      <div className="flex shrink-0 items-center justify-between p-4">
        {viendo
          ? <button onClick={() => setViendo(null)} className="inline-flex h-11 items-center gap-1 pr-3 text-[16px] font-semibold"><ChevronLeft size={22} /> Ver los videos</button>
          : <img src="/flowhub-logo2.png" alt="Flow Hub" className="h-9 w-auto" />}
        <button onClick={onCerrar} aria-label="Cerrar" className="grid size-11 place-items-center rounded-full bg-white/15"><X size={22} /></button>
      </div>
      {viendo ? (
        <div className="min-h-0 flex-1 px-4 pb-5"><Reproductor url={viendo.url} titulo={viendo.titulo} /></div>
      ) : (
        <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center gap-4 overflow-y-auto px-5 pb-8">
          {lista.map(v => (
            <button key={v.id} onClick={() => abrir(v)} className="flex min-h-[170px] items-center gap-5 rounded-3xl p-6 text-left" style={{ background: v.color }}>
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-[#070708]"><Play size={28} className="ml-1" fill="currentColor" /></span>
              <span className="text-[27px] font-extrabold leading-[1.1] tracking-tight" style={TITULAR}>{v.titulo}</span>
            </button>
          ))}
          <a href={sitio} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center justify-center gap-2 py-3 text-[16px] font-semibold text-white no-underline"><Globe size={18} /> Ir a flowhub.team</a>
        </div>
      )}
    </div>
  )
}
