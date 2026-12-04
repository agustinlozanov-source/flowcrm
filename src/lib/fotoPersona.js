/* La foto de una persona del equipo, y la de un médico en Prospección.
 *
 * La del equipo es una sola y vive en `photoURL` de su ficha de miembro: la
 * usan el menú, el equipo y las invitaciones. Se sube desde Equipo, desde
 * Configuración o desde la propia invitación.
 */
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { storage } from '@/lib/firebase'

const LADO = 512

/** Recorta al centro y reduce: una foto de celular pesa varios megas y aquí
 *  siempre se ve chica. */
async function reducir(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('No se pudo leer esa imagen. Prueba con JPG o PNG.') })
  const corte = Math.min(img.width, img.height)
  const lado = Math.min(LADO, corte)
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = lado
  const ctx = lienzo.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, lado, lado)
  ctx.drawImage(img, (img.width - corte) / 2, (img.height - corte) / 2, corte, corte, 0, 0, lado, lado)
  return new Promise((ok, mal) => lienzo.toBlob(b => (b ? ok(b) : mal(new Error('No se pudo preparar la imagen'))), 'image/jpeg', 0.88))
}

/** Sube la foto y devuelve su enlace. Cada una lleva nombre propio: las
 *  invitaciones ya enviadas guardan el enlace de la anterior, y reemplazar el
 *  archivo lo rompería. */
export async function subirFotoPersona(orgId, id, file, carpeta = 'members') {
  const r = ref(storage, `organizations/${orgId}/${carpeta}/${id}/foto-${Date.now()}.jpg`)
  await uploadBytes(r, await reducir(file), { contentType: 'image/jpeg' })
  return getDownloadURL(r)
}
