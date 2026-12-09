/* La foto del médico: se elige un archivo o se pega una imagen copiada (así se
 * trae de su perfil sin descargarla). */
import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Camera } from 'lucide-react'
import { subirFotoPersona } from '@/lib/fotoPersona'
import { useEncuadre } from './EncuadrarFoto'

/** @param pegar  si esta es la que recibe lo que se pegue (una a la vez) */
export default function FotoMedico({ orgId, id, valor, cambiar, pegar = true }) {
  const [subiendo, setSubiendo] = useState(false)
  const { encuadrar, ventana } = useEncuadre()
  const subir = async (original) => {
    if (!original) return
    const file = await encuadrar(original)
    if (!file) return
    setSubiendo(true)
    try { await cambiar(await subirFotoPersona(orgId, id || `nuevo-${Date.now()}`, file, 'prospectos')) }
    catch (e) { toast.error(`No se pudo subir la foto: ${e.message}`) }
    setSubiendo(false)
  }
  const ultima = useRef()
  ultima.current = subir
  useEffect(() => {
    if (!pegar) return
    const alPegar = (e) => {
      const img = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'))
      if (img) { e.preventDefault(); ultima.current(img) }
    }
    document.addEventListener('paste', alPegar)
    return () => document.removeEventListener('paste', alPegar)
  }, [pegar])

  return (
    <div className="flex items-center gap-3">
      {ventana}
      <label className="flex items-center gap-3 cursor-pointer">
        {valor
          ? <img src={valor} alt="" className="size-16 rounded-full object-cover" />
          : <span className="grid size-16 place-items-center rounded-full bg-surface-2 text-tertiary"><Camera size={20} /></span>}
        <span>
          <span className="block text-[12.5px] font-semibold text-primary">{subiendo ? 'Subiendo…' : valor ? 'Cambiar foto del médico' : 'Subir foto del médico'}</span>
          <span className="block text-[11px] text-tertiary">Sale en la portada de su invitación. También puedes copiar la imagen y pegarla aquí.</span>
        </span>
        <input type="file" accept="image/*" className="hidden" disabled={subiendo} onChange={e => { subir(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {valor && !subiendo && <button type="button" onClick={() => cambiar('')} className="text-[12px] font-semibold text-secondary hover:text-red-600">Quitar</button>}
    </div>
  )
}
