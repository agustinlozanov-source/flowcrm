/* El estado del modo demo. Se recuerda por navegador: quien presenta puede
 * recargar a media demo sin perder en qué punto iba. */
import { create } from 'zustand'

const leer = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const guardar = (k, v) => { try { localStorage.setItem(k, v) } catch { /* sin persistencia, no pasa nada */ } }

export const useDemo = create((set) => ({
  activo: leer('fh-demo') === '1',
  punto: Number(leer('fh-demo-punto')) || 0,
  /* Recién encendido se abre el primer punto. Al recargar no: quien estaba
   * explorando otra pantalla se queda en ella. */
  recien: false,
  poner: (activo) => {
    guardar('fh-demo', activo ? '1' : '0')
    guardar('fh-demo-punto', '0')
    set({ activo, punto: 0, recien: activo })
  },
  irA: (punto) => { guardar('fh-demo-punto', String(punto)); set({ punto }) },
}))

/* La pestaña de quien presenta enciende el modo demo en la que ve el médico. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'fh-demo') useDemo.setState({ activo: e.newValue === '1', punto: 0, recien: e.newValue === '1' })
  })
}
