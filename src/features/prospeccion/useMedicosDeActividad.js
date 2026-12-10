/* El médico y su invitación detrás de cada tarea de Prospección en Actividad:
 * a qué número marcarle, qué hizo en su invitación y con qué guion llamarle.
 *
 * Se escucha documento por documento, solo los de las tareas que están en
 * pantalla. Suscribirse a toda la base de prospección para pintar unas cuantas
 * filas sería leer miles de fichas en cada visita. */
import { useEffect, useMemo, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'

export function useMedicosDeActividad(orgId, actividades = []) {
  const clave = useMemo(() => {
    const pares = new Set(actividades.filter(a => a.prospectoId).map(a => `${a.prospectoId}|${a.invitacionId || ''}`))
    return [...pares].sort().join(',')
  }, [actividades])
  const [datos, setDatos] = useState({})

  useEffect(() => {
    if (!orgId || !clave) { setDatos({}); return }
    const poner = (id, campo, valor) => setDatos(d => ({ ...d, [id]: { ...d[id], [campo]: valor } }))
    const bajas = clave.split(',').flatMap(par => {
      const [pid, invId] = par.split('|')
      const out = [onSnapshot(doc(db, 'organizations', orgId, 'prospectos', pid), s => poner(pid, 'p', s.exists() ? { id: s.id, ...s.data() } : null), () => {})]
      if (invId) out.push(onSnapshot(doc(db, 'organizations', orgId, 'invitaciones', invId), s => poner(pid, `inv_${invId}`, s.exists() ? { id: s.id, ...s.data() } : null), () => {}))
      return out
    })
    return () => bajas.forEach(b => b())
  }, [orgId, clave])

  /** { p, inv } de una actividad, o null si no viene de Prospección. */
  return (a) => (a?.prospectoId ? { p: datos[a.prospectoId]?.p || null, inv: datos[a.prospectoId]?.[`inv_${a.invitacionId}`] || null } : null)
}
