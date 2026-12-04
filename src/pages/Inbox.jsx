import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  collection, onSnapshot, query, orderBy,
  doc, updateDoc, serverTimestamp, limit, getDocs, getDoc
} from 'firebase/firestore'
import { db, storage } from '@/lib/firebase'
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage'
import { useAuthStore } from '@/store/authStore'
import { format, isToday, isYesterday } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import clsx from 'clsx'
import { MessageCircle, Facebook, Instagram, MousePointerClick, Globe, MessageSquare, Zap, User, Paperclip, Sparkles, CalendarDays, X, Pause, Play, Upload } from 'lucide-react'

const CHANNEL_CONFIG = {
  whatsapp:          { label: 'WhatsApp',  icon: MessageCircle, color: '#25D366', bg: '#e8fdf0' },
  messenger:         { label: 'Messenger', icon: Facebook,      color: '#0084ff', bg: '#e8f4ff' },
  facebook:          { label: 'Facebook',  icon: Facebook,      color: '#1877f2', bg: '#eaf1ff' },
  facebook_messenger:{ label: 'Messenger', icon: Facebook,      color: '#0084ff', bg: '#e8f4ff' },
  instagram:         { label: 'Instagram', icon: Instagram,     color: '#e1306c', bg: '#fdeef3' },
  facebook_leads:    { label: 'Lead Ads',  icon: MousePointerClick, color: '#1877f2', bg: '#eaf1ff' },
  web:               { label: 'Web',       icon: Globe,         color: '#6366f1', bg: '#f0f0ff' },
}

const ROLE_CONFIG = {
  user: { label: 'Lead', align: 'left' },
  agent: { label: 'Tú', align: 'right' },
  bot: { label: 'IA', align: 'right' },
}

function formatMsgTime(ts) {
  if (!ts?.toDate) return ''
  const d = ts.toDate()
  if (isToday(d)) return format(d, 'HH:mm')
  if (isYesterday(d)) return 'Ayer'
  return format(d, 'd MMM', { locale: es })
}

/* Con la hora puesta: '2026-12-03' a secas se lee como medianoche UTC, que en
 * México todavía es el día anterior, y los mensajes de hoy salían como «Ayer». */
function etiquetaDeDia(fecha) {
  if (fecha === 'unknown') return 'Hoy'
  const d = new Date(`${fecha}T12:00:00`)
  if (isToday(d)) return 'Hoy'
  if (isYesterday(d)) return 'Ayer'
  return format(d, 'd MMM yyyy', { locale: es })
}

function ChannelBadge({ channel, size = 'sm' }) {
  const cfg = CHANNEL_CONFIG[channel] || CHANNEL_CONFIG.web
  const Icon = cfg.icon
  return (
    <span className={clsx('font-bold rounded-full flex items-center gap-1', size === 'sm' ? 'text-[10px] px-2 py-0.5' : 'text-[11px] px-2.5 py-1')}
      style={{ background: cfg.color, color: cfg.bg }}>
      <Icon size={size === 'sm' ? 10 : 12} /> {cfg.label}
    </span>
  )
}

// ── CONVERSATION VIEW ──
function ConversationView({ lead, orgId }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingAI, setLoadingAI] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [resources, setResources] = useState([])
  const [showResources, setShowResources] = useState(false)
  const [sendingResource, setSendingResource] = useState(null)
  const [pausando, setPausando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const fileRef = useRef(null)

  /* Adjuntar un archivo del disco. Se sube a Storage y se manda la URL: Zernio
   * necesita una dirección pública, no el archivo en sí. */
  const subirYEnviar = async (file) => {
    if (file.size > 25 * 1024 * 1024) {
      toast.error('El archivo supera los 25 MB')
      return
    }
    setSubiendo(true)
    try {
      const tipo = file.type.startsWith('image/') ? 'imagen'
        : file.type.startsWith('video/') ? 'video'
        : 'archivo'
      const ruta = `organizations/${orgId}/inbox/${lead.id}/${Date.now()}-${file.name}`
      const refArchivo = storageRef(storage, ruta)
      await uploadBytes(refArchivo, file)
      const url = await getDownloadURL(refArchivo)

      const res = await fetch('/.netlify/functions/send-resource', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId, leadId: lead.id, text: text.trim() || null,
          archivo: { name: file.name, url, type: tipo },
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar')
      setText('')
      setShowResources(false)
      toast.success(`${file.name} enviado`)
    } catch (e) {
      toast.error(e.message || 'No se pudo enviar el archivo')
    } finally {
      setSubiendo(false)
    }
  }

  const togglePausa = async () => {
    setPausando(true)
    try {
      await updateDoc(doc(db, 'organizations', orgId, 'leads', lead.id), {
        agentPaused: !lead.agentPaused,
      })
      toast.success(lead.agentPaused ? 'El agente vuelve a responder' : 'Agente pausado en esta conversación')
    } catch {
      toast.error('No se pudo cambiar')
    } finally {
      setPausando(false)
    }
  }

  // Los enlaces no se adjuntan: su URL va en el texto.
  useEffect(() => {
    if (!orgId) return
    getDocs(collection(db, 'organizations', orgId, 'agent_resources'))
      .then(snap => setResources(
        snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => r.type !== 'enlace')
      ))
      .catch(() => setResources([]))
  }, [orgId])

  const handleSendResource = async (resource) => {
    setSendingResource(resource.id)
    try {
      const res = await fetch('/.netlify/functions/send-resource', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, leadId: lead.id, resourceId: resource.id, text: text.trim() || null }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar')
      setText('')
      setShowResources(false)
      toast.success(`${resource.name} enviado`)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setSendingResource(null)
    }
  }
  const bottomRef = useRef()
  const inputRef = useRef()

  const activeChannel = lead.lastMessageChannel || 'web'

  useEffect(() => {
    if (!lead?.id) return
    const q = query(
      collection(db, 'organizations', orgId, 'leads', lead.id, 'conversations'),
      orderBy('createdAt', 'asc'),
      limit(100)
    )
    const unsub = onSnapshot(q, snap => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    })

    /* Abrir ya no marca como atendido. Leer no es responder, y limpiar acá
       borraba el aviso de la tarjeta con solo asomarse al chat: el tablero
       quedaba impecable mientras el lead seguía esperando. Se limpia al
       enviar, en handleSend. */

    return () => unsub()
  }, [lead?.id, orgId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    const msg = text.trim()
    setText('')
    try {
      await fetch('/.netlify/functions/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, leadId: lead.id, text: msg, channel: activeChannel }),
      })
    } catch {
      toast.error('Error al enviar')
      setText(msg)
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  // La última palabra es del lead → el agente nunca contestó (o falló).
  const lastMsg = messages[messages.length - 1]
  const sinResponder = lastMsg?.role === 'user'

  const handleAgentRetry = async () => {
    if (retrying) return
    setRetrying(true)
    try {
      const res = await fetch('/.netlify/functions/agent-retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, leadId: lead.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo responder')
      toast.success('El agente respondió')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setRetrying(false)
    }
  }

  const handleAISuggest = async () => {
    if (messages.length === 0) return
    setLoadingAI(true)
    try {
      const lastUserMsg = [...messages].reverse().find(m => m.role === 'user')?.text || ''
      const res = await fetch('/.netlify/functions/gen-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          news: { title: `Responder a: ${lastUserMsg}`, summary: `Lead: ${lead.name}`, viralAngle: '' },
          networks: [],
          agentConfig: { personality: 'amigable' },
          mode: 'reply',
        }),
      })
    } catch { }

    // Simulated AI suggest for now
    const suggestions = [
      `Hola ${lead.name}, gracias por escribirnos. ¿En qué te podemos ayudar hoy?`,
      `${lead.name}, con gusto te ayudo. ¿Tienes unos minutos para una llamada rápida?`,
      `Entendido ${lead.name}. Te confirmo que podemos ayudarte con eso. ¿Cuándo sería buen momento para hablar?`,
    ]
    setText(suggestions[Math.floor(Math.random() * suggestions.length)])
    setLoadingAI(false)
    inputRef.current?.focus()
  }

  const groupedMessages = messages.reduce((groups, msg) => {
    const ts = msg.createdAt?.toDate?.()
    const dateKey = ts ? format(ts, 'yyyy-MM-dd') : 'unknown'
    if (!groups[dateKey]) groups[dateKey] = []
    groups[dateKey].push(msg)
    return groups
  }, {})

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* Chat header */}
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-black/[0.08] flex-shrink-0 bg-surface">
        <div className="w-9 h-9 rounded-full bg-surface-2 border border-black/[0.08] flex items-center justify-center font-display font-bold text-sm text-primary flex-shrink-0">
          {lead.name?.charAt(0)?.toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display font-bold text-[13.5px] text-primary truncate">{lead.name}</div>
          <div className="flex items-center gap-2 mt-0.5">
            <ChannelBadge channel={activeChannel} />
            {lead.phone && <span className="text-[10px] text-tertiary">{lead.phone}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          {/* Pausar al agente en esta conversación. Mientras está pausado el
              webhook no responde y la persona puede escribir a mano. */}
          <button
            data-guia="pausar-agente"
            onClick={togglePausa}
            disabled={pausando}
            title={lead.agentPaused ? 'El agente no está respondiendo acá' : 'Pausar al agente en esta conversación'}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all disabled:opacity-40',
              lead.agentPaused
                ? 'border-amber-300 bg-amber-50 text-amber-600'
                : 'border-black/[0.1] text-secondary hover:border-amber-300 hover:text-amber-600'
            )}
          >
            {lead.agentPaused ? <Play size={13} /> : <Pause size={13} />}
            {lead.agentPaused ? 'Reanudar agente' : 'Pausar agente'}
          </button>
          <button
            onClick={handleAISuggest}
            disabled={loadingAI || messages.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border border-black/[0.1] text-secondary hover:border-accent-purple hover:text-accent-purple transition-all disabled:opacity-40"
          >
            {loadingAI ? <div className="w-3 h-3 border border-current/30 border-t-current rounded-full animate-spin" /> : <Zap size={13} />}
            Sugerir respuesta IA
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-1">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-black/[0.08] flex items-center justify-center text-secondary mb-2">
              {(() => { const Icon = CHANNEL_CONFIG[activeChannel]?.icon || Globe; return <Icon size={32} /> })()}
            </div>
            <p className="text-sm text-secondary">Sin mensajes aún</p>
            <p className="text-xs text-tertiary">Cuando el lead escriba, aparecerá aquí en tiempo real</p>
          </div>
        ) : (
          Object.entries(groupedMessages).map(([date, msgs]) => (
            <div key={date}>
              {/* Date separator */}
              <div className="flex items-center gap-3 my-3">
                <div className="flex-1 h-px bg-black/[0.06]" />
                <span className="text-[10px] font-semibold text-tertiary">
                  {etiquetaDeDia(date)}
                </span>
                <div className="flex-1 h-px bg-black/[0.06]" />
              </div>

              {msgs.map((msg, i) => {
                // agent-manager guarda las respuestas del agente como 'assistant';
                // el inbound de Meta usa 'bot'. Las dos son salientes.
                const isBot = msg.role === 'bot' || msg.role === 'assistant'
                const isOutbound = isBot || msg.role === 'agent'
                const showLabel = i === 0 || msgs[i - 1]?.role !== msg.role
                /* El agente la redactó y se guardó, pero el envío no salió.
                   Sin marcarla, el Inbox mostraría como enviado algo que el
                   cliente nunca recibió, y nadie lo sabría hasta que el
                   cliente reclamara. */
                const sinEntregar = msg.entregado === false

                return (
                  <div key={msg.id} className={clsx('flex flex-col mb-1', isOutbound ? 'items-end' : 'items-start')}>
                    {showLabel && (
                      <span className="flex items-center gap-1 text-[9px] font-bold text-tertiary uppercase tracking-wide mb-1 px-1">
                        {isBot ? <><Zap size={10} className="text-accent-purple" /> Agente IA</> : msg.role === 'agent' ? <><User size={10} /> Tú</> : lead.name}
                      </span>
                    )}
                    <div className={clsx(
                      'max-w-[75%] px-4 py-2.5 rounded-2xl text-[13.5px] leading-relaxed',
                      isOutbound
                        ? 'rounded-tr-sm text-white'
                        : 'rounded-tl-sm bg-surface-2 border border-black/[0.08] text-primary'
                    )}
                      style={isOutbound ? {
                        background: msg.role === 'bot' ? '#7c3aed' : '#0066ff',
                        ...(sinEntregar ? { opacity: 0.45, border: '1px dashed rgba(255,255,255,0.45)' } : {}),
                      } : {}}
                    >
                      {msg.attachment ? (
                        <a
                          href={msg.attachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline underline-offset-2"
                        >
                          📎 {msg.attachment.name}
                        </a>
                      ) : msg.text}
                    </div>
                    <span className="text-[9px] text-tertiary mt-0.5 px-1">
                      {sinEntregar && <span className="text-red-400 font-semibold">No se entregó · </span>}
                      {formatMsgTime(msg.createdAt)}
                    </span>
                  </div>
                )
              })}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="px-4 py-3 border-t border-black/[0.08] flex-shrink-0 bg-surface">
        {sinResponder && (
          <button
            onClick={handleAgentRetry}
            disabled={retrying}
            className="w-full mb-2 py-2 rounded-[12px] text-[12.5px] font-medium text-white transition-all disabled:opacity-50"
            style={{ background: 'linear-gradient(90deg, #1aab99, #3533cd)' }}
          >
            {retrying ? 'Respondiendo…' : '✨ Responder con el agente'}
          </button>
        )}
        <div className="flex items-end gap-2">
          <div className="flex-1 bg-surface-2 border border-black/[0.1] rounded-[14px] px-4 py-2.5 flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
              placeholder={`Responder por ${CHANNEL_CONFIG[activeChannel]?.label}...`}
              rows={1}
              className="flex-1 bg-transparent outline-none text-[13.5px] text-primary resize-none max-h-24 leading-relaxed"
              style={{ minHeight: 22 }}
            />
            <ChannelBadge channel={activeChannel} />
          </div>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) subirYEnviar(f); e.target.value = '' }}
          />
          <button
            onClick={() => setShowResources(v => !v)}
            disabled={subiendo}
            title="Adjuntar un recurso o un archivo"
            className="w-10 h-10 rounded-[12px] flex items-center justify-center flex-shrink-0 border border-black/[0.1] bg-surface-2 text-secondary hover:text-primary transition-colors disabled:opacity-40"
          >
            {subiendo
              ? <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
              : <Paperclip size={16} />}
          </button>
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            className="w-10 h-10 rounded-[12px] flex items-center justify-center transition-all disabled:opacity-30 flex-shrink-0"
            style={{ background: '#0066ff' }}
          >
            {sending
              ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M14 8L2 2l3 6-3 6 12-6z" fill="white" /></svg>
            }
          </button>
        </div>
        {showResources && (
          <div className="mt-2 border border-black/[0.08] rounded-[12px] overflow-hidden">
            <div className="px-3 py-1.5 text-[10px] font-bold text-tertiary uppercase tracking-wide bg-surface-2">
              Adjuntar{text.trim() ? ' con el texto escrito' : ''}
            </div>
            <button
              onClick={() => { setShowResources(false); fileRef.current?.click() }}
              className="w-full text-left px-3 py-2 text-[12.5px] text-primary hover:bg-surface-2 flex items-center gap-2 font-semibold"
            >
              <Upload size={13} /> Subir desde mi computadora
            </button>
            {resources.length > 0 && (
              <div className="px-3 py-1 text-[10px] font-bold text-tertiary uppercase tracking-wide bg-surface-2 border-t border-black/[0.06]">
                Recursos cargados
              </div>
            )}
            {resources.map(r => (
              <button
                key={r.id}
                onClick={() => handleSendResource(r)}
                disabled={sendingResource !== null}
                className="w-full text-left px-3 py-2 text-[12.5px] text-primary hover:bg-surface-2 disabled:opacity-50 border-t border-black/[0.06]"
              >
                <span className="flex items-center gap-2">
                  <Paperclip size={12} />
                  {sendingResource === r.id ? 'Enviando…' : r.name}
                </span>
              </button>
            ))}
          </div>
        )}
        <p className="text-[10px] text-tertiary mt-1.5 px-1">Enter para enviar · Shift+Enter para nueva línea</p>
      </div>
    </div>
  )
}

// ── MAIN INBOX ──
export default function Inbox() {
  const { org } = useAuthStore()
  const [leads, setLeads] = useState([])
  const [selectedLead, setSelectedLead] = useState(null)
  const [loading, setLoading] = useState(true)
  /* El lead abierto cuando no está entre las 100 conversaciones recientes.
   * La lista de la izquierda no lo trae, así que se escucha aparte para que
   * el panel no se quede con una copia vieja (pausar al agente, un cambio de
   * etapa). */
  const [leadSuelto, setLeadSuelto] = useState(null)
  const [filter, setFilter] = useState('all') // all | unread | whatsapp | messenger | instagram
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [verFechas, setVerFechas] = useState(false)
  const [search, setSearch] = useState('')
  const [bulking, setBulking] = useState(false)
  // ?lead=<id> abre esa conversación al entrar. Lo usa el botón de WhatsApp
  // de la tarjeta del pipeline, que si no te deja en la lista buscando.
  const [params, setParams] = useSearchParams()

  // Pregunta cuántas conversaciones quedaron sin responder, confirma con ese
  // número y recién ahí dispara. Son WhatsApps a personas reales: no se manda
  // nada sin que el número esté a la vista.
  const handleBulkRetry = async () => {
    if (bulking || !org?.id) return
    setBulking(true)
    try {
      const res = await fetch('/.netlify/functions/agent-pending', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: org.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo revisar')

      if (!data.count) {
        toast.success('No hay conversaciones sin responder')
        return
      }
      const tope = Math.min(data.count, 50)
      const aviso = data.count > 50
        ? `Hay ${data.count} conversaciones sin responder. Se van a contestar las ${tope} más recientes; para el resto, volvé a ejecutarlo.`
        : `Se va a responder ${tope} conversación${tope === 1 ? '' : 'es'} sin contestar de las últimas 24 horas.`
      if (!window.confirm(`${aviso}\n\nEl agente le va a escribir por WhatsApp a cada una. ¿Continuar?`)) return

      await fetch('/.netlify/functions/agent-retry-bulk-background', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: org.id, leadIds: data.leads.map(l => l.id) }),
      })
      toast.success(`Respondiendo ${tope} conversaciones — van a ir apareciendo solas`)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBulking(false)
    }
  }

  useEffect(() => {
    if (!org?.id) return
    const q = query(
      collection(db, 'organizations', org.id, 'leads'),
      orderBy('lastMessageAt', 'desc'),
      limit(100)
    )
    const unsub = onSnapshot(q, snap => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      // Only leads that have had a conversation
      setLeads(all.filter(l => l.lastMessageAt))
      setLoading(false)
    })
    return () => unsub()
  }, [org?.id])

  /* El lead abierto, releído de la lista viva.
   *
   * selectedLead guarda una copia del momento en que se hizo clic, y esa copia
   * no se entera de nada: pausabas al agente, Firestore se actualizaba, la
   * lista de la izquierda se enteraba y el panel abierto seguía diciendo
   * "Pausar agente". Lo mismo pasaba con el teléfono que el agente acaba de
   * capturar o con un cambio de etapa. */
  const abiertoEnLista = selectedLead ? leads.some(l => l.id === selectedLead.id) : false

  useEffect(() => {
    if (!org?.id || !selectedLead?.id || abiertoEnLista) { setLeadSuelto(null); return }
    return onSnapshot(
      doc(db, 'organizations', org.id, 'leads', selectedLead.id),
      s => setLeadSuelto(s.exists() ? { id: s.id, ...s.data() } : null),
    )
  }, [org?.id, selectedLead?.id, abiertoEnLista])

  const leadAbierto = selectedLead
    ? (leads.find(l => l.id === selectedLead.id)
      || (leadSuelto?.id === selectedLead.id ? leadSuelto : null)
      || selectedLead)
    : null

  // Se corre cuando llegan los leads, no al montar: al montar todavía no está
  // el que hay que seleccionar.
  /* Abre la conversación pedida por ?lead=<id>, que es a donde mandan el botón
   * de WhatsApp de la tarjeta y el del panel lateral del embudo.
   *
   * Antes solo la buscaba entre las 100 conversaciones más recientes que carga
   * la lista. Un contacto que no escribió en un tiempo no está ahí, la
   * búsqueda fallaba en silencio y quedabas parado en la lista sin saber por
   * qué. Ahora, si no está, se lee directo de la base. */
  useEffect(() => {
    const wanted = params.get('lead')
    if (!wanted || !org?.id || loading) return
    if (selectedLead?.id === wanted) return

    // Se limpia para que recargar no vuelva a forzar la misma conversación.
    const limpiar = () => {
      params.delete('lead')
      setParams(params, { replace: true })
    }

    const enLista = leads.find(l => l.id === wanted)
    if (enLista) {
      setSelectedLead(enLista)
      limpiar()
      return
    }

    let vigente = true
    getDoc(doc(db, 'organizations', org.id, 'leads', wanted))
      .then(snap => {
        if (!vigente) return
        limpiar()
        if (!snap.exists()) { toast.error('Ese contacto ya no existe'); return }
        const lead = { id: snap.id, ...snap.data() }
        if (!lead.lastMessageAt) { toast('Todavía no hay conversación con este contacto'); return }
        setSelectedLead(lead)
      })
      .catch(e => {
        if (!vigente) return
        limpiar()
        toast.error('No se pudo abrir la conversación: ' + e.message)
      })
    return () => { vigente = false }
  }, [leads, loading, params, org?.id, selectedLead?.id, setParams])

  const filteredLeads = leads.filter(lead => {
    if (search && !lead.name?.toLowerCase().includes(search.toLowerCase()) &&
      !lead.phone?.includes(search)) return false

    // Rango de fechas sobre el último mensaje: es lo que define si una
    // conversación "pasó" en esa ventana.
    if (desde || hasta) {
      const d = lead.lastMessageAt?.toDate?.()
      if (!d) return false
      if (desde && d < new Date(`${desde}T00:00:00`)) return false
      if (hasta && d > new Date(`${hasta}T23:59:59`)) return false
    }

    if (filter === 'unread') return lead.hasUnread
    if (filter !== 'all') return lead.lastMessageChannel === filter
    return true
  })

  const unreadCount = leads.filter(l => l.hasUnread).length

  return (
    <div className="h-full flex overflow-hidden">

      {/* LEFT — conversation list */}
      <div data-guia="lista-conversaciones" className="w-[300px] min-w-[300px] border-r border-black/[0.08] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="px-5 py-4 border-b border-black/[0.08] flex-shrink-0">
          <div className="flex items-center justify-between mb-3">
            <h1 className="font-display font-bold text-[15px] tracking-tight">Inbox</h1>
            {unreadCount > 0 && (
              <span className="text-[10px] font-bold bg-accent-blue text-white px-2 py-0.5 rounded-full">
                {unreadCount} sin responder
              </span>
            )}
          </div>
          <button
            onClick={handleBulkRetry}
            disabled={bulking}
            className="w-full mb-2.5 py-2 rounded-[12px] text-[12px] font-medium text-white transition-all disabled:opacity-50"
            style={{ background: 'linear-gradient(90deg, #1aab99, #3533cd)' }}
          >
            {bulking
      ? 'Revisando…'
      : <span className="inline-flex items-center gap-1.5"><Sparkles size={13} /> Responder sin contestar</span>}
          </button>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar conversación..."
            className="input text-sm py-2"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex gap-0 px-3 py-2 border-b border-black/[0.06] overflow-x-auto flex-shrink-0">
          {[
            ['all', 'Todos'],
            ['unread', `Sin responder${unreadCount > 0 ? ` (${unreadCount})` : ''}`],
            ['whatsapp', <MessageCircle size={14} key="wa" />],
            ['messenger', <Facebook size={14} key="ms" />],
            ['instagram', <Instagram size={14} key="ig" />],
          ].map(([v, l]) => (
            <button key={v} onClick={() => setFilter(v)}
              className={clsx('px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap',
                filter === v ? 'bg-accent-blue text-white' : 'text-secondary hover:bg-surface-2'
              )}>{l}</button>
          ))}
          <button onClick={() => setVerFechas(v => !v)}
            title="Filtrar por fecha"
            className={clsx('px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap',
              (desde || hasta) ? 'bg-primary text-white' : 'text-secondary hover:bg-surface-2'
            )}>
            <CalendarDays size={14} />
          </button>
        </div>

        {verFechas && (
          <div className="px-3 py-2 border-b border-black/[0.06] flex items-center gap-1.5 flex-shrink-0">
            <input type="date" value={desde} onChange={e => setDesde(e.target.value)}
              className="input text-[11px] py-1 px-1.5 flex-1 min-w-0" />
            <span className="text-[11px] text-tertiary">a</span>
            <input type="date" value={hasta} onChange={e => setHasta(e.target.value)}
              className="input text-[11px] py-1 px-1.5 flex-1 min-w-0" />
            {(desde || hasta) && (
              <button onClick={() => { setDesde(''); setHasta('') }}
                title="Quitar el filtro de fecha"
                className="text-tertiary hover:text-red-500 flex-shrink-0">
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-5 h-5 border-2 border-black/10 border-t-primary rounded-full animate-spin" />
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="w-12 h-12 rounded-xl bg-surface-2 border border-black/[0.08] flex items-center justify-center text-secondary mx-auto mb-3"><MessageSquare size={24} /></div>
              <p className="text-sm text-secondary font-semibold">Sin conversaciones</p>
              <p className="text-xs text-tertiary mt-1">
                {filter !== 'all' ? 'Cambia el filtro' : 'Los mensajes de tus canales aparecerán aquí'}
              </p>
            </div>
          ) : (
            filteredLeads.map(lead => {
              const ch = CHANNEL_CONFIG[lead.lastMessageChannel] || CHANNEL_CONFIG.web
              const isSelected = selectedLead?.id === lead.id
              return (
                <div key={lead.id}
                  onClick={() => setSelectedLead(lead)}
                  className={clsx(
                    'flex items-start gap-3 px-4 py-3.5 cursor-pointer border-b border-black/[0.04] transition-colors',
                    isSelected ? 'bg-blue-50 border-l-2 border-l-accent-blue' : 'hover:bg-surface-2',
                    lead.hasUnread && !isSelected && 'bg-amber-50/50'
                  )}>

                  {/* Avatar */}
                  <div className="relative flex-shrink-0">
                    <div className="w-10 h-10 rounded-full bg-surface-2 border border-black/[0.08] flex items-center justify-center font-display font-bold text-sm text-primary">
                      {lead.name?.charAt(0)?.toUpperCase()}
                    </div>
                    <div className="absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full border-[1.5px] border-white flex items-center justify-center"
                      style={{ background: ch.bg }}>
                      {(() => { const Icon = ch.icon; return <Icon size={8} color={ch.color} strokeWidth={3} /> })()}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className={clsx('text-[13px] truncate', lead.hasUnread ? 'font-bold text-primary' : 'font-semibold text-primary')}>
                        {lead.name}
                      </span>
                      <span className="text-[10px] text-tertiary flex-shrink-0">
                        {formatMsgTime(lead.lastMessageAt)}
                      </span>
                    </div>
                    <p className={clsx('text-[11.5px] truncate', lead.hasUnread ? 'text-primary font-semibold' : 'text-secondary')}>
                      {lead.lastMessage || 'Sin mensajes'}
                    </p>
                    {lead.hasUnread && (
                      <div className="w-2 h-2 rounded-full bg-accent-blue mt-1" />
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* RIGHT — chat view */}
      <div data-guia="conversacion" className="flex-1 overflow-hidden">
        {selectedLead ? (
          <ConversationView lead={leadAbierto} orgId={org?.id} />
        ) : (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-black/[0.08] flex items-center justify-center text-secondary"><MessageSquare size={32} /></div>
            <div>
              <p className="font-display font-bold text-lg text-primary mb-1">Inbox unificado</p>
              <p className="text-sm text-secondary max-w-xs">Todos tus canales en un solo lugar. Selecciona una conversación para empezar.</p>
            </div>
            <div className="flex flex-wrap gap-2 justify-center mt-2">
              {Object.entries(CHANNEL_CONFIG).map(([key, cfg]) => {
                const Icon = cfg.icon;
                return (
                  <span key={key} className="text-[11px] font-semibold px-3 py-1.5 rounded-full flex items-center gap-1.5" style={{ background: cfg.color, color: cfg.bg }}>
                    <Icon size={12} /> {cfg.label}
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
