/* El estado de la presentación, compartido entre dos pestañas del mismo
 * navegador: la que ve el médico (la app, con las láminas encima) y la de
 * quien presenta (/presentar, con el guion).
 *
 * Vive en localStorage. Cuando una pestaña lo escribe, la otra recibe el
 * evento `storage` y se pone al día: no hace falta servidor ni Firestore, y
 * una recarga a media demo no pierde el paso ni las respuestas. */
import { create } from 'zustand'
import { PASOS, proximoLunes } from './secuencia'

const CLAVE = 'fh-presentacion'
const VACIO = { activa: false, paso: 0, medico: null, respuestas: {}, inicio: null }

const leer = () => {
  try { return { ...VACIO, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') } } catch { return VACIO }
}
const datos = ({ activa, paso, medico, respuestas, inicio }) => ({ activa, paso, medico, respuestas, inicio })

export const usePresentacion = create((set, get) => {
  const poner = (cambio) => {
    const nuevo = { ...datos(get()), ...cambio }
    try { localStorage.setItem(CLAVE, JSON.stringify(nuevo)) } catch { /* sin persistencia, solo esta pestaña */ }
    set(nuevo)
  }
  return {
    ...leer(),
    empezar: (medico) => poner({ activa: true, paso: 0, medico, respuestas: { fecha: proximoLunes() }, inicio: Date.now() }),
    ponerMedico: (medico) => poner({ medico }),
    ir: (paso) => poner({ paso: Math.max(0, Math.min(PASOS.length - 1, paso)) }),
    mover: (d) => get().ir(get().paso + d),
    responder: (clave, valor) => poner({ respuestas: { ...get().respuestas, [clave]: valor } }),
    reiniciarReloj: () => poner({ inicio: Date.now() }),
    terminar: () => poner({ activa: false, paso: 0 }),
  }
})

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === CLAVE) usePresentacion.setState(leer())
  })
}
