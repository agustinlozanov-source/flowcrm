/* Solo en desarrollo: para revisar la presentación sin sesión ni datos.
 *   /dev/laminas    todas las láminas con un médico inventado
 *   /dev/presentar  la pestaña de quien presenta
 *   /dev/pantalla   la pestaña que se comparte (solo las láminas) */
import Lamina, { Escenario } from './Laminas'
import Presentacion from './Presentacion'
import { contexto, proximoLunes } from './secuencia'
import './presentacion.css'

const MEDICO = { tratamiento: 'Dra.', nombre: 'Ana López Ruiz', lugar: 'consultorio', atiende: 'Centro Oftalmológico del Valle', especialidadNombre: 'Oftalmología', ciudad: 'Monterrey' }
const RESPUESTAS = { medicos: '2', horario: 'Lunes a viernes, 9 a 2; martes y jueves, cirugía', duracion: '30 min', mensajes: 'unos 220', mensajesCampana: '400', fase: 1, arranque: 'consultoria', fecha: proximoLunes() }

export function MuestraLaminas() {
  const d = contexto(MEDICO, RESPUESTAS)
  const tipos = [['portada'], ['mision'], ['fases'], ['consulta'], ['conversacion'], ['sistema'], ['banco'], ['fases', true], ['oferta']]
  return (
    <div style={{ background: '#2a2a30', minHeight: '100vh', padding: 24, display: 'grid', gap: 24 }}>
      {tipos.map(([t, eligiendo], i) => (
        <div key={i} style={{ width: '100%', maxWidth: 1280, aspectRatio: '16 / 9', margin: '0 auto' }}>
          <Escenario><Lamina tipo={t} eligiendo={eligiendo} d={d} r={RESPUESTAS} /></Escenario>
        </div>
      ))}
    </div>
  )
}

export function MuestraPantalla() {
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#888' }}>La app iría aquí.<Presentacion /></div>
}
