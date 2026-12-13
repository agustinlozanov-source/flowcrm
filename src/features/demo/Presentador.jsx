/* La pestaña de quien presenta (/presentar).
 *
 * Aquí va el guion del paso en curso, ya con el trato y el consultorio del
 * médico, las respuestas que se anotan en la conversación y los selectores
 * del cierre. La otra pestaña, la que se comparte, sigue a esta sola (ver
 * usePresentacion). Los datos del médico se traen del enlace de su
 * invitación: Prospección vive en la cuenta de Flow Hub y la demo se da desde
 * Demo FlowHub, así que no se pueden leer directo. */
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Copy, ExternalLink, Pencil, Send, Square } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/store/authStore'
import { tieneExtra } from '@/lib/addons'
import { trato } from '@/lib/invitacion'
import { ESPECIALIDADES } from '@/lib/prospeccion'
import { usePresentacion } from './usePresentacion'
import { useDemo } from './useDemo'
import { ARRANQUES, FASES, MOMENTOS, PASOS, PLANES, contexto, inicioDe, pesos, planElegido, planRecomendado } from './secuencia'
import { RECORRIDO } from './recorrido'
import { EXTRAS, cuenta, venceDesde, venceLargo } from './ofertaVigente'
import { auth } from '@/lib/firebase'
import Lamina, { Escenario } from './Laminas'
import './presentacion.css'

const abrirCompartida = () => window.open('/pipeline', 'fh-compartir')

/* ── Los datos del médico ───────────────────────────────────────────────── */
const VACIO = { tratamiento: 'Dra.', nombre: '', lugar: 'consultorio', atiende: '', especialidad: '', ciudad: '' }
const CLAVE_DA_LA_DEMO = 'fh-da-la-demo'

/* Quién da la demo: el equipo de la organización donde vive la invitación
 * (la de Flow Hub). Es quien queda como asesor en la propuesta y a quien le
 * caen las tareas del cierre. Se recuerda en este navegador. */
function useEquipo(o) {
  const [equipo, setEquipo] = useState(null)
  const [yo, setYo] = useState(null)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const u = auth.currentUser
      if (!u) return
      const r = await fetch('/.netlify/functions/propuesta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await u.getIdToken()}` },
        body: JSON.stringify({ accion: 'equipo', o: o || null }),
      })
      const d = await r.json()
      if (!vivo) return
      if (!r.ok) { setEquipo([]); return }
      setEquipo(d.equipo || [])
      setYo(d.yo || null)
    })().catch(() => vivo && setEquipo([]))
    return () => { vivo = false }
  }, [o])
  return { equipo, yo }
}

function DatosMedico({ inicial, alGuardar, textoBoton }) {
  const [m, setM] = useState({ ...VACIO, ...(inicial || {}) })
  const [enlace, setEnlace] = useState('')
  const [trayendo, setTrayendo] = useState(false)
  const campo = (k) => (e) => setM(v => ({ ...v, [k]: e.target.value }))
  const { equipo, yo } = useEquipo(m.invitacion?.o)

  // Se preselecciona a quien la dio la vez pasada en este navegador, o a
  // quien tenga el correo de esta sesión.
  useEffect(() => {
    if (!equipo?.length) return
    const actual = equipo.find(x => x.uid === m.cierra?.uid)
    if (actual) return
    const guardado = localStorage.getItem(CLAVE_DA_LA_DEMO)
    const elegido = equipo.find(x => x.uid === guardado) || equipo.find(x => x.uid === yo)
    if (elegido) setM(v => ({ ...v, cierra: elegido }))
  }, [equipo, yo]) // eslint-disable-line react-hooks/exhaustive-deps
  const elegir = (uid) => {
    const x = (equipo || []).find(e => e.uid === uid) || null
    if (x) localStorage.setItem(CLAVE_DA_LA_DEMO, x.uid)
    setM(v => ({ ...v, cierra: x }))
  }

  const traer = async () => {
    const x = enlace.match(/invitacion\/([A-Za-z0-9_-]{6,64})\/([A-Za-z0-9_-]{6,64})/)
    if (!x) { toast.error('Pega el enlace completo de su invitación'); return }
    setTrayendo(true)
    try {
      // GET no cuenta como vista: solo el POST de la página pública cuenta.
      const r = await fetch(`/.netlify/functions/invitacion?o=${x[1]}&i=${x[2]}`)
      const datos = await r.json()
      if (!r.ok) throw new Error(datos.error || 'No se pudo leer la invitación')
      const med = datos.medico || {}
      const esp = med.especialidadNombre || ESPECIALIDADES.find(e => e.id === med.especialidad)?.nombre || ''
      setM(v => ({
        ...v,
        tratamiento: med.tratamiento || (/^dr\.?\s/i.test(med.nombre || '') ? 'Dr.' : v.tratamiento),
        nombre: med.nombre || v.nombre,
        atiende: med.atiende || '',
        lugar: /cl[ií]nica|hospital|centro/i.test(med.atiende || '') ? 'clinica' : 'consultorio',
        especialidad: esp,
        ciudad: med.ciudad || '',
        invitacion: { o: x[1], i: x[2] },
        asesor: { nombre: datos.asesor?.nombre || '', puesto: datos.asesor?.puesto || '', foto: datos.asesor?.foto || '', whatsapp: datos.ctas?.asesor || '' },
      }))
      toast.success('Datos de la invitación cargados')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setTrayendo(false)
    }
  }

  const listo = m.nombre.trim()
  const guardar = () => alGuardar({ ...m, especialidadNombre: m.especialidad, trato: trato(m.nombre, m.tratamiento) })

  return (
    <div className="prs-datos">
      <label className="prs-campo prs-campo--ancho">
        <span>Enlace de su invitación</span>
        <div className="prs-fila">
          <input value={enlace} onChange={e => setEnlace(e.target.value)} placeholder="https://flowhubcrm.app/invitacion/…" />
          <button type="button" className="prs-btn" onClick={traer} disabled={trayendo || !enlace}>{trayendo ? 'Trayendo…' : 'Traer sus datos'}</button>
        </div>
        <small>Se copia de su ficha en Prospección. Si no tiene invitación, llena los datos a mano.</small>
      </label>
      <label className="prs-campo">
        <span>Trato</span>
        <select value={m.tratamiento} onChange={campo('tratamiento')}><option>Dra.</option><option>Dr.</option></select>
      </label>
      <label className="prs-campo">
        <span>Nombre completo</span>
        <input value={m.nombre} onChange={campo('nombre')} placeholder="Ana López Ruiz" />
      </label>
      <label className="prs-campo">
        <span>Se presenta como</span>
        <select value={m.lugar} onChange={campo('lugar')}>
          <option value="consultorio">Consultorio</option>
          <option value="clinica">Clínica</option>
        </select>
      </label>
      <label className="prs-campo">
        <span>Nombre del consultorio o clínica</span>
        <input value={m.atiende} onChange={campo('atiende')} placeholder="Opcional" />
      </label>
      <label className="prs-campo">
        <span>Especialidad</span>
        <input value={m.especialidad} onChange={campo('especialidad')} placeholder="Oftalmología" />
      </label>
      <label className="prs-campo">
        <span>Ciudad</span>
        <input value={m.ciudad} onChange={campo('ciudad')} placeholder="Monterrey" />
      </label>
      <label className="prs-campo prs-campo--ancho">
        <span>Quién da la demo</span>
        <select value={m.cierra?.uid || ''} onChange={e => elegir(e.target.value)} disabled={!equipo}>
          <option value="">{!equipo ? 'Cargando el equipo…' : 'Elige a quien da la demo'}</option>
          {(equipo || []).map(x => <option key={x.uid} value={x.uid}>{x.nombre}{x.puesto ? ` · ${x.puesto}` : ''}</option>)}
        </select>
        <small>
          {m.cierra
            ? (m.cierra.whatsapp
              ? <>Va como asesor en su propuesta, con el WhatsApp {m.cierra.whatsapp}, y le caen las tareas del cierre.</>
              : <b className="prs-aviso">No tiene WhatsApp en su perfil del equipo: ponlo ahí antes de mandar la propuesta, o el médico le escribirá al número general.</b>)
            : (m.invitacion ? 'Del equipo de Flow Hub. Trae primero los datos de la invitación.' : 'Trae primero los datos de su invitación para ver al equipo de Flow Hub.')}
        </small>
      </label>
      <div className="prs-datos__pie">
        {listo && <span>Se le saluda como <b>{trato(m.nombre, m.tratamiento)}</b>, y se dice «su {m.lugar === 'clinica' ? 'clínica' : 'consultorio'}».</span>}
        <button type="button" className="prs-btn prs-btn--primario" disabled={!listo} onClick={guardar}>{textoBoton}</button>
      </div>
    </div>
  )
}

/* ── El guion ────────────────────────────────────────────────────────────── */

// Lo que queda entre corchetes se dice con palabras propias: va como nota.
function ConNotas({ texto }) {
  return texto.split(/(\[[^\]]+\])/).map((t, i) => (
    /^\[.*\]$/.test(t) ? <mark key={i}>{t.slice(1, -1)}</mark> : <Fragment key={i}>{t}</Fragment>
  ))
}

function Control({ cual, r, responder, medico }) {
  if (cual === 'fase') {
    return (
      <div className="prs-control">
        {FASES.map(f => (
          <button key={f.n} type="button" className={r.fase === f.n ? 'si' : ''} onClick={() => responder('fase', r.fase === f.n ? null : f.n)}>
            {f.n}. {f.nombre}
          </button>
        ))}
      </div>
    )
  }
  if (cual === 'arranque') {
    return (
      <div className="prs-control">
        {ARRANQUES.map(a => (
          <button key={a.id} type="button" className={r.arranque === a.id ? 'si' : ''} onClick={() => responder('arranque', r.arranque === a.id ? null : a.id)}>
            {a.nombre} · {pesos(a.precio)} + IVA
          </button>
        ))}
      </div>
    )
  }
  if (cual === 'plan') {
    const sugerido = planRecomendado(r)
    const elegido = r.plan || sugerido.id
    return (
      <div className="prs-control">
        {PLANES.map(p => (
          <button key={p.id} type="button" className={elegido === p.id ? 'si' : ''} onClick={() => responder('plan', p.id === sugerido.id ? null : p.id)}>
            {p.nombre} · {p.leads} · {pesos(p.precio)}{p.id === sugerido.id ? ' (por sus mensajes)' : ''}
          </button>
        ))}
      </div>
    )
  }
  if (cual === 'extras') {
    const fuera = r.sinExtras || []
    if (!EXTRAS.length) return <p className="prs-hace">No hay extras vigentes en la lista.</p>
    return (
      <div className="prs-control">
        {EXTRAS.map(e => {
          const va = !fuera.includes(e.id)
          return (
            <button key={e.id} type="button" className={va ? 'si' : ''} onClick={() => responder('sinExtras', va ? [...fuera, e.id] : fuera.filter(x => x !== e.id))}>
              {va ? '✓ ' : ''}{e.nombre} · vale {pesos(e.valor)}
            </button>
          )
        })}
      </div>
    )
  }
  if (cual === 'plazo') {
    const { tramos } = cuenta(r)
    return (
      <div className="prs-control prs-control--plazo">
        <span>Vence el <b>{venceLargo(r.vence)}</b></span>
        <button type="button" onClick={() => responder('vence', venceDesde())}>Contar 72 h desde ahora</button>
        <small>{tramos.map(t => `${t.id === 'despues' ? 'Después' : t.id === 'hoy' ? 'Hoy' : 'En plazo'}: ${pesos(t.paga)}`).join(' · ')}</small>
      </div>
    )
  }
  if (cual === 'enviar') return <EnviarPropuesta r={r} medico={medico} responder={responder} />
  if (cual === 'fecha') {
    return (
      <label className="prs-control prs-control--fecha">
        Fecha de arranque
        <input type="date" value={r.fecha || ''} onChange={e => responder('fecha', e.target.value)} />
      </label>
    )
  }
  return null
}

/* La propuesta que se le manda al médico al colgar: se crea en el servidor
 * con lo que quedó marcado en la lámina, y aquí salen el enlace y el mensaje
 * para WhatsApp. Se guarda junto a su invitación, si se trajeron sus datos
 * de ahí; si no, en esta cuenta. */
function EnviarPropuesta({ r, medico, responder }) {
  const [creando, setCreando] = useState(false)
  const hecha = r.propuesta
  const crear = async () => {
    setCreando(true)
    try {
      const { arranque, extras } = cuenta(r)
      const plan = planElegido(r)
      const fin = new Date(); fin.setHours(23, 59, 0, 0)
      const token = await auth.currentUser.getIdToken()
      const res = await fetch('/.netlify/functions/propuesta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          accion: 'crear',
          invitacion: medico?.invitacion || null,
          medico,
          cierra: medico?.cierra?.uid || null,
          asesor: medico?.cierra || medico?.asesor || null,
          arranque: { id: arranque.id, nombre: arranque.nombre, precio: arranque.precio, hacemos: arranque.filas.hacemos },
          extras: extras.map(e => ({ id: e.id, nombre: e.nombre, de: e.de, incluye: e.incluye, valor: e.valor, precio: e.precio[arranque.id] ?? e.valor, cuando: e.cuando })),
          plan: { id: plan.id, nombre: plan.nombre, leads: plan.leads, usuarios: plan.usuarios, precio: plan.precio },
          fechaArranque: r.fecha || null,
          vence: r.vence || venceDesde(),
          venceHoy: fin.getTime(),
        }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'No se pudo crear la propuesta')
      responder('propuesta', { url: `${window.location.origin}/propuesta/${d.orgId}/${d.id}`, codigo: d.codigo })
      toast.success(d.tareas ? `Propuesta ${d.codigo} lista. Sus seguimientos quedaron en Actividad de ${medico?.cierra?.nombre || 'quien da la demo'}.` : `Propuesta ${d.codigo} lista`)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setCreando(false)
    }
  }
  if (!hecha) {
    return (
      <div className="prs-control">
        <button type="button" onClick={crear} disabled={creando}><Send size={13} /> {creando ? 'Creando…' : 'Crear su propuesta para enviar'}</button>
        {!medico?.invitacion && <small className="prs-aviso">Sin enlace de invitación: la propuesta queda en esta cuenta, sin ficha ni tareas de seguimiento.</small>}
        {medico?.invitacion && !medico?.cierra && <small className="prs-aviso">No elegiste quién da la demo (en «Datos»): va el asesor de la invitación y no se crean tareas.</small>}
      </div>
    )
  }
  const mensaje = `${medico?.trato || 'Doctor'}, gracias por su tiempo hoy. Aquí está su propuesta, con lo que platicamos y la fecha en que vence la oferta vigente (${venceLargo(r.vence)}). Puede pagar con tarjeta, hasta 12 meses sin intereses, o por transferencia:\n${hecha.url}`
  const copiar = (t, que) => navigator.clipboard.writeText(t).then(() => toast.success(`${que} copiado`), () => toast.error('No se pudo copiar'))
  return (
    <div className="prs-control prs-control--plazo">
      <span>Propuesta <b>{hecha.codigo}</b></span>
      <button type="button" onClick={() => copiar(hecha.url, 'Enlace')}><Copy size={13} /> Enlace</button>
      <button type="button" onClick={() => copiar(mensaje, 'Mensaje')}><Copy size={13} /> Mensaje de WhatsApp</button>
      <a href={hecha.url} target="_blank" rel="noreferrer">Abrirla</a>
      <button type="button" onClick={() => { if (window.confirm('¿Crear otra? La anterior sigue funcionando con lo que tenía.')) responder('propuesta', null) }}>Rehacer con cambios</button>
    </div>
  )
}

function Guion({ paso, d, r, responder, medico }) {
  return (
    <div className="prs-guion">
      {paso.guion.map((l, i) => {
        const [tipo] = l
        if (tipo === 'hace') return <p key={i} className="prs-hace">{l[1]}</p>
        if (tipo === 'titulo') return <h3 key={i}>{l[1]}</h3>
        if (tipo === 'control') return <Control key={i} cual={l[1]} r={r} responder={responder} medico={medico} />
        if (tipo === 'pregunta') {
          return (
            <label key={i} className="prs-pregunta">
              <span>{l[2]}</span>
              <input value={r[l[1]] || ''} onChange={e => responder(l[1], e.target.value)} placeholder="Su respuesta" />
            </label>
          )
        }
        const texto = typeof l[1] === 'function' ? l[1](d) : l[1]
        return <p key={i} className="prs-dice"><ConNotas texto={texto} /></p>
      })}
    </div>
  )
}

/* ── Lo que se ve en la otra pestaña ─────────────────────────────────────── */
function QueVe({ paso, d, r, responder }) {
  if (paso.lamina) {
    return (
      <div className="prs-vista">
        <Escenario>
          <Lamina tipo={paso.lamina} eligiendo={paso.eligiendo} d={d} r={r} onElegirFase={(n) => responder('fase', n)} />
        </Escenario>
      </div>
    )
  }
  if (paso.recorrido != null) {
    const pr = RECORRIDO[paso.recorrido]
    return <div className="prs-vista prs-vista--texto"><span>Pantalla real · {pr.pantalla}</span><b>{pr.titulo}</b></div>
  }
  return <div className="prs-vista prs-vista--texto"><span>Pantalla real</span><b>Actividad, Reuniones, Scorecard y Agente. Las abres tú.</b></div>
}

function Reloj({ inicio, momento }) {
  const [, tic] = useState(0)
  useEffect(() => { const t = setInterval(() => tic(x => x + 1), 1000); return () => clearInterval(t) }, [])
  const s = inicio ? Math.floor((Date.now() - inicio) / 1000) : 0
  const min = Math.floor(s / 60)
  const tarde = min >= momento.min[1]
  return (
    <span className={`prs-reloj${tarde ? ' prs-reloj--tarde' : ''}`} title="Tiempo desde que empezó la presentación">
      {min}:{String(s % 60).padStart(2, '0')} <small>· este momento va del {momento.min[0]} al {momento.min[1]}</small>
    </span>
  )
}

export default function Presentador() {
  const { org } = useAuthStore()
  const pres = usePresentacion()
  const { activa, paso, medico, respuestas, inicio, ir, mover, responder, empezar, ponerMedico, terminar, reiniciarReloj } = pres
  const ponerDemo = useDemo(s => s.poner)
  const demoActivo = useDemo(s => s.activo)
  const [editando, setEditando] = useState(false)

  const p = PASOS[paso] || PASOS[0]
  const momento = MOMENTOS.find(m => m.n === p.momento)
  const d = useMemo(() => contexto(medico || {}, respuestas), [medico, respuestas])
  const pasosDelMomento = PASOS.filter(x => x.momento === p.momento)
  const enMomento = PASOS.slice(0, paso + 1).filter(x => x.momento === p.momento).length

  /* El plazo de la oferta vigente empieza a contar al llegar a la propuesta,
   * si no se puso antes. Quien presenta lo reinicia al colgar si hace falta. */
  useEffect(() => {
    if (activa && p.lamina === 'propuesta' && !respuestas.vence) responder('vence', venceDesde())
  }, [activa, p.lamina, respuestas.vence, responder])

  useEffect(() => {
    if (!activa) return
    const tecla = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); mover(1) }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); mover(-1) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [activa, mover])

  if (org && !tieneExtra(org, 'demo')) return <Navigate to="/pipeline" replace />

  if (!activa || editando) {
    return (
      <div className="prs prs--preparar">
        <header className="prs-cabeza">
          <img src="/logo.png" alt="Flow Hub" />
          <h1>{editando ? 'Datos del médico' : 'Preparar la presentación'}</h1>
        </header>
        <p className="prs-intro">
          Esta pestaña es tuya: aquí ves el guion. Al empezar se abre otra pestaña con el modo demo encendido; esa es la que compartes con el médico, y avanza sola con esta.
        </p>
        <DatosMedico
          inicial={medico}
          textoBoton={editando ? 'Guardar' : 'Empezar la presentación'}
          alGuardar={(m) => {
            if (editando) { ponerMedico(m); setEditando(false); return }
            empezar(m)
            if (!demoActivo) ponerDemo(true)
            abrirCompartida()
          }}
        />
        {editando && <button type="button" className="prs-btn" onClick={() => setEditando(false)}>Cancelar</button>}
      </div>
    )
  }

  const ultimo = paso === PASOS.length - 1
  return (
    <div className="prs">
      <header className="prs-cabeza">
        <img src="/logo.png" alt="Flow Hub" />
        <div className="prs-cabeza__medico">
          <b>{d.trato}</b>
          <span>{[d.nombreLugar, d.especialidad, d.ciudad].filter(Boolean).join(' · ')}{medico?.cierra ? ` · Da la demo: ${medico.cierra.nombre}` : ''}</span>
        </div>
        <Reloj inicio={inicio} momento={momento} />
        <div className="prs-cabeza__acciones">
          <button type="button" className="prs-btn" onClick={reiniciarReloj}>Reiniciar reloj</button>
          <button type="button" className="prs-btn" onClick={() => setEditando(true)}><Pencil size={13} /> Datos</button>
          <button type="button" className="prs-btn" onClick={abrirCompartida}><ExternalLink size={13} /> Pestaña para compartir</button>
          <button type="button" className="prs-btn" onClick={() => { if (window.confirm('¿Terminar la presentación? Se borran las respuestas anotadas.')) terminar() }}><Square size={12} /> Terminar</button>
        </div>
      </header>

      <div className="prs-cuerpo">
        <nav className="prs-momentos" aria-label="Momentos">
          {MOMENTOS.map(m => (
            <button key={m.n} type="button" className={m.n === p.momento ? 'si' : m.n < p.momento ? 'hecho' : ''} onClick={() => ir(inicioDe(m.n))}>
              <b>{m.n}</b><span>{m.titulo}</span><small>{m.min[0]}–{m.min[1]}</small>
            </button>
          ))}
        </nav>

        <main className="prs-centro">
          <div className="prs-centro__titulo">
            <span>Momento {momento.n} · {momento.min[0]} a {momento.min[1]} min{pasosDelMomento.length > 1 ? ` · parte ${enMomento} de ${pasosDelMomento.length}` : ''}</span>
            <h2>{momento.titulo}</h2>
          </div>
          <Guion paso={p} d={d} r={respuestas} responder={responder} medico={medico} />
        </main>

        <aside className="prs-lado">
          <span className="prs-lado__rotulo">Lo que ve el médico</span>
          <QueVe paso={p} d={d} r={respuestas} responder={responder} />
          {!ultimo && (
            <>
              <span className="prs-lado__rotulo">Sigue</span>
              <p className="prs-sigue">{(() => { const s = PASOS[paso + 1]; return s.lamina ? `Lámina · ${MOMENTOS[s.momento - 1].titulo}` : s.recorrido != null ? `${RECORRIDO[s.recorrido].pantalla} · ${RECORRIDO[s.recorrido].titulo}` : 'Pantallas sin guía: Actividad, Reuniones, Scorecard, Agente' })()}</p>
            </>
          )}
          <div className="prs-nav">
            <button type="button" className="prs-btn" disabled={paso === 0} onClick={() => mover(-1)}><ChevronLeft size={15} /> Atrás</button>
            <button type="button" className="prs-btn prs-btn--primario" disabled={ultimo} onClick={() => mover(1)}>Siguiente <ChevronRight size={15} /></button>
          </div>
          <small className="prs-teclas">También con las flechas del teclado, aquí o en la pestaña que compartes.</small>
        </aside>
      </div>
    </div>
  )
}
