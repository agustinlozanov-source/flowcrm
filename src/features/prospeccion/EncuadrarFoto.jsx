/* Encuadrar la foto del médico antes de guardarla.
 *
 * La portada de la invitación la enseña en un círculo; sin esto se quedaba
 * con el centro de la imagen y cortaba caras. Aquí se arrastra para centrar y
 * se acerca o aleja con la barra. Alejada del todo, la foto entra completa con
 * fondo blanco. Se guarda un cuadrado de 640 px con lo que se ve en el círculo.
 *
 * Uso: const { encuadrar, ventana } = useEncuadre()
 *      const archivo = await encuadrar(original)   // null si se cancela
 *      ...y pintar {ventana} en el componente.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ZoomIn, ZoomOut } from 'lucide-react'

const V = 280 // lado del círculo en pantalla
const SALIDA = 640

function Encuadre({ archivo, listo }) {
  const [img, setImg] = useState(null)
  const [zoom, setZoom] = useState(1) // 1 = la foto cubre el círculo
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const arrastre = useRef(null)

  useEffect(() => {
    const url = URL.createObjectURL(archivo)
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = url
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  if (!img) return null
  const cubre = Math.max(V / img.naturalWidth, V / img.naturalHeight)
  const cabe = Math.min(V / img.naturalWidth, V / img.naturalHeight)
  const minimo = cabe / cubre // el zoom con el que entra completa
  const escala = cubre * zoom
  const ancho = img.naturalWidth * escala
  const alto = img.naturalHeight * escala
  // Mientras la foto sea más grande que el círculo, no se deja ver el hueco.
  const limitar = (p, z = zoom) => {
    const w = img.naturalWidth * cubre * z, h = img.naturalHeight * cubre * z
    const mx = Math.abs(w - V) / 2, my = Math.abs(h - V) / 2
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) }
  }
  const cambiarZoom = (z) => { setZoom(z); setPos(p => limitar(p, z)) }

  const bajar = (e) => { e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { x: e.clientX - pos.x, y: e.clientY - pos.y } }
  const mover = (e) => { if (arrastre.current) setPos(limitar({ x: e.clientX - arrastre.current.x, y: e.clientY - arrastre.current.y })) }
  const soltar = () => { arrastre.current = null }

  const guardar = () => {
    const c = document.createElement('canvas')
    c.width = c.height = SALIDA
    const k = SALIDA / V
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, SALIDA, SALIDA)
    ctx.drawImage(img, (V / 2 + pos.x - ancho / 2) * k, (V / 2 + pos.y - alto / 2) * k, ancho * k, alto * k)
    c.toBlob(b => listo(b ? new File([b], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9)
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60" onClick={e => { if (e.target === e.currentTarget) listo(null) }}>
      <div className="w-[340px] rounded-card bg-surface p-5 shadow-card-md">
        <p className="font-display text-[15px] font-extrabold text-primary">Encuadra la foto</p>
        <p className="mt-0.5 text-[12px] text-tertiary">Arrastra para centrar la cara. Así sale en la portada de su invitación.</p>
        <div className="relative mx-auto mt-4 overflow-hidden rounded-full bg-white ring-1 ring-border cursor-grab active:cursor-grabbing touch-none select-none"
          style={{ width: V, height: V }} onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
          <img src={img.src} alt="" draggable={false} className="absolute max-w-none pointer-events-none"
            style={{ width: ancho, height: alto, left: V / 2 + pos.x - ancho / 2, top: V / 2 + pos.y - alto / 2 }} />
        </div>
        <div className="mt-4 flex items-center gap-2 text-tertiary">
          <ZoomOut size={15} />
          <input type="range" className="flex-1" min={Math.min(minimo, 1)} max={3} step={0.01} value={zoom} onChange={e => cambiarZoom(Number(e.target.value))} aria-label="Acercar o alejar" />
          <ZoomIn size={15} />
        </div>
        {minimo < 1 && <button type="button" onClick={() => { setZoom(minimo); setPos({ x: 0, y: 0 }) }} className="mt-1 text-[12px] font-semibold text-accent-blue">Que entre completa</button>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => listo(null)} className="px-3 py-2 text-[13px] font-semibold text-secondary hover:text-primary">Cancelar</button>
          <button type="button" onClick={guardar} className="px-4 py-2 rounded-btn bg-primary text-white text-[13px] font-bold">Usar así</button>
        </div>
      </div>
    </div>
  )
}

export function useEncuadre() {
  const [pendiente, setPendiente] = useState(null) // { archivo, resolver }
  const encuadrar = (archivo) => new Promise(resolver => setPendiente({ archivo, resolver }))
  const ventana = pendiente && createPortal(
    <Encuadre archivo={pendiente.archivo} listo={(f) => { pendiente.resolver(f); setPendiente(null) }} />,
    document.body,
  )
  return { encuadrar, ventana }
}
