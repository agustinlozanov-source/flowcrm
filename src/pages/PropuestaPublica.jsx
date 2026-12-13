/* La propuesta que abre el médico al colgar la demo: /propuesta/:orgId/:id
 *
 * Sin sesión y fuera del marco del CRM. Muestra la misma cuenta que vio en la
 * lámina del cierre, con la fecha en que vence la oferta vigente, y dos
 * formas de pago: tarjeta (hasta 12 meses sin intereses, por Stripe) o
 * transferencia. La cuenta la hace el servidor (netlify/functions/lib/
 * propuesta.js): aquí solo se pinta.
 *
 *   ?pago=listo   regresa de Stripe: se da las gracias.
 *
 * Lo que hace el equipo no cuenta: con una sesión de FlowHub abierta en este
 * navegador no se registran vistas ni clics. */
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { onAuthStateChanged } from 'firebase/auth'
import {
  BadgePercent, Building2, CalendarCheck, Check, Clock, Compass, Copy, CreditCard,
  FileText, Gift, Globe, Lock, MessageCircle, PartyPopper, Plus, Receipt, Repeat, Wrench,
} from 'lucide-react'
import { auth } from '@/lib/firebase'
import { waLink } from '@/lib/invitacion'
import { REGIMENES, USOS_CFDI, rfcValido, normalizarRfc } from '@/lib/fiscal'
import './propuesta.css'

// Los mismos datos de transferencia que en agustinlozano.com.
const TRANSFERENCIA = { titular: 'Agustín Lozano', banco: 'Santander', clabe: '014818606286393427' }
const WHATSAPP_FLOWHUB = '+15026600025'

const pesos = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 0 })}`
const pesosC = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const ICONO_ARRANQUE = { consultoria: Compass, implementacion: Wrench }
const ICONO_EXTRA = { web: Globe }
const LOGO_EXTRA = { web: '/demo/ohmysite-negativo.webp' }

function fechaLarga(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  const dia = d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  return `${dia}, ${d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}`
}
function fechaDia(iso) {
  if (!iso) return ''
  return new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
}

function Falta({ hasta }) {
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 30e3); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((hasta - ahora) / 1000))
  const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60)
  return (
    <div className="pp-falta" aria-label="Tiempo que le queda a la oferta">
      {[[d, 'días'], [h, 'horas'], [m, 'min']].map(([n, t]) => <span key={t}><b>{n}</b>{t}</span>)}
    </div>
  )
}

function Copiar({ valor, etiqueta }) {
  const [listo, setListo] = useState(false)
  return (
    <button type="button" className="pp-copiar" aria-label={`Copiar ${etiqueta}`} onClick={async () => {
      try { await navigator.clipboard.writeText(valor); setListo(true); setTimeout(() => setListo(false), 1800) } catch { /* sin portapapeles */ }
    }}>
      {listo ? <Check size={16} /> : <Copy size={16} />}
    </button>
  )
}

/* Los datos para su factura. Los copia de su Constancia de Situación Fiscal:
 * en CFDI 4.0 tienen que coincidir exactamente con lo que tiene el SAT, o el
 * timbrado se rechaza. Si ya pagó, la factura sale en ese momento; si no, al
 * pagar. */
function Factura({ orgId, id, estado, pagada, alListo }) {
  const [abierta, setAbierta] = useState(false)
  const [f, setF] = useState({ rfc: '', razonSocial: '', regimen: '', cp: '', usoCfdi: 'G03', correo: '' })
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const campo = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }))
  const listo = rfcValido(normalizarRfc(f.rfc)) && f.razonSocial.trim() && f.regimen && /^\d{5}$/.test(f.cp) && /\S+@\S+\.\S+/.test(f.correo)
  const mandar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    setResultado(null)
    try {
      const r = await fetch('/.netlify/functions/propuesta', { method: 'POST', body: JSON.stringify({ accion: 'fiscal', o: orgId, i: id, fiscal: f, correo: f.correo }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setResultado(d)
      alListo?.(d.factura)
      if (d.factura !== 'error') setAbierta(false)
    } catch (err) {
      setResultado({ factura: 'error', motivo: err.message })
    } finally {
      setEnviando(false)
    }
  }
  const final = resultado?.factura || estado
  return (
    <section className="pp-factura">
      <h2><FileText size={22} /> Factura</h2>
      {final === 'timbrada' && <p className="pp-factura__ok"><Check size={16} /> Su factura ya salió y le llega por correo, con PDF y XML.</p>}
      {final === 'al-pagar' && <p className="pp-factura__ok"><Check size={16} /> Tenemos sus datos: su factura sale sola {pagada ? 'en unos minutos' : 'en cuanto se acredite su pago'}.</p>}
      {final === 'error' && <p className="pp-factura__error">No se pudo timbrar: {resultado?.motivo || 'revise sus datos'}. Corríjalos y vuelva a intentarlo, o escríbale a su asesor.</p>}
      {final !== 'timbrada' && !abierta && (
        <button type="button" className="pp-btn pp-btn--claro" onClick={() => setAbierta(true)}>
          {final ? 'Cambiar mis datos de facturación' : 'Quiero factura'}
        </button>
      )}
      {abierta && (
        <form className="pp-form" onSubmit={mandar}>
          <p>Cópielos de su Constancia de Situación Fiscal: tienen que coincidir con el SAT.</p>
          <label><span>RFC</span><input value={f.rfc} onChange={campo('rfc')} autoCapitalize="characters" placeholder="LORA800101ABC" /></label>
          <label><span>Razón social o nombre</span><input value={f.razonSocial} onChange={campo('razonSocial')} placeholder="Como aparece en su Constancia, sin «S.A. de C.V.»" /></label>
          <label><span>Régimen fiscal</span>
            <select value={f.regimen} onChange={campo('regimen')}>
              <option value="">Elija su régimen</option>
              {REGIMENES.map(r => <option key={r.clave} value={r.clave}>{r.clave} · {r.nombre}</option>)}
            </select>
          </label>
          <label><span>Código postal fiscal</span><input value={f.cp} onChange={campo('cp')} inputMode="numeric" maxLength={5} placeholder="64000" /></label>
          <label><span>Uso del CFDI</span>
            <select value={f.usoCfdi} onChange={campo('usoCfdi')}>
              {USOS_CFDI.filter(u => u.clave !== 'CP01').map(u => <option key={u.clave} value={u.clave}>{u.clave} · {u.nombre}</option>)}
            </select>
          </label>
          <label><span>Correo para recibirla</span><input type="email" value={f.correo} onChange={campo('correo')} placeholder="contabilidad@suconsultorio.com" /></label>
          <button type="submit" className="pp-btn" disabled={!listo || enviando}>{enviando ? 'Guardando…' : pagada ? 'Hacer mi factura' : 'Guardar mis datos'}</button>
        </form>
      )}
    </section>
  )
}

export default function PropuestaPublica() {
  const { orgId, id } = useParams()
  const [q] = useSearchParams()
  const regreso = q.get('pago') === 'listo'
  const [p, setP] = useState(null)
  const [error, setError] = useState('')
  const [equipo, setEquipo] = useState(null)
  const [pagando, setPagando] = useState(false)
  const [verTransferencia, setVerTransferencia] = useState(false)

  useEffect(() => onAuthStateChanged(auth, u => setEquipo(!!u)), [])

  useEffect(() => {
    let vivo = true
    const leer = () => fetch(`/.netlify/functions/propuesta?o=${orgId}&i=${id}`)
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error); return d })
      .then(d => vivo && setP(d))
      .catch(e => vivo && setError(e.message || 'No se pudo abrir la propuesta'))
    leer()
    // Al volver de Stripe, el aviso del pago puede tardar unos segundos.
    const t = regreso ? setInterval(leer, 5000) : null
    return () => { vivo = false; if (t) clearInterval(t) }
  }, [orgId, id, regreso])

  const contar = (evento) => {
    if (equipo !== false) return
    fetch('/.netlify/functions/propuesta', { method: 'POST', body: JSON.stringify({ o: orgId, i: id, evento }) }).catch(() => {})
  }
  useEffect(() => { if (p && equipo === false && !regreso) contar('vista') }, [!!p, equipo]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.title = p ? `Propuesta ${p.codigo} · Flow Hub` : 'Propuesta · Flow Hub' }, [p])

  if (error) return <div className="pp pp--centro"><img src="/flowhub-logo2.png" alt="Flow Hub" className="pp-logo" /><p>{error}</p></div>
  if (!p) return <div className="pp pp--centro"><img src="/flowhub-logo2.png" alt="Flow Hub" className="pp-logo" /><p>Abriendo su propuesta…</p></div>

  const { cuenta: c, arranque, plan, medico, asesor } = p
  const lugar = medico.lugar === 'clinica' ? 'clínica' : 'consultorio'
  const IconoArranque = ICONO_ARRANQUE[arranque.id] || Compass
  const conDescuento = c.extras.filter(e => e.vigente && e.paga < e.valor)
  const vencidos = c.extras.filter(e => !e.vigente && Number(e.precio) < Number(e.valor))
  const wa = asesor?.whatsapp || WHATSAPP_FLOWHUB
  const quien = asesor?.nombre || 'su asesor'

  const pagarTarjeta = async () => {
    contar('tarjeta')
    setPagando(true)
    try {
      const r = await fetch('/.netlify/functions/propuesta-pagar', { method: 'POST', body: JSON.stringify({ o: orgId, i: id }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      window.location.href = d.url
    } catch (e) {
      setPagando(false)
      alert(e.message || 'No se pudo abrir el pago')
    }
  }

  return (
    <div className="pp">
      <header className="pp-cabeza">
        <img src="/flowhub-logo2.png" alt="Flow Hub" className="pp-logo" />
        <span>Propuesta {p.codigo}</span>
      </header>
      {equipo && <p className="pp-equipo">Tienes una sesión de Flow Hub abierta: lo que hagas aquí no cuenta como del médico.</p>}

      {p.pagada || regreso ? (
        <section className="pp-gracias">
          <PartyPopper size={40} />
          <h1>{p.pagada ? `¡Gracias, ${medico.trato || 'doctor'}!` : 'Estamos confirmando su pago…'}</h1>
          <p>{p.pagada
            ? `Recibimos su pago. ${quien === 'su asesor' ? 'Su asesor' : quien} le escribe hoy para agendar el arranque${p.fechaArranque ? ` del ${fechaDia(p.fechaArranque)}` : ''}.`
            : 'Stripe nos avisa en unos segundos. Puede cerrar esta página: también le confirmamos por WhatsApp.'}</p>
        </section>
      ) : (
        <section className="pp-hero">
          <span className="pp-eyebrow">Su propuesta · {medico.trato || medico.nombre}</span>
          <h1>Así arrancamos su {lugar}</h1>
          {c.vigente && conDescuento.length > 0 && (
            <div className="pp-vence">
              <p><Clock size={18} /> La oferta vigente aplica hasta el <b>{fechaLarga(p.vence)}</b></p>
              <Falta hasta={p.vence} />
            </div>
          )}
          {vencidos.length > 0 && (
            <p className="pp-vencio">La oferta vigente venció el {fechaLarga(p.vence)}. Abajo están los precios normales; si tiene dudas, escríbale a {quien}.</p>
          )}
        </section>
      )}

      <section className="pp-cuerpo">
        <div className="pp-lista">
          <div className="pp-item">
            <i className="pp-item__icono"><IconoArranque size={26} /></i>
            <div className="pp-item__texto">
              <span>La forma de arranque</span>
              <h2>{arranque.nombre}</h2>
              {arranque.hacemos && <p>{arranque.hacemos}. Listo en 30 días.</p>}
            </div>
            <strong>{pesos(arranque.precio)}</strong>
          </div>
          {c.extras.map(e => {
            const Icono = ICONO_EXTRA[e.id] || Gift
            return (
              <div key={e.id} className="pp-item pp-item--extra">
                <b className="pp-item__mas"><Plus size={16} strokeWidth={3} /></b>
                <i className="pp-item__icono"><Icono size={26} /></i>
                <div className="pp-item__texto">
                  <span>Oferta vigente</span>
                  <h2>{e.nombre}</h2>
                  <p>{e.incluye}.</p>
                  {LOGO_EXTRA[e.id] && <em className="pp-item__marca"><img src={LOGO_EXTRA[e.id]} alt="Oh My Site!" /> {e.de}</em>}
                </div>
                <strong>{pesos(e.valor)}</strong>
              </div>
            )
          })}
          <div className="pp-item pp-item--mes">
            <i className="pp-item__icono"><Repeat size={24} /></i>
            <div className="pp-item__texto">
              <span>Aparte, cada mes desde el arranque</span>
              <h2>Su mensualidad</h2>
              <p>Plan {plan.nombre}: {Number(plan.leads).toLocaleString('es-MX')} pacientes nuevos al mes, {plan.usuarios} {plan.usuarios === 1 ? 'usuario' : 'usuarios'}. IVA incluido. Se cobra a partir del arranque.</p>
            </div>
            <strong>{pesos(plan.precio)}<small>/mes</small></strong>
          </div>
        </div>

        <aside className="pp-ticket">
          <h3><Receipt size={20} /> Su inversión para arrancar</h3>
          <div className="pp-fila"><span>{arranque.nombre}</span><b>{pesos(arranque.precio)}</b></div>
          {c.extras.map(e => <div key={e.id} className="pp-fila"><span>{e.nombre}</span><b>{pesos(e.valor)}</b></div>)}
          <div className="pp-fila pp-fila--sub"><span>Valor total</span><b>{pesos(c.valor)}</b></div>
          {conDescuento.map(e => (
            <div key={e.id} className="pp-fila pp-fila--menos">
              <span>{e.paga === 0 ? `${e.nombre}, incluida` : `${e.nombre}, al ${Math.round(100 * (e.valor - e.paga) / e.valor)} %`}</span>
              <b>−{pesos(e.valor - e.paga)}</b>
            </div>
          ))}
          <div className="pp-fila pp-fila--sub"><span>Subtotal</span><b>{pesosC(c.subtotal)}</b></div>
          <div className="pp-fila"><span>IVA 16 %</span><b>{pesosC(c.iva)}</b></div>
          <div className="pp-total">
            <span>Usted paga</span>
            <strong>{pesosC(c.total)}</strong>
            <small>o hasta 12 meses sin intereses de {pesosC(c.total / 12)}</small>
            {c.ahorro > 0 && <em><BadgePercent size={18} /> Se ahorra {pesos(c.ahorro)} + IVA</em>}
          </div>
        </aside>
      </section>

      {!p.pagada && !regreso && (
        <section className="pp-pago">
          <h2>¿Cómo quiere pagar?</h2>
          <div className="pp-opciones">
            <div className="pp-opcion">
              <span className="pp-msi"><CalendarCheck size={15} /> Hasta 12 meses sin intereses</span>
              <h3><CreditCard size={22} /> Con tarjeta</h3>
              <p>Crédito o débito. Los meses sin intereses aplican con tarjetas de crédito mexicanas participantes; los elige al pagar.</p>
              <button type="button" className="pp-btn" onClick={pagarTarjeta} disabled={pagando}>{pagando ? 'Abriendo el pago…' : `Pagar ${pesosC(c.total)}`}</button>
              <p className="pp-seguro"><Lock size={14} /> Pago seguro con Stripe</p>
            </div>
            <div className="pp-opcion">
              <span className="pp-msi pp-msi--spei"><Building2 size={15} /> SPEI · mismo día hábil</span>
              <h3><Building2 size={22} /> Por transferencia</h3>
              <p>En una sola exhibición. Ponga como referencia el código de su propuesta.</p>
              {!verTransferencia
                ? <button type="button" className="pp-btn pp-btn--claro" onClick={() => { setVerTransferencia(true); contar('transferencia') }}>Ver los datos</button>
                : (
                  <>
                    <dl className="pp-datos">
                      <dt>Titular</dt><dd><span>{TRANSFERENCIA.titular}</span><Copiar valor={TRANSFERENCIA.titular} etiqueta="el titular" /></dd>
                      <dt>Banco</dt><dd><span>{TRANSFERENCIA.banco}</span><Copiar valor={TRANSFERENCIA.banco} etiqueta="el banco" /></dd>
                      <dt>CLABE</dt><dd><span>{TRANSFERENCIA.clabe}</span><Copiar valor={TRANSFERENCIA.clabe} etiqueta="la CLABE" /></dd>
                      <dt>Monto</dt><dd><span>{pesosC(c.total)}</span><Copiar valor={c.total.toFixed(2)} etiqueta="el monto" /></dd>
                      <dt>Referencia</dt><dd><span>{p.codigo}</span><Copiar valor={p.codigo} etiqueta="la referencia" /></dd>
                    </dl>
                    <a className="pp-btn pp-btn--claro" href={waLink(wa, `Hola${asesor?.nombre ? ` ${asesor.nombre.split(' ')[0]}` : ''}, ya hice la transferencia de mi propuesta ${p.codigo} por ${pesosC(c.total)}. Le comparto el comprobante.`)} target="_blank" rel="noreferrer" onClick={() => contar('asesor')}>
                      <MessageCircle size={18} /> Ya transferí: enviar comprobante
                    </a>
                  </>
                )}
            </div>
          </div>
        </section>
      )}

      <Factura orgId={orgId} id={id} estado={p.factura} pagada={p.pagada} alListo={(factura) => setP(x => ({ ...x, factura }))} />

      <footer className="pp-pie">
        <a className="pp-asesor" href={waLink(wa, `Hola${asesor?.nombre ? ` ${asesor.nombre.split(' ')[0]}` : ''}, tengo una duda sobre mi propuesta ${p.codigo}.`)} target="_blank" rel="noreferrer" onClick={() => contar('asesor')}>
          {asesor?.foto ? <img src={asesor.foto} alt="" /> : <MessageCircle size={22} />}
          <span><b>¿Dudas? Escríbale a {quien}</b>{asesor?.puesto && <small>{asesor.puesto}</small>}</span>
        </a>
        <p>Precios en pesos mexicanos. La página web la hace Oh My Site!, empresa hermana de Flow Hub (ohmysite.lat).</p>
        <img src="/demo/flowi-senala.webp" alt="" className="pp-flowi" />
      </footer>
    </div>
  )
}
