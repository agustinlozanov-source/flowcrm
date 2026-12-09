/* Completar la ficha de un médico con Google.
 *
 * Tres pasos, cada uno su propia llamada para que ninguno espere al otro:
 *   - buscar:    Google Maps por nombre, especialidad y ciudad. Regresa hasta 5
 *                lugares; una persona elige cuál es, porque «Dr. García,
 *                oftalmólogo, Monterrey» a veces trae el hospital o a otro
 *                médico con el mismo nombre.
 *   - detalle:   la ficha de Google del lugar elegido, y una revisión de su
 *                sitio: si abre, si tiene WhatsApp, si se puede agendar, y sus
 *                redes.
 *   - miniaturas / foto: las fotos de su ficha en Maps, para elegir la del
 *                médico. Las miniaturas se piden solo si alguien quiere verlas.
 *   - linea:     si un teléfono es celular o fijo (con Zernio; ver más abajo).
 *   - velocidad: PageSpeed para celular. Tarda de 10 a 40 segundos, por eso va
 *                aparte y se puede quedar sin medir.
 *
 * La lógica viene del Radar de Oh My Site (netlify/lib/radar.mjs allá). Solo se
 * lee lo que el médico publica en Google y en su propio sitio.
 *
 * Google pide no guardar sus datos salvo el id del lugar. La ficha guarda el
 * id y lo que el equipo decide usar (teléfono, sitio, Maps, la señal del rate);
 * la nota y las reseñas se vuelven a consultar cada vez que se abre.
 *
 * Llave: GOOGLE_PLACES_API_KEY, del proyecto «FlowHub CRM» de Google Cloud,
 * limitada a Places API (New) y PageSpeed Insights API.
 */
const admin = require('firebase-admin')
const { initDb } = require('./lib/firebase')
const { zernioFetch } = require('./lib/zernio')

const ADDON = 'prospeccion'

const responder = (statusCode, datos) => ({
  statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
})

const llave = () => {
  const k = process.env.GOOGLE_PLACES_API_KEY
  if (!k) throw new Error('Falta GOOGLE_PLACES_API_KEY en las variables de Netlify')
  return k
}

const conLimite = async (url, ms, opciones = {}) => {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), ms)
  try { return await fetch(url, { ...opciones, signal: c.signal }) } finally { clearTimeout(t) }
}

/* ── Google Maps ─────────────────────────────────────────────────────────── */

const lugar = (x) => ({
  placeId: x.id,
  nombre: x.displayName?.text || '',
  direccion: x.formattedAddress || '',
  telefono: x.nationalPhoneNumber || '',
  sitio: x.websiteUri || '',
  maps: x.googleMapsUri || '',
  nota: x.rating ?? null,
  resenas: x.userRatingCount ?? 0,
  tipo: x.primaryTypeDisplayName?.text || '',
  cerrado: x.businessStatus === 'CLOSED_PERMANENTLY',
  horario: x.regularOpeningHours?.weekdayDescriptions || [],
  // Solo los nombres: cada imagen se pide aparte y solo si alguien quiere verlas.
  fotos: (x.photos || []).slice(0, 10).map(f => ({ nombre: f.name, autor: f.authorAttributions?.[0]?.displayName || '' })),
})

const CAMPOS_BUSQUEDA = ['id', 'displayName', 'formattedAddress', 'nationalPhoneNumber', 'websiteUri', 'googleMapsUri', 'rating', 'userRatingCount', 'primaryTypeDisplayName', 'businessStatus']
  .map(c => `places.${c}`).join(',')

async function buscar(consulta) {
  const r = await conLimite('https://places.googleapis.com/v1/places:searchText', 15000, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': llave(), 'X-Goog-FieldMask': CAMPOS_BUSQUEDA },
    body: JSON.stringify({ textQuery: consulta, languageCode: 'es', regionCode: 'MX', pageSize: 5 }),
  })
  if (!r.ok) throw new Error(`Google Maps respondió ${r.status}: ${(await r.text()).slice(0, 200)}`)
  const d = await r.json()
  return (d.places || []).map(lugar)
}

const CAMPOS_DETALLE = ['id', 'displayName', 'formattedAddress', 'nationalPhoneNumber', 'websiteUri', 'googleMapsUri', 'rating', 'userRatingCount', 'primaryTypeDisplayName', 'businessStatus', 'regularOpeningHours.weekdayDescriptions', 'photos'].join(',')

async function detalleDe(placeId) {
  const r = await conLimite(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=es&regionCode=MX`, 15000, {
    headers: { 'X-Goog-Api-Key': llave(), 'X-Goog-FieldMask': CAMPOS_DETALLE },
  })
  if (!r.ok) throw new Error(`Google Maps respondió ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return lugar(await r.json())
}

/* ── Fotos ───────────────────────────────────────────────────────────────── */

const NOMBRE_FOTO = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/

/** Dirección temporal de la imagen, para enseñarla sin pasar la llave al navegador. */
async function urlDeFoto(nombre, ancho) {
  const r = await conLimite(`https://places.googleapis.com/v1/${nombre}/media?maxWidthPx=${ancho}&skipHttpRedirect=true`, 10000, {
    headers: { 'X-Goog-Api-Key': llave() },
  })
  if (!r.ok) return ''
  return (await r.json()).photoUri || ''
}

/** La imagen misma, para guardarla como foto del médico. */
async function bajarFoto(nombre) {
  const uri = await urlDeFoto(nombre, 800)
  if (!uri) throw new Error('Google no entregó la foto')
  const r = await conLimite(uri, 10000)
  if (!r.ok) throw new Error(`La foto respondió ${r.status}`)
  const tipo = r.headers.get('content-type') || 'image/jpeg'
  return { tipo, base64: Buffer.from(await r.arrayBuffer()).toString('base64') }
}

/* ── Su sitio ────────────────────────────────────────────────────────────── */

const SOLO_REDES = /(^|\.)(facebook|fb|instagram|linktr|wa|whatsapp|tiktok|twitter|x)\.(com|me|ee)$/i
const DIRECTORIOS = /(^|\.)(doctoralia|topdoctors|doctoranytime|medicosdeelite)\.[a-z.]+$/i
const GRATUITOS = /(wixsite\.com|blogspot\.|godaddysites\.com|sites\.google\.com|weebly\.com|jimdosite\.com|webnode\.)/i

// Se presenta como navegador: muchas páginas cierran la conexión a lo que parece robot.
const NAVEGADOR = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8',
}

/** El primer enlace a un perfil de esa red, sin los de compartir ni los píxeles. */
function perfilEn(html, red) {
  const re = new RegExp(`https?://(?:www\\.|m\\.)?${red}\\.com/[A-Za-z0-9_.\\-/]+`, 'gi')
  const fuera = /\/(sharer|share|tr|plugins|dialog|intent|p\/|reel\/|watch|events|groups|hashtag)/i
  return (html.match(re) || []).map(u => u.replace(/[/"']+$/, '')).find(u => !fuera.test(u) && u.split('/').length > 3) || ''
}

async function revisarSitio(sitio) {
  if (!sitio) return { tiene: false }
  let host = ''
  try { host = new URL(sitio).hostname.replace(/^www\./, '') } catch { return { tiene: false } }
  if (SOLO_REDES.test(host)) return { tiene: false, soloRedes: true, red: host }
  if (DIRECTORIOS.test(host)) return { tiene: false, directorio: host }

  try {
    const r = await conLimite(sitio, 9000, { redirect: 'follow', headers: NAVEGADOR })
    const final = r.url || sitio
    if (!r.ok) return { tiene: true, abre: false, codigo: r.status }
    const html = (await r.text()).slice(0, 600_000)
    const bajo = html.toLowerCase()
    const anios = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(20\d{2})/gi)].map(m => Number(m[1]))
    return {
      tiene: true,
      abre: true,
      https: final.startsWith('https://'),
      gratuito: GRATUITOS.test(final),
      whatsapp: /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//.test(bajo),
      // Agendar en línea: un widget conocido o un enlace que lo dice.
      agenda: /calendly\.com|doctoralia\.com\.mx\/.*(widget|agendar)|agendapro|simplybook|setmore|youcanbook|reservaciones|agenda(r)? (tu|su|una) cita|reserva(r)? (tu|su|una) cita/.test(bajo),
      formulario: /<form[\s>]/.test(bajo),
      medicion: /fbq\(|googletagmanager\.com|gtag\(|google-analytics\.com/.test(bajo),
      anio: anios.length ? Math.max(...anios) : null,
      instagram: perfilEn(html, 'instagram'),
      facebook: perfilEn(html, 'facebook'),
    }
  } catch (e) {
    return { tiene: true, abre: false, codigo: e.name === 'AbortError' ? 'tiempo' : 'error' }
  }
}

/** Calificación de Google para celular (0-100) y en cuántos segundos se ve lo principal. */
async function velocidad(sitio) {
  const u = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed')
  u.searchParams.set('url', sitio)
  u.searchParams.set('strategy', 'mobile')
  u.searchParams.set('category', 'performance')
  u.searchParams.set('key', llave())
  try {
    const r = await conLimite(u, 24000)
    if (!r.ok) return null
    const d = await r.json()
    const puntaje = d.lighthouseResult?.categories?.performance?.score
    const lcp = d.lighthouseResult?.audits?.['largest-contentful-paint']?.numericValue
    return puntaje == null ? null : { puntaje: Math.round(puntaje * 100), segundos: lcp ? Math.round(lcp / 100) / 10 : null }
  } catch {
    return null
  }
}

/* ── Celular o fijo ────────────────────────────────────────────────────────
 *
 * En México todos los números tienen 10 dígitos desde 2019, y por el número
 * solo no se sabe si es celular. La lista gratuita del IFT dejó de estar en
 * línea cuando el IFT desapareció (2025), así que se pregunta a Zernio, que
 * cobra cada consulta. Por eso:
 *   - cada número se consulta una sola vez para todas las organizaciones
 *     (colección raíz `lineasTelefonicas`, por los 10 dígitos);
 *   - se cuentan las consultas pagadas por mes en settings/prospeccion
 *     (`consultasLinea`), para comparar con lo que cobre Zernio.
 */
const diezDigitos = (n) => {
  const d = String(n || '').replace(/\D/g, '')
  if (d.length === 10) return d
  if (d.length === 12 && d.startsWith('52')) return d.slice(2)
  if (d.length === 13 && d.startsWith('521')) return d.slice(3)
  return ''
}

async function linea(db, orgId, numero) {
  const d = diezDigitos(numero)
  if (!d) return { tipo: 'otro' }
  const ref = db.collection('lineasTelefonicas').doc(d)
  const ya = await ref.get()
  if (ya.exists) return { tipo: ya.data().tipo, compania: ya.data().compania || '' }
  const r = await zernioFetch(`/sms/lookup?number=${encodeURIComponent(`+52${d}`)}`)
  const resultado = { tipo: r.lineType || 'unknown', compania: r.carrierName || '' }
  const mes = new Date().toISOString().slice(0, 7)
  await Promise.all([
    ref.set({ ...resultado, consultadoEn: admin.firestore.FieldValue.serverTimestamp() }),
    db.collection('organizations').doc(orgId).collection('settings').doc('prospeccion')
      .set({ consultasLinea: { [mes]: admin.firestore.FieldValue.increment(1) } }, { merge: true }),
  ])
  return resultado
}

/* ── La función ──────────────────────────────────────────────────────────── */

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return responder(405, { error: 'Solo POST' })
  let datos
  try { datos = JSON.parse(event.body || '{}') } catch { return responder(400, { error: 'Cuerpo mal formado' }) }
  const { orgId, accion } = datos
  if (!orgId) return responder(400, { error: 'Falta orgId' })

  const db = initDb()
  const cabecera = event.headers.authorization || event.headers.Authorization || ''
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : ''
  if (!token) return responder(401, { error: 'Falta el token de sesión' })
  let claims
  try { claims = await admin.auth().verifyIdToken(token) } catch { return responder(401, { error: 'Token inválido o expirado' }) }
  if (claims.orgId !== orgId && claims.superadmin !== true) return responder(403, { error: 'Esta organización no es tuya' })

  const org = (await db.collection('organizations').doc(orgId).get()).data()
  if (!org) return responder(404, { error: 'La organización no existe' })
  if (!(org.addons || []).includes(ADDON)) return responder(403, { error: 'Esta organización no tiene Prospección activada' })

  try {
    if (accion === 'buscar') {
      const consulta = String(datos.consulta || '').trim().slice(0, 200)
      if (consulta.length < 4) return responder(400, { error: 'Escribe al menos el nombre y la ciudad' })
      return responder(200, { lugares: await buscar(consulta) })
    }
    if (accion === 'detalle') {
      if (!datos.placeId) return responder(400, { error: 'Falta el lugar' })
      const g = await detalleDe(String(datos.placeId))
      return responder(200, { lugar: g, sitio: await revisarSitio(g.sitio) })
    }
    if (accion === 'miniaturas') {
      const nombres = (datos.nombres || []).filter(n => NOMBRE_FOTO.test(n)).slice(0, 10)
      return responder(200, { urls: await Promise.all(nombres.map(n => urlDeFoto(n, 360).catch(() => ''))) })
    }
    if (accion === 'foto') {
      if (!NOMBRE_FOTO.test(datos.nombre || '')) return responder(400, { error: 'Falta la foto' })
      return responder(200, await bajarFoto(datos.nombre))
    }
    if (accion === 'linea') {
      return responder(200, await linea(db, orgId, datos.numero))
    }
    if (accion === 'velocidad') {
      if (!/^https?:\/\//i.test(datos.sitio || '')) return responder(400, { error: 'Falta el sitio' })
      return responder(200, { velocidad: await velocidad(datos.sitio) })
    }
    return responder(400, { error: 'Acción desconocida' })
  } catch (e) {
    console.error('[prospecto-google]', e.message)
    return responder(502, { error: e.message })
  }
}
