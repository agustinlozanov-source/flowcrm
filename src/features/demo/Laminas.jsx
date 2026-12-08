/* Las láminas que ve el médico en los momentos de conversación.
 *
 * Se diseñan a 1600×900 y el Escenario las escala al espacio que haya: la
 * pantalla completa en la pestaña que se comparte y una miniatura en la de
 * quien presenta. Así se ven idénticas en las dos.
 *
 * Identidad vigente de Flow Hub: negro #070708, blanco, gris #F5F5F7, el
 * degradado del logo como acento, Plus Jakarta Sans 800 en títulos e Inter
 * en texto. */
import { useEffect, useRef, useState } from 'react'
import { ARRANQUES, DIAS_ARRANQUE, FASES, FILAS_ARRANQUE, PLANES, RESPUESTAS, pesos } from './secuencia'

const ANCHO = 1600
const ALTO = 900

export function Escenario({ children }) {
  const caja = useRef(null)
  const [escala, setEscala] = useState(0)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setEscala(Math.min(el.clientWidth / ANCHO, el.clientHeight / ALTO))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={caja} className="lam-caja">
      <div className="lam" style={{ width: ANCHO, height: ALTO, transform: `scale(${escala})`, visibility: escala ? 'visible' : 'hidden' }}>
        {children}
      </div>
    </div>
  )
}

function Marco({ titulo, eyebrow, pie, compacta, children }) {
  return (
    <>
      <header className={`lam-cabeza${compacta ? ' lam-cabeza--compacta' : ''}`}>
        <div>
          {eyebrow && <span className="lam-eyebrow">{eyebrow}</span>}
          <h1>{titulo}</h1>
        </div>
        <img src="/flowhub-logo2.png" alt="Flow Hub" />
      </header>
      <div className={`lam-cuerpo${compacta ? ' lam-cuerpo--compacta' : ''}`}>{children}</div>
      {pie && <footer className="lam-pie">{pie}</footer>}
    </>
  )
}

function Portada({ d }) {
  const hoy = new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
  const linea = [d.nombreLugar ? d.trato : null, d.especialidad, d.ciudad].filter(Boolean).join(' · ')
  return (
    <div className="lam-portada">
      <img src="/flowhub-logo2.png" alt="Flow Hub" />
      <div>
        <span className="lam-eyebrow">Una conversación sobre su {d.c}</span>
        <h1>{d.nombreLugar || d.trato}</h1>
        {linea && <p>{linea}</p>}
      </div>
      <span className="lam-portada__fecha">{hoy}</span>
    </div>
  )
}

function Mision({ d }) {
  const agenda = ['Cómo vemos el crecimiento', `Su ${d.c}`, 'El sistema funcionando', 'Cómo trabajaríamos juntos']
  return (
    <Marco eyebrow="Lo que hacemos" titulo="Dos cosas al mismo tiempo">
      <div className="lam-dos">
        <div className="lam-tarjeta">
          <h2>La mejor experiencia para su paciente</h2>
          <p>Desde su primer mensaje hasta mucho después de la consulta.</p>
        </div>
        <div className="lam-tarjeta">
          <h2>Ganancias que se pueden anticipar</h2>
          <p>Que su {d.c} crezca, y que se sepa mes con mes cuánto.</p>
        </div>
      </div>
      <p className="lam-enlace">Las dos van de la mano: un paciente bien atendido regresa y recomienda.</p>
      <div className="lam-agenda">
        <span>Estos 30 minutos</span>
        <ol>{agenda.map(a => <li key={a}>{a}</li>)}</ol>
      </div>
    </Marco>
  )
}

function Fases({ d, eligiendo, elegida, onElegir }) {
  return (
    <Marco
      eyebrow={eligiendo ? 'Con lo que platicamos' : 'Cómo crece una empresa'}
      titulo={eligiendo ? `¿En cuál está su ${d.c}?` : 'Cuatro fases'}
      pie={!eligiendo && 'Así lo plantean autores de crecimiento como Michael Gerber, en El mito del emprendedor.'}
    >
      <div className={`lam-fases${elegida ? ' lam-fases--elegida' : ''}`}>
        {FASES.map(f => (
          <button
            key={f.n} type="button" tabIndex={onElegir ? 0 : -1}
            className={`lam-fase${elegida === f.n ? ' lam-fase--si' : ''}`}
            onClick={onElegir ? () => onElegir(elegida === f.n ? null : f.n) : undefined}
          >
            <span className="lam-fase__n">{f.n}</span>
            <h2>{f.nombre}</h2>
            <p>{f.texto}</p>
          </button>
        ))}
      </div>
      {!eligiendo && <p className="lam-enlace">Muchas empresas se quedan en la primera. El salto más difícil es de la 1 a la 2.</p>}
    </Marco>
  )
}

function Consulta() {
  const crecer = ['Agenda llena', 'Más semanas de descanso', 'Mejor ingreso por paciente', 'Otro especialista', 'Un espacio más amplio', 'Consultas más cortas, con preconsulta']
  return (
    <Marco eyebrow="Cómo crece una consulta" titulo="Personas, horas y espacios">
      <div className="lam-tres">
        {['Personas', 'Horas', 'Espacios'].map((t, i) => (
          <div key={t} className="lam-pieza">{i > 0 && <i>+</i>}<h2>{t}</h2></div>
        ))}
      </div>
      <p className="lam-enlace">Siempre juntas. Y no todas las horas son iguales:</p>
      <div className="lam-horas">
        <div className="lam-hora lam-hora--si"><h3>Consulta</h3><p>Qué tan ocupadas están, y cuánto se aprovecha a cada paciente</p></div>
        <div className="lam-hora"><h3>Tratamientos</h3></div>
        <div className="lam-hora"><h3>Cirugía</h3></div>
      </div>
      <div className="lam-crecer">
        <span>Cada médico decide qué significa crecer</span>
        <div>{crecer.map(c => <em key={c}>{c}</em>)}</div>
      </div>
    </Marco>
  )
}

function Conversacion({ d, r }) {
  return (
    <Marco eyebrow="La conversación" titulo={`Su ${d.c} hoy`}>
      <dl className="lam-respuestas">
        {RESPUESTAS.map(([k, etiqueta]) => (
          <div key={k} className={r[k] ? 'lam-r--si' : ''}>
            <dt>{etiqueta}</dt>
            <dd>{r[k] || '—'}</dd>
          </div>
        ))}
      </dl>
    </Marco>
  )
}

function Sistema() {
  const piezas = [
    ['Consultoría', 'Cómo se atiende a cada paciente'],
    ['Tecnología', 'Lo hace todos los días, a cualquier hora'],
    ['Educación', 'Un equipo que sabe usarla'],
    ['Sistemas', 'Los números para corregir cada mes'],
  ]
  return (
    <Marco
      eyebrow="Lo predecible es sistémico" titulo="Que se repita enero, febrero y marzo"
      pie="A eso le llamamos un motor comercial."
    >
      <div className="lam-cuatro">
        {piezas.map(([t, p]) => <div key={t} className="lam-tarjeta"><h2>{t}</h2><p>{p}</p></div>)}
      </div>
      <p className="lam-enlace">Las cuatro, trabajando al mismo tiempo.</p>
    </Marco>
  )
}

function Banco() {
  const decisiones = ['Dónde ajustar la primera respuesta', 'A quién darle seguimiento', 'Qué servicio impulsar', 'Cuándo sumar horas o personas']
  return (
    <Marco
      eyebrow="El banco de información" titulo="Cada mes, mejores decisiones"
      pie="Así el resultado se vuelve predecible: la salida de la primera fase."
    >
      <p className="lam-enlace lam-enlace--arriba">En un mes son miles de datos. Sirven para decidir:</p>
      <div className="lam-cuatro">
        {decisiones.map(t => <div key={t} className="lam-tarjeta"><h2>{t}</h2></div>)}
      </div>
    </Marco>
  )
}

function Oferta({ d, r, plan }) {
  return (
    <Marco eyebrow="Cómo empezamos" titulo="Dos decisiones" compacta>
      <div className="lam-oferta">
        <h3><b>1</b> Elija cómo arrancar</h3>
        <div className={`lam-arranques${r.arranque ? ' lam-arranques--elegido' : ''}`}>
          {ARRANQUES.map(a => (
            <div key={a.id} className={`lam-arranque${r.arranque === a.id ? ' lam-arranque--si' : ''}`}>
              <h2>{a.nombre}</h2>
              <dl>
                {FILAS_ARRANQUE.map(([k, etiqueta]) => <div key={k}><dt>{etiqueta}</dt><dd>{a.filas[k]}</dd></div>)}
              </dl>
              <div className="lam-arranque__precio">
                <strong>{pesos(a.precio)}</strong><span>+ IVA · listo en {DIAS_ARRANQUE} días</span>
              </div>
            </div>
          ))}
        </div>
        <h3><b>2</b> Su plan mensual</h3>
        <div className="lam-planes">
          {PLANES.map(p => (
            <div key={p.id} className={`lam-plan${p.id === plan.id ? ' lam-plan--si' : ''}`}>
              {p.id === plan.id && <span className="lam-plan__marca">Recomendado para su {d.c}</span>}
              <h2>{p.nombre}</h2>
              <p>{p.leads.toLocaleString('es-MX')} pacientes nuevos al mes · {p.usuarios} {p.usuarios === 1 ? 'usuario' : 'usuarios'}</p>
              <strong>{pesos(p.precio)}<small> /mes</small></strong>
            </div>
          ))}
        </div>
      </div>
      <footer className="lam-pie lam-pie--oferta">Los planes incluyen IVA. Con pago anual, paga 10 meses y usa 12.</footer>
    </Marco>
  )
}

/** La lámina de un paso. `d` es el contexto del médico (secuencia.js),
 *  `r` sus respuestas. */
export default function Lamina({ tipo, d, r = {}, eligiendo, onElegirFase }) {
  switch (tipo) {
    case 'portada': return <Portada d={d} />
    case 'mision': return <Mision d={d} />
    case 'fases': return <Fases d={d} eligiendo={eligiendo} elegida={eligiendo ? r.fase : null} onElegir={eligiendo ? onElegirFase : null} />
    case 'consulta': return <Consulta />
    case 'conversacion': return <Conversacion d={d} r={r} />
    case 'sistema': return <Sistema />
    case 'banco': return <Banco />
    case 'oferta': return <Oferta d={d} r={r} plan={d.plan} />
    default: return null
  }
}
