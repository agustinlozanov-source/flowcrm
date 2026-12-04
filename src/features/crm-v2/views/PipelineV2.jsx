import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  DndContext, DragOverlay, closestCorners,
  PointerSensor, useSensor, useSensors, useDraggable,
} from '@dnd-kit/core'
import toast from 'react-hot-toast'
import Topbar from '../components/Topbar'
import InsightsBar from '../components/InsightsBar'
import PipelineColumn from '../components/PipelineColumn'
import PipelineCard from '../components/PipelineCard'
import SidePanel from '../components/SidePanel'
import PeekPreview from '../components/PeekPreview'
import NewCardDialog from '../components/NewCardDialog'
import CompuertaDeOportunidad from '../components/CompuertaDeOportunidad'
import { OportunidadesSection, ContactoSection, CitasSection, DescartarSection, ActividadesSection } from '../components/LeadSections'
import LeadTimeline from '../components/LeadTimeline'
import NotasLead from '../components/NotasLead'
import { COLUMNS, columnMetrics, distribution } from '../boardData'
import { toCard, columnOf } from '../adapter'
import { coincide } from '../buscar'
import { usePipeline } from '@/hooks/usePipeline'
import EditPipelineModal from '@/components/pipeline/EditPipelineModal'
import { useAppointments } from '@/hooks/useAppointments'
import { useProducts } from '@/hooks/useProducts'
import { useAuthStore } from '@/store/authStore'
import { usePermissions } from '@/hooks/usePermissions'
import { useGoals } from '@/hooks/useGoals'
import { repararSiHaceFalta, totalesViejos } from '@/hooks/useOpportunities'
import clsx from 'clsx'
import { useNavigate } from 'react-router-dom'

/**
 * Pipeline rediseñado, con datos reales de Firestore.
 *
 * Las tres columnas no son un campo nuevo: se deducen de systemStage, que ya
 * se guarda hoy. Por eso esta vista convive con la vieja sin migrar nada.
 *
 * Los atajos (Space para peek, Esc para cerrar) viven acá y no en la tarjeta
 * porque dependen de cuál está hovereada, que es estado del board.
 */
export default function PipelineV2() {
  const { org, user } = useAuthStore()
  const { canSeeAllLeads, canReassignLeads } = usePermissions()
  const { currentGoal, currentQuarter, computedMetrics } = useGoals()
  const navigate = useNavigate()
  const {
    leads, systemLeads, todosLosLeads, members, loading, stages, allStages,
    pipelines, activePipelineId, setActivePipelineId,
    moveToHandoff, resolveHandoff, updateLead, createLead,
    updatePipeline, deletePipeline, createStage, updateStage, deleteStage,
  } = usePipeline()
  const { appointments } = useAppointments()
  const { products } = useProducts()

  /* Editar el pipeline se entra por el título de la barra de arriba.
   *
   * Ese título siempre fue un <button>, así que invitaba al clic, pero esta
   * vista nunca le pasó una acción: se veía clicable y no hacía nada. Y es
   * justo donde cualquiera lo busca —dice "Pipeline" y el nombre—, así que
   * ahí va. */
  const [editandoPipeline, setEditandoPipeline] = useState(false)

  /* Sin esto, un fallo a mitad del guardado dejaba el embudo a medias y el
   * error solo en la consola del navegador: la pantalla se quedaba callada y
   * quien guardó se iba creyendo que estaba hecho. */
  const guardarPipeline = async (datos) => {
    try {
      await guardarEmbudo(datos)
    } catch (e) {
      console.error('[embudo] no se pudo guardar:', e)
      toast.error(`No se pudo guardar: ${e.message}`)
      throw e
    }
  }

  const guardarEmbudo = async ({ name, purpose, descripcion, exigeOportunidad, stageEdits, deletedIds = [] }) => {
    await updatePipeline(activePipelineId, { name, purpose, descripcion: descripcion || '', exigeOportunidad: !!exigeOportunidad })
    for (let i = 0; i < stageEdits.length; i++) {
      const s = stageEdits[i]
      const datos = {
        name: s.name.trim(), color: s.color,
        scoreMin: s.scoreMin, scoreMax: s.scoreMax,
        fase: s.fase || 'calentamiento', order: i,
      }
      /* Las nacidas en el modal todavía no existen en la base: su id es uno
       * de mentira que solo sirvió para arrastrarlas y editarlas en pantalla.
       * Mandarlas por updateStage creaba un documento con ese id falso, o
       * fallaba, según el día. */
      if (s.nueva) await createStage({ ...datos, pipelineId: activePipelineId })
      else await updateStage(s.id, datos)
    }
    for (const id of deletedIds) await deleteStage(id)
    toast.success(`Embudo actualizado · ${stageEdits.length} etapas`)
  }

  const [view, setView] = useState('kanban')
  const [insightsOpen, setInsightsOpen] = useState(true)
  const [filters, setFilters] = useState({})
  /* Buscador y filtro de etapa, uno por columna. Son independientes entre sí:
   * buscar en calentamiento no tiene por qué esconder nada en cierre. */
  const [porColumna, setPorColumna] = useState({})
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [peek, setPeek] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [creating, setCreating] = useState(false)
  /* Lo que hay que hacer en cuanto la oportunidad exista. Se guarda acá
   * porque la compuerta no sabe —ni tiene por qué— si el movimiento venía de
   * un arrastre o del selector del card. */
  const [compuerta, setCompuerta] = useState(null)
  // Contador y no booleano: hacer clic en el nombre otra vez tiene que volver
  // a abrir el editor aunque ya se haya cerrado.
  const [editandoContacto, setEditandoContacto] = useState(0)
  const [verFiltros, setVerFiltros] = useState(false)
  // Filtros reales del board. El botón de Filtros existía y no hacía nada.
  const [dueno, setDueno] = useState('todos')
  const [canal, setCanal] = useState('todos')
  const [soloConCita, setSoloConCita] = useState(false)
  const hovered = useRef(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  // Citas futuras agrupadas por lead: la tarjeta necesita saber si hay una
  // agendada para decir cuál es la próxima acción.
  const citasPorLead = useMemo(() => {
    const now = Date.now()
    return appointments.reduce((acc, a) => {
      const d = a.scheduledAt?.toDate?.() || null
      if (!d || d.getTime() < now) return acc
      ;(acc[a.leadId] ||= []).push(a)
      return acc
    }, {})
  }, [appointments])

  const board = useMemo(() => {
    const todos = [...leads, ...systemLeads]
      .filter(l => !l.discarded)
      // Sin el permiso de ver todo el equipo, cada quien ve lo suyo. Los que
      // no tienen dueño los ve cualquiera: todavía los atiende el agente.
      .filter(l => canSeeAllLeads || !l.assignedTo || l.assignedTo === user?.uid)
    const visibles = search.trim() ? todos.filter(l => coincide(l, search)) : todos

    const porFiltros = visibles.filter(l => {
      if (dueno === 'agente' && l.assignedTo) return false
      if (dueno !== 'todos' && dueno !== 'agente' && l.assignedTo !== dueno) return false
      if (canal !== 'todos' && (l.lastMessageChannel || l.source) !== canal) return false
      if (soloConCita && !(citasPorLead[l.id] || []).length) return false
      return true
    })

    const out = { calentamiento: [], handoff: [], cierre: [] }
    for (const lead of porFiltros) {
      out[columnOf(lead, allStages)].push(
        toCard(lead, { members, products, stages: allStages, citasDelLead: citasPorLead[lead.id] || [] }),
      )
    }
    // Dentro de cada columna, primero lo más maduro.
    for (const k of Object.keys(out)) out[k].sort((a, b) => b.score - a.score)
    return out
  }, [leads, systemLeads, members, products, citasPorLead, search, canSeeAllLeads, user?.uid,
      dueno, canal, soloConCita])

  const flat = useMemo(() => COLUMNS.flatMap(c => board[c.id]), [board])

  /* Reparación de totales viejos.
   *
   * Los totales están copiados en el lead, así que cambiar la fórmula no
   * actualiza lo ya escrito: el board mostraba Potencial con plata que ya se
   * había cerrado. Se corrigen de a pocos para no disparar cien escrituras de
   * golpe, y como después quedan bien, esto deja de hacer nada solo.
   */
  useEffect(() => {
    if (!org?.id) return
    const viejos = [...leads, ...systemLeads].filter(totalesViejos).slice(0, 10)
    viejos.forEach(l => repararSiHaceFalta(org.id, l.id).catch(() => {}))
  }, [org?.id, leads, systemLeads])

  // Solo métricas que se pueden calcular de verdad. Las del briefing que
  // dependen de histórico (conversión, tiempo de cierre) llegan cuando exista
  // ese histórico — ver BACKEND-CHANGES-NEEDED.md.
  const insights = useMemo(() => {
    const activas = board.calentamiento.length + board.handoff.length
    const money = n => `$${Math.round(n).toLocaleString('es-MX')}`

    /* Ganado sale de las oportunidades cerradas, no del producto del lead.
     *
     * Antes exigía que el lead tuviera fecha de cierre, y esa fecha solo la
     * escribe el camino viejo de cerrar venta: ganar oportunidades desde la
     * ficha dejaba el número en cero para siempre. Tampoco se declara una
     * ventana de 30 días, porque la fecha de cada cierre vive en la
     * oportunidad y acá solo llegan los totales del lead. */
    const todos = [...leads, ...systemLeads].filter(l => !l.discarded)
    const ganado = todos.reduce((s, l) => s + (l.opportunityStats?.valueWon || 0), 0)

    const lista = [
      { label: 'Activas', value: String(activas), ancho: 'chico',
        ayuda: 'Tarjetas en calentamiento y handoff' },
      { label: 'En cierre', value: String(board.cierre.length), ancho: 'chico',
        ayuda: 'Tarjetas con al menos una venta hecha' },
      { label: 'Real', value: money(flat.reduce((s, c) => s + (c.amount || 0), 0)),
        ayuda: 'Las oportunidades de entrada que siguen abiertas: la consulta, la valoración' },
      { label: 'Potencial', value: money(flat.reduce((s, c) => s + (c.potential || 0), 0)), color: 'purple',
        ayuda: 'Lo que se abrió a partir del problema que contó el lead y todavía no se cerró' },
      { label: 'Ganado', value: money(ganado), color: 'green',
        accion: 'objetivos', ayuda: 'Ver los objetivos del trimestre' },
    ]

    // La meta del trimestre cierra la fila: es contra lo que se mide todo lo
    // anterior, y arriba no entraba sin amontonar la barra.
    const m = currentGoal ? computedMetrics(currentGoal) : null
    if (m?.target > 0) {
      lista.push({
        label: `Meta ${currentQuarter}${currentGoal.theme ? ` · ${currentGoal.theme}` : ''}`,
        value: `${money(m.achieved)} / ${money(m.target)}`,
        progreso: m.progressPct,
        accion: 'objetivos',
        ayuda: 'Ver y editar los objetivos del trimestre',
      })
    }
    return lista
  }, [board, flat, leads, systemLeads, currentGoal, currentQuarter, computedMetrics])

  // Los pipelines de Firestore no guardan color; la sidebar sí lo necesita
  // para el punto de cada uno, así que se asigna por posición.
  const COLORES = ['#1AAB99', '#F79009', '#9E77ED', '#2E90FA', '#F04438']
  const pipelinesSidebar = useMemo(
    () => pipelines.map((p, i) => ({ id: p.id, name: p.name, color: p.color || COLORES[i % COLORES.length] })),
    [pipelines],
  )

  const topbarStats = useMemo(() => ([
    { label: 'Tarjetas', value: String(flat.length) },
    { label: 'Handoff', value: String(board.handoff.length) },
  ]), [flat, board])

  /* Qué movimientos tienen sentido.
   *
   * Una venta cerrada no se arrastra: sacarla de Cierre la descerraría y
   * descuadraría las estadísticas del equipo. Se reabre desde la ficha, que
   * pregunta y deja rastro.
   *
   * Calentamiento → Cierre tampoco: pasar directo a oportunidad saltea la
   * llamada, que es justamente lo que Handoff representa. */
  const puedeMover = useCallback((card, destino) => {
    const origen = columnOf(card._lead, allStages)
    if (origen === destino) return false
    if (card._lead.systemStage === 'closed') return false
    if (origen === 'calentamiento' && destino === 'cierre') return false
    return true
  }, [])

  const handleCreate = useCallback(async ({ name, phone, value }) => {
    try {
      // Sin etapa el lead no aparecería en ninguna columna, así que entra en
      // la primera del pipeline activo.
      await createLead({ name, phone, value, source: 'manual', stageId: stages[0]?.id || null })
      toast.success(`${name} entró al pipeline`)
    } catch {
      toast.error('No se pudo crear la tarjeta')
    }
  }, [createLead, stages])

  const handleDragEnd = useCallback(async ({ active, over }) => {
    setDragging(null)
    if (!over) return
    const card = flat.find(c => c.id === active.id)
    const destino = over.id
    if (!card) return
    if (!puedeMover(card, destino)) {
      // Callarse acá deja al usuario pensando que la app falló.
      const origen = columnOf(card._lead, allStages)
      if (origen === destino) return
      if (card._lead.systemStage === 'closed') {
        toast.error('Una venta cerrada se reabre desde la ficha, no arrastrando')
      } else {
        toast.error('De Calentamiento se pasa por Handoff: ahí es donde alguien llama')
      }
      return
    }

    try {
      if (destino === 'handoff') {
        if (faltaOportunidad(card._lead)) {
          setCompuerta({
            lead: card._lead,
            nombre: card.name,
            fase: 'handoff',
            seguir: async () => {
              await moveToHandoff(card.id)
              toast.success(`${card.name} pasó a Handoff`)
            },
          })
          return
        }
        await moveToHandoff(card.id)
        toast.success(`${card.name} pasó a Handoff`)
      } else if (destino === 'cierre') {
        // Hubo llamada pero todavía no hay fecha de pago: eso es exactamente
        // una oportunidad abierta. La fecha se carga después en la ficha.
        const cerrar = async () => {
          await resolveHandoff(card.id, 'open_opportunity')
          toast.success(`${card.name} pasó a Cierre — falta fecha de pago`)
        }
        if (faltaOportunidad(card._lead)) {
          setCompuerta({ lead: card._lead, nombre: card.name, fase: 'cierre', seguir: cerrar })
          return
        }
        await cerrar()
      } else {
        // Volver a calentamiento. moveToHandoff había borrado la etapa, así
        // que hay que devolverle una o el lead queda sin columna.
        await updateLead(card.id, { systemStage: null, stageId: card._lead.stageId || stages[0]?.id || null })
        toast.success(`${card.name} volvió a Calentamiento`)
      }
    } catch {
      toast.error('No se pudo mover la tarjeta')
    }
  }, [flat, puedeMover, moveToHandoff, resolveHandoff, updateLead, stages])

  useEffect(() => {
    const onKey = e => {
      const typing = ['INPUT', 'TEXTAREA'].includes(e.target.tagName)
      if (typing) return

      if (e.code === 'Space' && hovered.current && !selected) {
        e.preventDefault()
        setPeek(hovered.current)
      }
      if (e.key === 'Escape') { setPeek(null); setSelected(null) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  /* Cambiar de etapa desde el card.
   *
   * Sacarlo de una etapa del sistema -handoff, cierre- y mandarlo a una
   * configurable lo regresa a calentamiento, que es lo que significa. Por eso
   * se limpia systemStage: si no, el card diría una etapa y viviría en otra
   * columna. */
  /* Sin oportunidad no se entra a Seguimiento. No es un trámite: si no hay
   * oportunidad, no hay a qué darle seguimiento, y preguntarlo al cerrar es
   * tarde porque ahí ya nadie se acuerda de qué se trataba. */
  const faltaOportunidad = (lead) => {
    /* Apagada por omisión. Encenderla le cambia el día a un equipo que venía
     * trabajando sin oportunidades, así que es decisión de cada embudo y se
     * enciende cuando su catálogo está cargado. */
    if (!pipelines.find(p => p.id === activePipelineId)?.exigeOportunidad) return false
    return !(lead?.opportunityStats?.total > 0)
  }

  const cambiarEtapa = async (deal, stageId) => {
    if (!stageId || stageId === deal.etapa?.id) return
    const destino = stages.find(s => s.id === stageId)

    const mover = async () => {
      try {
        await updateLead(deal.id, { stageId, systemStage: null })
        toast.success(`${deal.name} → ${destino?.name || 'otra etapa'}`)
      } catch {
        toast.error('No se pudo cambiar la etapa')
      }
    }

    if ((destino?.fase === 'handoff' || destino?.fase === 'cierre') && faltaOportunidad(deal._lead)) {
      setCompuerta({ lead: deal._lead, nombre: deal.name, fase: destino.fase, seguir: mover })
      return
    }
    await mover()
  }

  const step = dir => setPeek(cur => {
    const i = flat.findIndex(d => d.id === cur?.id)
    if (i < 0) return cur
    return flat[Math.min(flat.length - 1, Math.max(0, i + dir))] || cur
  })

  return (
    <>
      <Topbar
        breadcrumb="Pipeline"
        title={pipelines.find(p => p.id === activePipelineId)?.name || org?.name || 'Pipeline'}
        onTitleClick={activePipelineId ? () => setEditandoPipeline(true) : undefined}
        stats={topbarStats}
        activeView={view} onViewChange={setView}
        filterCount={
          Object.values(filters).filter(Boolean).length
          + (dueno !== 'todos' ? 1 : 0) + (canal !== 'todos' ? 1 : 0) + (soloConCita ? 1 : 0)
        }
        onFilters={() => setVerFiltros(v => !v)} onSearch={setSearch} searchValue={search}
        primaryLabel="Nueva tarjeta" onPrimary={() => setCreating(true)}
      />

      {verFiltros && (
        <div className="pv2-filtros">
          <label className="pv2-filtro">
            <span>Dueño</span>
            <select className="pv2-input" value={dueno} onChange={e => setDueno(e.target.value)}>
              <option value="todos">Cualquiera</option>
              <option value="agente">Sin asignar — los atiende el agente</option>
              {members.map(m => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            </select>
          </label>
          <label className="pv2-filtro">
            <span>Canal</span>
            <select className="pv2-input" value={canal} onChange={e => setCanal(e.target.value)}>
              <option value="todos">Todos</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="messenger">Messenger</option>
              <option value="manual">Carga manual</option>
            </select>
          </label>
          <label className="pv2-filtro pv2-filtro--check">
            <input type="checkbox" checked={soloConCita} onChange={e => setSoloConCita(e.target.checked)} />
            <span>Solo con cita agendada</span>
          </label>
          {(dueno !== 'todos' || canal !== 'todos' || soloConCita) && (
            <button className="pv2-btn" onClick={() => { setDueno('todos'); setCanal('todos'); setSoloConCita(false) }}>
              Quitar filtros
            </button>
          )}
        </div>
      )}

      {/* Cambiar de pipeline. Como en el board anterior, solo aparece si hay
          más de uno: con uno solo es una fila que no decide nada. */}
      {pipelinesSidebar.length > 1 && (
        <div className="pv2-pipeline-switch">
          {pipelinesSidebar.map(p => (
            <button
              key={p.id}
              className={clsx('pv2-chip-btn', activePipelineId === p.id && 'pv2-chip-btn--active')}
              onClick={() => setActivePipelineId(p.id)}
            >
              <span className="pv2-pipeline-dot" style={{ background: p.color }} />
              {p.name}
            </button>
          ))}
        </div>
      )}

      <InsightsBar
        metrics={insights}
        onDrillDown={m => { if (m.accion === 'objetivos') navigate('/goals') }}
        collapsed={!insightsOpen}
        onToggle={() => setInsightsOpen(v => !v)}
      />

      <div className="pv2-content">
        {loading ? (
          <div className="pv2-placeholder"><strong>Cargando el pipeline…</strong></div>
        ) : view !== 'kanban' ? (
          <div className="pv2-placeholder">
            <strong>Vista {view === 'tabla' ? 'Tabla' : 'Forecast'}</strong>
            Llega en una fase posterior. Por ahora, Kanban.
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={({ active }) => setDragging(flat.find(c => c.id === active.id) || null)}
            onDragCancel={() => setDragging(null)}
            onDragEnd={handleDragEnd}
          >
          <div className="pv2-board">
            {COLUMNS.map(col => {
              const all = board[col.id]
              const active = filters[col.id]
              const { q = '', etapa: etapaFiltro = null } = porColumna[col.id] || {}

              /* Las etapas que de verdad viven en esta fase, con cuántos hay
               * en cada una. Solo las que tienen a alguien: una etapa vacía
               * en la cabecera ocupa lugar y no dice nada. */
              const etapasDeLaFase = stages
                .filter(e => (e.fase || 'calentamiento') === col.id)
                .map(e => ({ ...e, cuantos: all.filter(c => c.etapa?.id === e.id).length }))
                .filter(e => e.cuantos > 0)

              const cards = all
                .filter(c => !active || c.maturity === active)
                .filter(c => !etapaFiltro || c.etapa?.id === etapaFiltro)
                .filter(c => !q.trim() || coincide(c._lead, q))

              return (
                <PipelineColumn
                  key={col.id}
                  variant={col.variant}
                  name={col.name}
                  accent={col.accent}
                  busqueda={q}
                  onBusqueda={valor => setPorColumna(p => ({ ...p, [col.id]: { ...p[col.id], q: valor } }))}
                  etapas={etapasDeLaFase}
                  etapaFiltro={etapaFiltro}
                  onEtapaFiltro={id => setPorColumna(p => ({ ...p, [col.id]: { ...p[col.id], etapa: id } }))}
                  totalSinFiltrar={all.length}
                  metrics={columnMetrics(cards)}
                  distribution={col.id === 'calentamiento' ? distribution(all) : undefined}
                  activeFilter={active}
                  onFilterChange={level => setFilters(f => ({ ...f, [col.id]: level }))}
                  isEmpty={cards.length === 0}
                  emptyLabel={(q.trim() || etapaFiltro)
                    ? 'Nada coincide con el filtro'
                    : (active ? 'Ninguna tarjeta en este nivel' : 'Sin tarjetas en esta columna')}
                  droppableId={col.id}
                  canDrop={!dragging || puedeMover(dragging, col.id)}
                  onAdd={col.id === 'calentamiento' ? () => setCreating(true) : undefined}
                >
                  {cards.map(deal => (
                    <DraggableCard
                      key={deal.id}
                      deal={deal}
                      selected={selected?.id === deal.id}
                      onHover={h => { hovered.current = h ? deal : (hovered.current?.id === deal.id ? null : hovered.current) }}
                      onOpen={() => { setPeek(null); setSelected(deal) }}
                      onWhatsApp={deal.hasConversation ? () => navigate(`/inbox?lead=${deal.id}`) : undefined}
                      onCall={deal.phone ? () => { window.location.href = `tel:${deal.phone}` } : undefined}
                      etapas={stages}
                      onEtapa={id => cambiarEtapa(deal, id)}
                    />
                  ))}
                </PipelineColumn>
              )
            })}
          </div>

          <DragOverlay>
            {dragging && (
              <div className="pv2-drag-overlay">
                <PipelineCard deal={dragging} onOpen={() => {}} />
              </div>
            )}
          </DragOverlay>
          </DndContext>
        )}
      </div>

      <SidePanel
        onTitleClick={() => setEditandoContacto(n => n + 1)}
        asignables={members}
        onAssign={canReassignLeads && selected
          ? (uid) => updateLead(selected.id, { assignedTo: uid, assignedAt: new Date() })
          : undefined}
        extraResumen={selected && (
          <>
            <CitasSection leadId={selected.id} onEditar={id => navigate(`/meetings?editar=${id}`)} />
            <OportunidadesSection leadId={selected.id} products={products} />
            <ContactoSection
              key={`contacto-${editandoContacto}`}
              lead={selected._lead}
              autoEdit={editandoContacto > 0}
              onSave={datos => updateLead(selected.id, datos)}
            />
            <DescartarSection leadId={selected.id} onDescartado={() => setSelected(null)} />
          </>
        )}
        tabContent={selected ? {
          timeline: (
            <>
              <ActividadesSection
                leadId={selected.id}
                leadNombre={selected.name || ''}
                pipelineId={selected._lead?.pipelineId || null}
              />
              <LeadTimeline leadId={selected.id} />
            </>
          ),
          notas: <NotasLead lead={selected._lead} onSave={notes => updateLead(selected.id, { notes })} />,
          archivos: <p className="pv2-empty-tab">Los archivos del lead todavía no se guardan acá. Los que manda el agente quedan en la conversación.</p>,
        } : undefined}
        onAction={id => {
          if (!selected) return
          /* Igual que el botón de la tarjeta: sin conversación no hay a dónde
           * llevarlo, y mandar a la bandeja para no abrir nada parecía roto. */
          if (id === 'whatsapp') {
            if (!selected.hasConversation) return toast('Todavía no hay conversación con este contacto')
            return navigate(`/inbox?lead=${selected.id}`)
          }
          if (id === 'call' && selected.phone) return (window.location.href = `tel:${selected.phone}`)
          if (id === 'email' && selected.email) return (window.location.href = `mailto:${selected.email}`)
          if (id === 'calendar') return navigate(`/meetings?lead=${selected.id}&nueva=1`)
          toast.error('Ese contacto no tiene ese dato cargado todavía')
        }}
        deal={selected ? {
          ...selected,
          assignedTo: selected._lead?.assignedTo || '',
          stageName: COLUMNS.find(c => board[c.id].some(d => d.id === selected.id))?.name,
          nextActionLabel: selected.nextAction?.text,
        } : null}
        open={!!selected}
        onClose={() => setSelected(null)}
        onPrev={() => {
          const i = flat.findIndex(d => d.id === selected?.id)
          if (i > 0) setSelected(flat[i - 1])
        }}
        onNext={() => {
          const i = flat.findIndex(d => d.id === selected?.id)
          if (i >= 0 && i < flat.length - 1) setSelected(flat[i + 1])
        }}
      />

      {compuerta && (
        <CompuertaDeOportunidad
          lead={{ ...compuerta.lead, name: compuerta.nombre }}
          fase={compuerta.fase}
          products={products}
          onCancelar={() => setCompuerta(null)}
          onListo={async () => { const f = compuerta.seguir; setCompuerta(null); await f() }}
        />
      )}

      {creating && (
        <NewCardDialog
          onClose={() => setCreating(false)}
          onCreate={handleCreate}
          contactos={todosLosLeads}
          onAbrir={lead => {
            const card = flat.find(d => d.id === lead.id)
            if (card) { setPeek(null); setSelected(card); return }
            /* Está en otro embudo, o descartado: no hay tarjeta a la vista. */
            toast(`${lead.name} ya existe, pero no en este embudo`)
          }}
        />
      )}

      {editandoPipeline && activePipelineId && (
        <EditPipelineModal
          mode="edit"
          pipeline={pipelines.find(p => p.id === activePipelineId)}
          stages={stages}
          onSave={guardarPipeline}
          onDelete={async () => {
            await deletePipeline(activePipelineId)
            setActivePipelineId(pipelines.find(p => p.id !== activePipelineId)?.id || null)
            setEditandoPipeline(false)
            toast.success('Pipeline eliminado')
          }}
          onClose={() => setEditandoPipeline(false)}
        />
      )}

      <PeekPreview
        deal={peek}
        open={!!peek}
        onClose={() => setPeek(null)}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
      />
    </>
  )
}

/* La tarjeta arrastrable envuelve a PipelineCard en vez de modificarla: así
 * la tarjeta sigue sirviendo fuera de un DndContext, como en la página de
 * componentes. */
function DraggableCard({ deal, selected, onHover, onOpen, onWhatsApp, onCall, etapas, onEtapa }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: deal.id })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-guia={`tarjeta-${deal.id}`}
      className={isDragging ? 'pv2-card--dragging' : undefined}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <PipelineCard
        deal={deal}
        selected={selected}
        onOpen={onOpen}
        onWhatsApp={onWhatsApp}
        onCall={onCall}
        etapas={etapas}
        onEtapa={onEtapa}
      />
    </div>
  )
}
