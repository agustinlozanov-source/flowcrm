/* Cerrar una ventana al tocar el fondo, sin cerrarla al seleccionar texto.
 *
 * El navegador manda el «click» al ancestro común de donde se presionó y donde
 * se soltó el botón. Si alguien selecciona texto en un campo y suelta el ratón
 * fuera de la ventana, ese ancestro es el fondo: la ventana se cerraba y se
 * perdía lo escrito. Pasaba en todas las ventanas de FlowHub que se cierran
 * así.
 *
 * La regla: solo se cierra si el clic EMPEZÓ y TERMINÓ en el fondo.
 *
 *   <div className="fondo" {...alTocarFondo(cerrar)}> … </div>
 */
export function alTocarFondo(cerrar) {
  let empezoEnFondo = false
  return {
    onMouseDown: (e) => { empezoEnFondo = e.target === e.currentTarget },
    onClick: (e) => {
      if (empezoEnFondo && e.target === e.currentTarget) cerrar()
      empezoEnFondo = false
    },
  }
}
