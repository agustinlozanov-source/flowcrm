/* Cerrar una tarea de Prospección desde Actividad: cómo te fue.
 *
 * Cada respuesta hace lo que alguien tendría que acordarse de hacer a mano:
 * marcar que respondió (y con eso moverlo de etapa), dejar el siguiente
 * intento o descartarlo. La que no se hace a mano es justo la que se olvida.
 */
import { useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import toast from 'react-hot-toast'
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { completarActividad, crearActividad } from '@/hooks/useActividades'
import { enDiasHabiles } from '@/lib/tareasProspeccion'
import { cambiarEstado } from './EstadoInvitacion'
import { cerrarTareas } from './tareas'

const aInput = (d) => {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/* `siguiente`: a cuántos días hábiles se propone el próximo intento; null si
   no hace falta uno. `respondio`: si cuenta como respuesta a la invitación. */
const POR_TIPO = {
  llamada: [
    { id: 'agendo', texto: 'Agendó su demo', respondio: true, siguiente: null },
    { id: 'hablamos', texto: 'Hablamos; falta que agende', respondio: true, siguiente: 2 },
    { id: 'no_contesto', texto: 'No contestó', respondio: false, siguiente: 1 },
    { id: 'no_interesa', texto: 'No le interesa', respondio: true, siguiente: null },
  ],
  whatsapp: [
    { id: 'mandado', texto: 'Ya le escribí', respondio: false, siguiente: null },
    { id: 'contesto', texto: 'Me contestó', respondio: true, siguiente: 1 },
    { id: 'no_interesa', texto: 'No le interesa', respondio: true, siguiente: null },
  ],
}

export default function CerrarTareaProspecto({ orgId, a, p, inv, quien, descartar, onCerrar }) {
  const opciones = POR_TIPO[a.tipo] || POR_TIPO.llamada
  const [eleccion, setEleccion] = useState(null)
  const [nota, setNota] = useState('')
  const [tipoSig, setTipoSig] = useState('llamada')
  const [cuandoSig, setCuandoSig] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [agendar, setAgendar] = useState(false)
  const o = opciones.find(x => x.id === eleccion)

  const elegir = (x) => {
    setEleccion(x.id)
    if (x.siguiente) setCuandoSig(aInput(enDiasHabiles(x.siguiente)))
    setTipoSig(x.id === 'contesto' ? 'whatsapp' : 'llamada')
  }

  const guardar = async () => {
    if (!o) return
    setGuardando(true)
    try {
      await completarActividad(orgId, a.leadId, a.id, { resumen: [o.texto, nota.trim()].filter(Boolean).join('. ') })
      // Lo mismo que marcar «Ya llamé» o «Toca seguimiento» en la invitación.
      if (inv?.id) {
        const campo = a.tipo === 'whatsapp' ? (a.motivo === 'seguimiento' ? 'seguimientoEn' : null) : 'llamadaEn'
        if (campo && !inv[campo]) await updateDoc(doc(db, 'organizations', orgId, 'invitaciones', inv.id), { [campo]: serverTimestamp() })
        if (o.respondio && !inv.respondio && p) await cambiarEstado({ orgId, uid: quien.uid, inv, prospecto: p, estado: 'respondio' })
      }
      if (o.id === 'no_interesa') {
        await descartar(a.leadId, { category: 'no_interest', notes: nota.trim() || `${o.texto} (${a.tipo === 'whatsapp' ? 'por WhatsApp' : 'en la llamada'})` })
        if (p?.id) await updateDoc(doc(db, 'organizations', orgId, 'prospectos', p.id), { revision: 'descartado', motivo: 'No le interesa', actualizadoEn: serverTimestamp() })
        if (inv?.id) await cerrarTareas(orgId, inv.id, ['seguimiento', 'llamada', 'interes'], { cerradaPor: 'descartado' })
      }
      if (o.siguiente && cuandoSig) {
        await crearActividad(orgId, a.leadId, {
          leadNombre: a.leadNombre, pipelineId: a.pipelineId, tipo: tipoSig, estado: 'pendiente',
          dueAt: new Date(cuandoSig), resumen: o.id === 'no_contesto' ? 'Volver a llamarle: no contestó' : 'Seguimiento para que agende su demo',
          ownerUid: a.ownerUid, ownerNombre: a.ownerNombre, prospectoId: a.prospectoId, invitacionId: a.invitacionId || null,
        }, quien)
      }
      if (o.id === 'agendo' && inv?.id) { setAgendar(true); setGuardando(false); return }
      toast.success(o.siguiente ? 'Hecha, y queda la siguiente' : 'Hecha')
      onCerrar()
    } catch (e) {
      console.error('[actividad] prospección:', e)
      toast.error(e.message || 'No se pudo guardar')
      setGuardando(false)
    }
  }

  if (agendar) {
    const enlace = `${window.location.origin}/invitacion/${orgId}/${inv.id}`
    return (
      <div className="pv2-dialog">
        <div className="pv2-dialog__backdrop" onClick={onCerrar} />
        <div className="pv2-dialog__box" style={{ maxWidth: 440 }}>
          <h2 className="pv2-dialog__title">Falta apartar su horario</h2>
          <p className="pv2-hint" style={{ marginTop: 0 }}>
            Ábrela, toca «Agendar mi demo» y elige el horario que acordaron con su correo. Así le llega
            la confirmación con el enlace de la videollamada, queda en Reuniones y en Google Calendar,
            y se cierran sus tareas pendientes.
          </p>
          <div className="pv2-dialog__actions">
            <button type="button" className="pv2-btn" onClick={onCerrar}>Después</button>
            <a className="pv2-btn pv2-btn--primary" href={enlace} target="_blank" rel="noreferrer" onClick={onCerrar}>
              <ExternalLink size={13} /> Abrir su invitación
            </a>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="pv2-dialog">
      <div className="pv2-dialog__backdrop" onClick={onCerrar} />
      <div className="pv2-dialog__box" style={{ maxWidth: 440 }}>
        <h2 className="pv2-dialog__title">¿Cómo te fue?</h2>
        <p className="pv2-dialog__hint">{a.tipo === 'whatsapp' ? 'WhatsApp' : 'Llamada'} · {a.leadNombre || 'Sin nombre'}</p>

        <div style={{ display: 'grid', gap: 6 }}>
          {opciones.map(x => (
            <label key={x.id} className="pv2-check">
              <input type="radio" name="resultado" checked={eleccion === x.id} onChange={() => elegir(x)} />
              <span>{x.texto}</span>
            </label>
          ))}
        </div>

        {o && (
          <>
            <div>
              <label className="pv2-input-label">{o.id === 'no_interesa' ? 'Qué dijo (queda en su descarte)' : 'Algo que valga la pena recordar'}</label>
              <textarea className="pv2-input" rows={2} value={nota} onChange={e => setNota(e.target.value)} style={{ resize: 'vertical' }}
                placeholder={o.id === 'no_contesto' ? 'Contestó la asistente: que llame después de las 2' : ''} />
            </div>
            {o.siguiente && (
              <div className="pv2-compromiso">
                <label className="pv2-input-label">El siguiente intento</label>
                <select className="pv2-input" value={tipoSig} onChange={e => setTipoSig(e.target.value)}>
                  <option value="llamada">Llamada</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
                <input className="pv2-input" type="datetime-local" value={cuandoSig} onChange={e => setCuandoSig(e.target.value)} />
                <p className="pv2-hint">Aparece en Actividad a nombre de {a.ownerNombre || 'quien la tenía'}.</p>
              </div>
            )}
            {o.id === 'no_interesa' && <p className="pv2-hint">Se descarta su lead como «Sin interés real» y su ficha queda como descartada. Se puede retomar.</p>}
          </>
        )}

        <div className="pv2-dialog__actions">
          <button type="button" className="pv2-btn" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="pv2-btn pv2-btn--primary" onClick={guardar} disabled={!o || guardando}>
            <Check size={13} /> {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}
