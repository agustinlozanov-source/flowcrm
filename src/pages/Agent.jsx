import { useState, useEffect, useRef } from 'react'
import { doc, onSnapshot, collection, query, orderBy, where, addDoc, deleteDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage'
import { db, storage } from '@/lib/firebase'
import { useAuthStore } from '@/store/authStore'
import { useProducts } from '@/hooks/useProducts'
import toast from 'react-hot-toast'
import { Minutos, HorariosDeAtencion } from '@/components/agenda/ControlesDeAgenda'
import clsx from 'clsx'
import PanelMarkdown from '@/components/config/PanelMarkdown'
import { leerScoring, escribirScoring } from '@/lib/configEnMarkdown'
import {
  Bot, Brain, Package, BarChart2, Zap,
  FileText, Trash2, Plus, X, Clock,
  ChevronDown, ChevronUp, AlertTriangle,
  CheckCircle2, MessageSquare, User, Save,
  Folder, Link, Video, Image, File, Upload, ExternalLink, Info
} from 'lucide-react'

// ─── TABS ────────────────────────────────────────────────────────
const TABS = [
  { id: 'identity',  icon: Bot,       label: 'Identidad'    },
  { id: 'knowledge', icon: Brain,     label: 'Conocimiento' },
  { id: 'products',  icon: Package,   label: 'Productos'    },
  { id: 'scoring',   icon: BarChart2, label: 'Scoring'      },
  { id: 'recursos',  icon: Folder,    label: 'Recursos'     },
  { id: 'test',      icon: Zap,       label: 'Probar'       },
]

const EJEMPLO_SCORING = `## Necesidad · 40
¿Tiene un problema real que resolver?

### Urgencia · 20
+10 Tiene fecha límite explícita
+10 El problema ya le cuesta dinero hoy
-5 Es un deseo futuro sin presión

### Claridad · 20
+20 Sabe exactamente qué necesita

## Capacidad · 60

### Presupuesto · 60
+60 Dijo cuánto puede invertir`

// ─── SCORING CATALOGS BY PURPOSE ─────────────────────────────────

// Pipeline 1 — ADQUISICIÓN (Venta)
const CATALOG_ADQUISICION = {
  necesidad: {
    label: 'Necesidad',
    desc: '¿Tiene un problema real que resolver?',
    color: '#0066ff',
    subcategories: {
      urgencia: {
        label: 'Urgencia',
        signals: [
          { id: 'n_u_1', text: 'Tiene fecha límite explícita o consecuencia de no actuar', type: 'up' },
          { id: 'n_u_2', text: 'El problema ya le está costando dinero o tiempo hoy', type: 'up' },
          { id: 'n_u_3', text: 'Lo describe con emoción o frustración — dolor activo', type: 'up' },
          { id: 'n_u_4', text: 'Es un deseo futuro sin presión de tiempo', type: 'down' },
        ]
      },
      claridad: {
        label: 'Claridad del problema',
        signals: [
          { id: 'n_c_1', text: 'Sabe exactamente qué necesita y lo describe con detalle', type: 'up' },
          { id: 'n_c_2', text: 'Lo que describe encaja directamente con lo que se vende', type: 'up' },
          { id: 'n_c_3', text: 'Confunde síntomas con el problema real', type: 'down' },
        ]
      },
      historial: {
        label: 'Historial',
        signals: [
          { id: 'n_h_1', text: 'Ya intentó resolver esto antes y sabe por qué falló', type: 'up' },
          { id: 'n_h_2', text: 'El problema le ha costado algo concreto', type: 'up' },
          { id: 'n_h_3', text: 'Nunca ha intentado resolverlo — problema nuevo sin historial', type: 'down' },
        ]
      }
    }
  },
  capacidad: {
    label: 'Capacidad',
    desc: '¿Puede comprar? — El filtro más duro.',
    color: '#00875a',
    subcategories: {
      presupuesto: {
        label: 'Presupuesto',
        signals: [
          { id: 'c_p_1', text: 'Mencionó presupuesto disponible o dio un rango espontáneamente', type: 'up' },
          { id: 'c_p_2', text: 'Está dispuesto a invertir más si percibe el valor', type: 'up' },
          { id: 'c_p_3', text: 'Preguntó por financiamiento — interés sin liquidez inmediata', type: 'up' },
          { id: 'c_p_4', text: 'Evadió la pregunta de presupuesto', type: 'down' },
          { id: 'c_p_5', text: 'Dijo que no tiene presupuesto asignado aún', type: 'down' },
        ]
      },
      autoridad: {
        label: 'Autoridad',
        signals: [
          { id: 'c_a_1', text: 'Confirmó que él decide solo sin consultar a nadie', type: 'up' },
          { id: 'c_a_2', text: 'Necesita consultar con alguien — proceso más largo', type: 'down' },
          { id: 'c_a_3', text: 'Habla en plural sin aclarar quién decide', type: 'down' },
        ]
      },
      proceso: {
        label: 'Proceso de compra',
        signals: [
          { id: 'c_pr_1', text: 'Puede comprar en una sola conversación', type: 'up' },
          { id: 'c_pr_2', text: 'La compra depende de que suceda algo primero', type: 'down' },
          { id: 'c_pr_3', text: 'Mencionó que siempre tarda mucho en decidir', type: 'down' },
        ]
      }
    }
  },
  intencion: {
    label: 'Intención',
    desc: '¿Quiere comprar ahora? — Define la velocidad del cierre.',
    color: '#b45309',
    subcategories: {
      horizonte: {
        label: 'Horizonte de compra',
        signals: [
          { id: 'i_h_1', text: 'Quiere resolver esto esta semana o este mes', type: 'up' },
          { id: 'i_h_2', text: 'Algo específico detonó que buscara solución ahora', type: 'up' },
          { id: 'i_h_3', text: 'Lleva tiempo pensándolo y finalmente actuó', type: 'up' },
          { id: 'i_h_4', text: 'No tiene ningún horizonte definido — curiosidad sin compromiso', type: 'down' },
        ]
      },
      evaluacion: {
        label: 'Nivel de evaluación',
        signals: [
          { id: 'i_e_1', text: 'Ya evaluó otras opciones y las descartó — listo para decidir', type: 'up' },
          { id: 'i_e_2', text: 'No está comparando, llegó directo', type: 'up' },
          { id: 'i_e_3', text: 'Pregunta por diferenciadores específicos', type: 'up' },
          { id: 'i_e_4', text: 'Solo pregunta por precio sin contexto — exploración superficial', type: 'down' },
        ]
      },
      avance: {
        label: 'Señales de avance',
        signals: [
          { id: 'i_a_1', text: 'Él propone los siguientes pasos de la conversación', type: 'up' },
          { id: 'i_a_2', text: 'Pregunta por formas de pago o garantías', type: 'up' },
          { id: 'i_a_3', text: 'Volvió a escribir por iniciativa propia después de silencio', type: 'up' },
          { id: 'i_a_4', text: 'Cumplió algo que prometió en la conversación', type: 'up' },
        ]
      }
    }
  },
  confianza: {
    label: 'Confianza',
    desc: '¿Confía en ti y en el producto?',
    color: '#5b21b6',
    subcategories: {
      apertura: {
        label: 'Apertura',
        signals: [
          { id: 'co_a_1', text: 'Comparte información personal sin que le pregunten', type: 'up' },
          { id: 'co_a_2', text: 'Admite sus dudas o miedos abiertamente', type: 'up' },
          { id: 'co_a_3', text: 'El tono cambió de frío a cálido durante la conversación', type: 'up' },
          { id: 'co_a_4', text: 'Es reservado y evita dar información concreta', type: 'down' },
        ]
      },
      receptividad: {
        label: 'Receptividad',
        signals: [
          { id: 'co_r_1', text: 'Acepta la información y hace preguntas de seguimiento', type: 'up' },
          { id: 'co_r_2', text: 'Cuando resuelves una objeción avanza — señal muy positiva', type: 'up' },
          { id: 'co_r_3', text: 'Cuando resuelves una objeción aparece otra — desconfianza', type: 'down' },
        ]
      },
      consistencia: {
        label: 'Consistencia',
        signals: [
          { id: 'co_c_1', text: 'Sus respuestas son coherentes entre mensajes', type: 'up' },
          { id: 'co_c_2', text: 'Hace lo que dice que va a hacer', type: 'up' },
          { id: 'co_c_3', text: 'Contradijo algo que dijo antes', type: 'down' },
          { id: 'co_c_4', text: 'Nunca cumple lo que promete en la conversación', type: 'down' },
        ]
      }
    }
  }
}

// Pipeline 2 — RETENCIÓN (Recompra)
const CATALOG_RETENCION = {
  satisfaccion: {
    label: 'Satisfacción',
    desc: '¿Le funcionó el producto? — La base de la recompra.',
    color: '#0066ff',
    subcategories: {
      resultado: {
        label: 'Resultado percibido',
        signals: [
          { id: 'r_s_1', text: 'Mencionó resultados concretos o mejoras que notó', type: 'up' },
          { id: 'r_s_2', text: 'Comparó positivamente con lo que tenía antes', type: 'up' },
          { id: 'r_s_3', text: 'Recomendó el producto a alguien más', type: 'up' },
          { id: 'r_s_4', text: 'No notó diferencia o no está seguro de los resultados', type: 'down' },
          { id: 'r_s_5', text: 'Tuvo una experiencia negativa o un problema con el producto', type: 'down' },
        ]
      },
      experiencia: {
        label: 'Experiencia de compra',
        signals: [
          { id: 'r_e_1', text: 'Habla bien del proceso de compra anterior', type: 'up' },
          { id: 'r_e_2', text: 'Tuvo un problema en la compra anterior que fue resuelto', type: 'up' },
          { id: 'r_e_3', text: 'Tuvo un problema que NO fue resuelto', type: 'down' },
        ]
      }
    }
  },
  engagement: {
    label: 'Engagement',
    desc: '¿Sigue activo y conectado? — Predice la lealtad.',
    color: '#00875a',
    subcategories: {
      actividad: {
        label: 'Actividad reciente',
        signals: [
          { id: 'en_a_1', text: 'Respondió rápido al mensaje de recompra', type: 'up' },
          { id: 'en_a_2', text: 'Ha iniciado conversación por su cuenta recientemente', type: 'up' },
          { id: 'en_a_3', text: 'Tardó más de 48h en responder o no respondió al primer mensaje', type: 'down' },
          { id: 'en_a_4', text: 'Lleva semanas sin señales de vida', type: 'down' },
        ]
      },
      relacion: {
        label: 'Relación con la marca',
        signals: [
          { id: 'en_r_1', text: 'Recuerda detalles de conversaciones anteriores', type: 'up' },
          { id: 'en_r_2', text: 'Usa el nombre del vendedor o hace referencia personal', type: 'up' },
          { id: 'en_r_3', text: 'Tono frío o distante como si fuera un desconocido', type: 'down' },
        ]
      }
    }
  },
  riesgo: {
    label: 'Riesgo de abandono',
    desc: 'Señales de que podría no renovar — las negativas pesan más.',
    color: '#dc2626',
    subcategories: {
      senales_negativas: {
        label: 'Señales de abandono',
        signals: [
          { id: 'ri_n_1', text: 'Mencionó que está evaluando otras opciones', type: 'down' },
          { id: 'ri_n_2', text: 'Preguntó por cancelación o devolución', type: 'down' },
          { id: 'ri_n_3', text: 'Expresó dudas sobre si el producto sigue siendo necesario', type: 'down' },
          { id: 'ri_n_4', text: 'Mencionó problemas económicos o recorte de gastos', type: 'down' },
          { id: 'ri_n_5', text: 'No ha usado el producto o no recuerda cómo usarlo', type: 'down' },
        ]
      },
      estabilidad: {
        label: 'Estabilidad del cliente',
        signals: [
          { id: 'ri_e_1', text: 'Su situación mejoró desde la primera compra', type: 'up' },
          { id: 'ri_e_2', text: 'Tiene continuidad en su rutina — el producto encaja bien', type: 'up' },
          { id: 'ri_e_3', text: 'Su situación cambió significativamente para mal', type: 'down' },
        ]
      }
    }
  },
  intencion_renovar: {
    label: 'Intención de renovar',
    desc: '¿Quiere continuar? — La señal más directa.',
    color: '#b45309',
    subcategories: {
      interes: {
        label: 'Interés explícito',
        signals: [
          { id: 'ir_i_1', text: 'Preguntó cuándo termina su producto actual', type: 'up' },
          { id: 'ir_i_2', text: 'Preguntó por nuevos productos o complementos', type: 'up' },
          { id: 'ir_i_3', text: 'Mencionó que quiere continuar o que no puede quedarse sin el producto', type: 'up' },
          { id: 'ir_i_4', text: 'Dijo que va a pensarlo — señal débil de intención', type: 'down' },
        ]
      },
      friccion: {
        label: 'Fricción para renovar',
        signals: [
          { id: 'ir_f_1', text: 'El proceso de renovación es sencillo para él', type: 'up' },
          { id: 'ir_f_2', text: 'Tiene el mismo método de pago disponible', type: 'up' },
          { id: 'ir_f_3', text: 'Mencionó que renovar es complicado o que tiene que hacer algo primero', type: 'down' },
        ]
      }
    }
  }
}

// Pipeline 3 — DISTRIBUCIÓN
const CATALOG_DISTRIBUCION = {
  perfil_emprendedor: {
    label: 'Perfil emprendedor',
    desc: '¿Tiene la mentalidad correcta? — El filtro más importante.',
    color: '#0066ff',
    subcategories: {
      mentalidad: {
        label: 'Mentalidad',
        signals: [
          { id: 'd_m_1', text: 'Habla de ingresos adicionales o independencia económica como meta', type: 'up' },
          { id: 'd_m_2', text: 'Ha tenido un negocio propio o ha vendido algo antes', type: 'up' },
          { id: 'd_m_3', text: 'Mostró iniciativa — preguntó sin que le preguntaran', type: 'up' },
          { id: 'd_m_4', text: 'Busca solo un ingreso fijo — no le interesa el modelo variable', type: 'down' },
          { id: 'd_m_5', text: 'Tiene miedo al rechazo o le incomoda la idea de vender', type: 'down' },
        ]
      },
      historial: {
        label: 'Historial comercial',
        signals: [
          { id: 'd_h_1', text: 'Ha participado en otro multinivel o negocio de referidos', type: 'up' },
          { id: 'd_h_2', text: 'Tiene experiencia en ventas — cualquier tipo', type: 'up' },
          { id: 'd_h_3', text: 'Nunca ha vendido nada ni tiene experiencia comercial', type: 'down' },
        ]
      }
    }
  },
  red: {
    label: 'Red de contactos',
    desc: '¿Tiene a quién venderle? — Sin red no hay negocio.',
    color: '#00875a',
    subcategories: {
      alcance: {
        label: 'Alcance',
        signals: [
          { id: 'd_r_1', text: 'Mencionó comunidades, grupos o círculos sociales activos', type: 'up' },
          { id: 'd_r_2', text: 'Tiene presencia en redes sociales con seguidores reales', type: 'up' },
          { id: 'd_r_3', text: 'Trabaja o trabajó en un entorno con muchos contactos', type: 'up' },
          { id: 'd_r_4', text: 'Menciona que no conoce a muchas personas o que es introvertido', type: 'down' },
        ]
      },
      calidad: {
        label: 'Calidad de la red',
        signals: [
          { id: 'd_q_1', text: 'Su red tiene personas con el perfil del cliente ideal', type: 'up' },
          { id: 'd_q_2', text: 'Mencionó personas específicas que podrían interesarse', type: 'up' },
          { id: 'd_q_3', text: 'Su red es muy diferente al perfil del producto', type: 'down' },
        ]
      }
    }
  },
  disponibilidad: {
    label: 'Disponibilidad',
    desc: '¿Tiene tiempo y energía para trabajar el negocio?',
    color: '#b45309',
    subcategories: {
      tiempo: {
        label: 'Tiempo disponible',
        signals: [
          { id: 'd_t_1', text: 'Tiene tiempo libre que quiere aprovechar productivamente', type: 'up' },
          { id: 'd_t_2', text: 'Trabaja medio tiempo o está en transición laboral', type: 'up' },
          { id: 'd_t_3', text: 'Mencionó que tiene poco tiempo pero quiere intentarlo', type: 'up' },
          { id: 'd_t_4', text: 'Tiene una agenda completamente saturada sin margen', type: 'down' },
        ]
      },
      compromiso: {
        label: 'Nivel de compromiso',
        signals: [
          { id: 'd_c_1', text: 'Preguntó qué necesita hacer para empezar', type: 'up' },
          { id: 'd_c_2', text: 'Está dispuesto a invertir en su kit de inicio o membresía', type: 'up' },
          { id: 'd_c_3', text: 'Quiere probar "sin comprometerse" — señal débil', type: 'down' },
          { id: 'd_c_4', text: 'Pone condiciones antes de empezar — muchos "peros"', type: 'down' },
        ]
      }
    }
  },
  comprension_modelo: {
    label: 'Comprensión del modelo',
    desc: '¿Entiende cómo funciona el multinivel?',
    color: '#5b21b6',
    subcategories: {
      claridad: {
        label: 'Claridad del modelo',
        signals: [
          { id: 'd_cm_1', text: 'Entiende que los ingresos dependen de su trabajo y su red', type: 'up' },
          { id: 'd_cm_2', text: 'Hizo preguntas inteligentes sobre comisiones o estructura', type: 'up' },
          { id: 'd_cm_3', text: 'Confunde el modelo con una pirámide — tiene resistencia ideológica', type: 'down' },
          { id: 'd_cm_4', text: 'Cree que es dinero fácil sin esfuerzo — expectativa irreal', type: 'down' },
        ]
      },
      alineacion: {
        label: 'Alineación con el producto',
        signals: [
          { id: 'd_al_1', text: 'Ya usa el producto y le funciona — lo vende con convicción propia', type: 'up' },
          { id: 'd_al_2', text: 'Cree genuinamente en los beneficios del producto', type: 'up' },
          { id: 'd_al_3', text: 'No usa el producto ni tiene interés en él — solo quiere el dinero', type: 'down' },
        ]
      }
    }
  }
}

// ─── CATALOG MAP BY PURPOSE ───────────────────────────────────────
const CATALOG_BY_PURPOSE = {
  adquisicion: CATALOG_ADQUISICION,
  retencion:   CATALOG_RETENCION,
  distribucion: CATALOG_DISTRIBUCION,
}

const PURPOSE_LABELS = {
  adquisicion:  'Adquisición',
  retencion:    'Retención',
  distribucion: 'Distribución',
}

// Build default scoring config from a catalog
function buildDefaultScoring(catalog) {
  return Object.fromEntries(
    Object.entries(catalog).map(([catId, cat]) => [
      catId,
      {
        cap: 25,
        subcategories: Object.fromEntries(
          Object.entries(cat.subcategories).map(([subId, sub]) => [
            subId,
            {
              cap: 10,
              signals: Object.fromEntries(
                sub.signals.map(s => [s.id, { enabled: true, pts: s.type === 'up' ? 10 : 5 }])
              ),
              customSignals: []
            }
          ])
        )
      }
    ])
  )
}

const ACCEPTED_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
]

// ─── SECTION ─────────────────────────────────────────────────────
function Section({ title, desc, children }) {
  return (
    <div className="card p-5 flex flex-col gap-4">
      <div>
        <h3 className="font-display font-bold text-sm text-primary">{title}</h3>
        {desc && <p className="text-xs text-secondary mt-0.5">{desc}</p>}
      </div>
      {children}
    </div>
  )
}

// ─── TEST PANEL ──────────────────────────────────────────────────
function TestPanel({ orgId, config, pipelines = [] }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [selectedPipelineId, setSelectedPipelineId] = useState(null)
  const bottomRef = useRef()

  // Initialize to first pipeline once loaded
  useEffect(() => {
    setSelectedPipelineId(prev => (prev === null && pipelines.length > 0) ? pipelines[0].id : prev)
  }, [pipelines.length])

  const switchPipeline = async (pipelineId) => {
    if (pipelineId === selectedPipelineId) return
    setSelectedPipelineId(pipelineId)
    setMessages([])
    try {
      await fetch('/.netlify/functions/agent-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_thread', orgId, leadId: 'test' }),
      })
    } catch {}
  }

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const sendMessage = async () => {
    if (!text.trim() || loading) return
    const userMsg = text.trim()
    setText('')
    setMessages(m => [...m, { role: 'user', text: userMsg }])
    setLoading(true)
    try {
      const res = await fetch('/.netlify/functions/agent-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'chat', orgId, leadId: 'test', message: userMsg, pipelineId: selectedPipelineId }),
      })
      /* Si la función se corta por tiempo, Netlify responde HTML y esto
       * revienta al leerlo como datos. Antes se tragaba el motivo y en
       * pantalla salía "error al conectar", que no dice nada. */
      let data
      try {
        data = await res.json()
      } catch {
        throw new Error(res.status === 502
          ? 'El agente tardó demasiado y se cortó la conexión.'
          : `El servidor respondió ${res.status} sin datos.`)
      }
      if (!res.ok) throw new Error(data.error || `El servidor respondió ${res.status}.`)

      // El simulador no tiene canal de entrega: los adjuntos reales los manda
      // el webhook de WhatsApp. Acá se listan para poder verificar que el
      // agente eligió los recursos correctos.
      setMessages(m => [...m, {
        role: 'agent',
        text: data.response || 'Sin respuesta',
        resources: data.shareResources || [],
      }])
    } catch (e) {
      setMessages(m => [...m, { role: 'agent', text: e.message || 'Error al conectar con el agente.' }])
    } finally { setLoading(false) }
  }

  const clearConversation = async () => {
    setClearing(true)
    try {
      await fetch('/.netlify/functions/agent-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_thread', orgId, leadId: 'test' }),
      })
      setMessages([])
    } catch { setMessages([]) }
    finally { setClearing(false) }
  }

  const selectedPipeline = pipelines.find(p => p.id === selectedPipelineId)

  return (
    <div className="card overflow-hidden flex flex-col" style={{ height: 540 }}>
      <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center gap-2 flex-shrink-0">
        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
        <span className="font-display font-bold text-sm">Simulador de conversación</span>
        <span className="text-xs text-tertiary ml-auto">
          {selectedPipeline ? selectedPipeline.name : 'Routing — lead sin flujo'}
        </span>
      </div>
      {/* Pipeline selector */}
      {pipelines.length > 0 && (
        <div className="px-3 py-2 border-b border-black/[0.06] flex gap-1 overflow-x-auto flex-shrink-0">
          <button
            onClick={() => switchPipeline(null)}
            className={clsx(
              'px-3 py-1.5 text-[11.5px] font-semibold rounded-lg whitespace-nowrap transition-colors flex items-center gap-1.5',
              selectedPipelineId === null
                ? 'bg-primary text-white'
                : 'text-secondary hover:bg-surface-2 hover:text-primary'
            )}>
            🔀 Lead nuevo
          </button>
          {pipelines.map(p => (
            <button key={p.id}
              onClick={() => switchPipeline(p.id)}
              className={clsx(
                'px-3 py-1.5 text-[11.5px] font-semibold rounded-lg whitespace-nowrap transition-colors',
                selectedPipelineId === p.id
                  ? 'bg-primary text-white'
                  : 'text-secondary hover:bg-surface-2 hover:text-primary'
              )}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2">
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-center">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-surface-2 border border-black/[0.08] flex items-center justify-center text-secondary mx-auto mb-3">
                <MessageSquare size={24} />
              </div>
              <p className="text-sm text-secondary">Escribe algo para probar al agente</p>
              <p className="text-xs text-tertiary mt-1">Ej: "Hola, me interesa saber más"</p>
            </div>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={clsx('flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}>
            <span className="flex items-center gap-1 text-[9px] font-bold text-tertiary uppercase tracking-wide mb-1">
              {msg.role === 'user'
                ? <><User size={10} /> Tú (simulando lead)</>
                : <><Bot size={10} className="text-accent-purple" /> {config.agentNames?.[selectedPipelineId] || config.agentName || 'Agente'}</>}
            </span>
            <div className={clsx(
              'max-w-[80%] px-4 py-2.5 rounded-2xl text-[13px] leading-relaxed',
              msg.role === 'user'
                ? 'bg-surface-2 border border-black/[0.08] text-primary rounded-tr-sm'
                : 'text-white rounded-tl-sm'
            )} style={msg.role === 'agent' ? { background: '#7c3aed' } : {}}>
              {msg.text}
            </div>
            {msg.resources?.length > 0 && (
              <div className="flex flex-col gap-1 mt-1.5 max-w-[80%]">
                <span className="text-[9px] font-bold text-tertiary uppercase tracking-wide">
                  Se adjuntaría en WhatsApp
                </span>
                {msg.resources.map(r => (
                  <a
                    key={r.id}
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] text-accent-purple underline underline-offset-2"
                  >
                    📎 {r.name}
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-start">
            <div className="px-4 py-3 rounded-2xl rounded-tl-sm flex gap-1" style={{ background: '#7c3aed' }}>
              {[0, 1, 2].map(i => (
                <div key={i} className="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
      <div className="px-4 py-3 border-t border-black/[0.06] flex gap-2 flex-shrink-0">
        <input value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') sendMessage() }}
          placeholder="Escribe como si fueras el lead..."
          className="flex-1 input text-sm py-2" />
        <button onClick={sendMessage} disabled={!text.trim() || loading}
          className="btn-primary px-4 py-2 text-sm disabled:opacity-40">Enviar</button>
        <button onClick={clearConversation} disabled={clearing}
          className="btn-secondary px-3 py-2 text-sm disabled:opacity-40">
          {clearing ? '...' : 'Nueva'}
        </button>
      </div>
    </div>
  )
}

// ─── DEFAULT SCORING TEMPLATE ────────────────────────────────────
const DEFAULT_AGENT_SCORING = [
  {
    id: 'cat_necesidad', label: 'Necesidad', color: '#0066ff',
    desc: '¿Tiene un problema real que resolver?', tope: 25,
    subcategories: [
      {
        id: 'sub_urgencia', label: 'Urgencia', tope: 15, signals: [
          { id: 's_n1', text: 'Tiene fecha límite explícita o consecuencia de no actuar', type: 'up', weight: 8 },
          { id: 's_n2', text: 'El problema ya le está costando dinero o tiempo hoy', type: 'up', weight: 6 },
          { id: 's_n3', text: 'Es un deseo futuro sin presión de tiempo', type: 'down', weight: -5 },
        ],
      },
      {
        id: 'sub_claridad', label: 'Claridad del problema', tope: 10, signals: [
          { id: 's_n4', text: 'Sabe exactamente qué necesita y lo describe con detalle', type: 'up', weight: 7 },
          { id: 's_n5', text: 'Confunde síntomas con el problema real', type: 'down', weight: -5 },
        ],
      },
    ],
  },
  {
    id: 'cat_capacidad', label: 'Capacidad', color: '#00875a',
    desc: '¿Puede comprar?', tope: 25,
    subcategories: [
      {
        id: 'sub_presupuesto', label: 'Presupuesto', tope: 15, signals: [
          { id: 's_c1', text: 'Mencionó presupuesto disponible espontáneamente', type: 'up', weight: 8 },
          { id: 's_c2', text: 'Dijo que no tiene presupuesto asignado aún', type: 'down', weight: -8 },
        ],
      },
      {
        id: 'sub_autoridad', label: 'Autoridad', tope: 10, signals: [
          { id: 's_c3', text: 'Confirmó que decide solo sin consultar a nadie', type: 'up', weight: 8 },
          { id: 's_c4', text: 'Necesita consultar con alguien antes de decidir', type: 'down', weight: -6 },
        ],
      },
    ],
  },
  {
    id: 'cat_intencion', label: 'Intención', color: '#b45309',
    desc: '¿Quiere comprar ahora?', tope: 25,
    subcategories: [
      {
        id: 'sub_horizonte', label: 'Horizonte de compra', tope: 15, signals: [
          { id: 's_i1', text: 'Quiere resolver esto esta semana o este mes', type: 'up', weight: 8 },
          { id: 's_i2', text: 'No tiene ningún horizonte de tiempo definido', type: 'down', weight: -6 },
        ],
      },
      {
        id: 'sub_avance', label: 'Señales de avance', tope: 10, signals: [
          { id: 's_i3', text: 'Él propone los siguientes pasos de la conversación', type: 'up', weight: 8 },
          { id: 's_i4', text: 'Volvió a escribir por iniciativa propia después de silencio', type: 'up', weight: 6 },
        ],
      },
    ],
  },
  {
    id: 'cat_confianza', label: 'Confianza', color: '#5b21b6',
    desc: '¿Confía en ti y en el producto?', tope: 25,
    subcategories: [
      {
        id: 'sub_apertura', label: 'Apertura', tope: 15, signals: [
          { id: 's_co1', text: 'Comparte información personal sin que le pregunten', type: 'up', weight: 7 },
          { id: 's_co2', text: 'Es reservado y evita dar información concreta', type: 'down', weight: -5 },
        ],
      },
      {
        id: 'sub_receptividad', label: 'Receptividad', tope: 10, signals: [
          { id: 's_co3', text: 'Acepta la información y hace preguntas de seguimiento', type: 'up', weight: 7 },
          { id: 's_co4', text: 'Cuando resuelves una objeción aparece otra inmediatamente', type: 'down', weight: -6 },
        ],
      },
    ],
  },
]

// ─── PIPELINE SCORING EDITOR ──────────────────────────────────────
function PipelineScoringEditor({ data, onChange }) {
  const [openCats, setOpenCats] = useState({})
  const [openSubs, setOpenSubs] = useState({})
  const [newSigText, setNewSigText] = useState({})
  const [newSigType, setNewSigType] = useState({})
  const [newSubName, setNewSubName] = useState({})
  const [addingCat, setAddingCat] = useState(false)
  const [newCatForm, setNewCatForm] = useState({ label: '', color: '#0066ff', desc: '', tope: 25 })

  const totalTope = data.reduce((s, c) => s + (c.tope || 0), 0)

  const upd = (ci, field, val) =>
    onChange(data.map((c, i) => i === ci ? { ...c, [field]: field === 'tope' ? Number(val) : val } : c))
  const removeCat = (ci) => onChange(data.filter((_, i) => i !== ci))
  const addCat = () => {
    if (!newCatForm.label.trim()) return
    onChange([...data, { id: `cat_${Date.now()}`, ...newCatForm, tope: Number(newCatForm.tope) || 25, subcategories: [] }])
    setNewCatForm({ label: '', color: '#0066ff', desc: '', tope: 25 })
    setAddingCat(false)
  }

  const updSub = (ci, si, field, val) =>
    onChange(data.map((c, i) => i !== ci ? c : {
      ...c,
      subcategories: c.subcategories.map((s, j) =>
        j !== si ? s : { ...s, [field]: field === 'tope' ? Number(val) : val }
      ),
    }))
  const removeSub = (ci, si) =>
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: c.subcategories.filter((_, j) => j !== si) }))
  const addSub = (ci) => {
    const name = (newSubName[ci] || '').trim()
    if (!name) return
    onChange(data.map((c, i) => i !== ci ? c : {
      ...c,
      subcategories: [...(c.subcategories || []), { id: `sub_${Date.now()}`, label: name, tope: 10, signals: [] }],
    }))
    setNewSubName(s => ({ ...s, [ci]: '' }))
  }

  const updSig = (ci, si, sgi, field, val) =>
    onChange(data.map((c, i) => i !== ci ? c : {
      ...c,
      subcategories: c.subcategories.map((s, j) => j !== si ? s : {
        ...s,
        signals: s.signals.map((sg, k) =>
          k !== sgi ? sg : { ...sg, [field]: field === 'weight' ? Number(val) : val }
        ),
      }),
    }))
  const removeSig = (ci, si, sgi) =>
    onChange(data.map((c, i) => i !== ci ? c : {
      ...c,
      subcategories: c.subcategories.map((s, j) => j !== si ? s : {
        ...s, signals: s.signals.filter((_, k) => k !== sgi),
      }),
    }))
  const addSig = (ci, si) => {
    const key = `${ci}_${si}`
    const text = (newSigText[key] || '').trim()
    if (!text) return
    const type = newSigType[key] || 'up'
    onChange(data.map((c, i) => i !== ci ? c : {
      ...c,
      subcategories: c.subcategories.map((s, j) => j !== si ? s : {
        ...s,
        signals: [...(s.signals || []), { id: `sig_${Date.now()}`, text, type, weight: type === 'up' ? 5 : -5 }],
      }),
    }))
    setNewSigText(s => ({ ...s, [key]: '' }))
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Total tope badge */}
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] text-secondary">Distribución de puntos (la suma debe ser 100)</span>
        <span className={clsx(
          'text-[11px] font-bold px-2.5 py-1 rounded-full border',
          totalTope === 100
            ? 'bg-green-50 text-green-700 border-green-200'
            : 'bg-amber-50 text-amber-700 border-amber-200'
        )}>
          {totalTope} / 100 pts {totalTope === 100 ? '✓' : '⚠'}
        </span>
      </div>

      {data.map((cat, ci) => {
        const isOpen = !!openCats[ci]
        return (
          <div key={cat.id || ci} className="card overflow-hidden">
            {/* Category header */}
            <div className="flex items-center gap-2 px-4 py-3"
              style={{ background: (cat.color || '#8e8e93') + '12', borderBottom: isOpen ? `2px solid ${cat.color || '#8e8e93'}30` : undefined }}>
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: cat.color || '#8e8e93' }} />
              <input value={cat.label} onChange={e => upd(ci, 'label', e.target.value)}
                className="input text-[13px] font-bold py-1 w-28 flex-shrink-0" placeholder="Categoría" />
              <input value={cat.desc || ''} onChange={e => upd(ci, 'desc', e.target.value)}
                className="input text-[11px] text-secondary py-1 flex-1 min-w-0" placeholder="Descripción (opcional)" />
              <input type="color" value={cat.color || '#0066ff'} onChange={e => upd(ci, 'color', e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border border-black/10 flex-shrink-0" />
              <div className="flex items-center gap-1 flex-shrink-0">
                <span className="text-[10px] text-secondary">Tope</span>
                <input type="number" min={1} max={100} value={cat.tope}
                  onChange={e => upd(ci, 'tope', e.target.value)}
                  className="w-14 input text-center text-[12px] font-bold py-1" />
                <span className="text-[10px] text-secondary">pts</span>
              </div>
              <button onClick={() => removeCat(ci)} className="text-tertiary hover:text-red-500 transition-colors p-1">
                <Trash2 size={13} />
              </button>
              <button onClick={() => setOpenCats(s => ({ ...s, [ci]: !s[ci] }))} className="text-tertiary p-1">
                {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>

            {/* Subcategories */}
            {isOpen && (
              <div className="px-4 py-3 flex flex-col gap-2">
                {(cat.subcategories || []).map((sub, si) => {
                  const subKey = `${ci}_${si}`
                  const isSubOpen = !!openSubs[subKey]
                  return (
                    <div key={sub.id || si} className="border border-black/[0.08] rounded-[10px] overflow-hidden">
                      {/* Sub header */}
                      <div className="flex items-center gap-2 px-3 py-2 bg-surface-2">
                        <input value={sub.label} onChange={e => updSub(ci, si, 'label', e.target.value)}
                          className="input text-[12px] font-semibold py-0.5 flex-1" placeholder="Subcategoría" />
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <span className="text-[10px] text-tertiary">Tope</span>
                          <input type="number" min={1} max={100} value={sub.tope}
                            onChange={e => updSub(ci, si, 'tope', e.target.value)}
                            className={clsx('w-14 input text-center text-[11px] py-0.5',
                              sub.tope > cat.tope ? 'border-red-400 text-red-600' : '')} />
                          <span className="text-[10px] text-tertiary">pts</span>
                        </div>
                        <button onClick={() => removeSub(ci, si)} className="text-tertiary hover:text-red-500 p-0.5">
                          <X size={11} />
                        </button>
                        <button onClick={() => setOpenSubs(s => ({ ...s, [subKey]: !s[subKey] }))} className="text-tertiary p-0.5">
                          {isSubOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      </div>

                      {/* Signals */}
                      {isSubOpen && (
                        <div className="px-3 py-2 flex flex-col gap-1.5">
                          {(sub.signals || []).map((sig, sgi) => (
                            <div key={sig.id || sgi} className={clsx(
                              'flex items-center gap-2 px-2 py-1.5 rounded-[7px] border',
                              sig.type === 'up' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
                            )}>
                              <select value={sig.type} onChange={e => updSig(ci, si, sgi, 'type', e.target.value)}
                                className="input text-[10px] py-0.5 w-20 flex-shrink-0">
                                <option value="up">▲ Sube</option>
                                <option value="down">▼ Baja</option>
                              </select>
                              <input value={sig.text} onChange={e => updSig(ci, si, sgi, 'text', e.target.value)}
                                className="input text-[12px] py-0.5 flex-1 min-w-0" placeholder="Descripción de la señal" />
                              <input type="number" value={sig.weight} onChange={e => updSig(ci, si, sgi, 'weight', e.target.value)}
                                className={clsx('w-14 input text-center text-[12px] py-0.5 font-bold flex-shrink-0',
                                  sig.type === 'down' ? 'text-red-600' : 'text-green-700')} />
                              <span className="text-[10px] text-secondary flex-shrink-0">pts</span>
                              <button onClick={() => removeSig(ci, si, sgi)} className="text-tertiary hover:text-red-500 p-0.5 flex-shrink-0">
                                <X size={11} />
                              </button>
                            </div>
                          ))}
                          {/* Add signal row */}
                          <div className="flex gap-1.5 mt-1">
                            <select value={newSigType[`${ci}_${si}`] || 'up'}
                              onChange={e => setNewSigType(s => ({ ...s, [`${ci}_${si}`]: e.target.value }))}
                              className="input text-[10px] py-1 w-20 flex-shrink-0">
                              <option value="up">▲ Sube</option>
                              <option value="down">▼ Baja</option>
                            </select>
                            <input value={newSigText[`${ci}_${si}`] || ''}
                              onChange={e => setNewSigText(s => ({ ...s, [`${ci}_${si}`]: e.target.value }))}
                              onKeyDown={e => { if (e.key === 'Enter') addSig(ci, si) }}
                              placeholder="Nueva señal..."
                              className="input text-[12px] py-1 flex-1" />
                            <button onClick={() => addSig(ci, si)}
                              className="btn-secondary text-[11px] py-1 px-2.5 flex-shrink-0 flex items-center gap-1">
                              <Plus size={11} /> Add
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
                {/* Add subcategory row */}
                <div className="flex gap-2 mt-1">
                  <input value={newSubName[ci] || ''}
                    onChange={e => setNewSubName(s => ({ ...s, [ci]: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter') addSub(ci) }}
                    placeholder="Nueva subcategoría..."
                    className="input text-[12px] py-1.5 flex-1" />
                  <button onClick={() => addSub(ci)}
                    className="btn-secondary text-[11px] py-1.5 px-3 flex-shrink-0 flex items-center gap-1">
                    <Plus size={11} /> Subcategoría
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}

      {/* Add category */}
      {addingCat ? (
        <div className="card p-4 flex flex-col gap-2 border-2 border-dashed border-black/10">
          <div className="flex gap-2">
            <input value={newCatForm.label} onChange={e => setNewCatForm(f => ({ ...f, label: e.target.value }))}
              placeholder="Nombre de la categoría" className="input text-[13px] py-1.5 flex-1" autoFocus />
            <input type="color" value={newCatForm.color} onChange={e => setNewCatForm(f => ({ ...f, color: e.target.value }))}
              className="w-9 h-9 rounded cursor-pointer border border-black/10" />
            <input type="number" min={1} max={100} value={newCatForm.tope}
              onChange={e => setNewCatForm(f => ({ ...f, tope: Number(e.target.value) }))}
              className="w-16 input text-center text-[13px] py-1.5" />
            <span className="text-[11px] text-secondary self-center flex-shrink-0">pts</span>
          </div>
          <input value={newCatForm.desc} onChange={e => setNewCatForm(f => ({ ...f, desc: e.target.value }))}
            placeholder="Descripción (opcional)" className="input text-[12px] py-1.5" />
          <div className="flex gap-2">
            <button onClick={addCat} className="btn-primary text-[12px] py-1.5 px-4 flex-1">Agregar categoría</button>
            <button onClick={() => setAddingCat(false)} className="btn-secondary text-[12px] py-1.5 px-3">Cancelar</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAddingCat(true)}
          className="w-full border-2 border-dashed border-black/[0.12] rounded-[12px] py-3 text-[12.5px] text-secondary hover:border-accent-blue hover:text-accent-blue transition-all flex items-center justify-center gap-2">
          <Plus size={14} /> Nueva categoría
        </button>
      )}
    </div>
  )
}

// ─── KNOWLEDGE BY PIPELINE TAB ───────────────────────────────────
// Self-contained: pipeline tabs + document upload/list + textarea per pipeline
const ACCEPTED_TYPES_KB = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']

function KnowledgeByPipelineTab({ orgId, pipelines, instructions, onChange, nombres, onNombres, nombrePorDefecto, distribuidorConfig, apagadoEn, onApagadoEn }) {
  const [activeId, setActiveId] = useState(null)
  const [files, setFiles] = useState([])
  const [uploadingFile, setUploadingFile] = useState(false)
  const [deleteModal, setDeleteModal] = useState(null)
  const fileInputRef = useRef()

  // Sync active tab when pipelines load
  useEffect(() => {
    if (pipelines.length > 0) {
      setActiveId(prev => (!prev || !pipelines.find(p => p.id === prev)) ? pipelines[0].id : prev)
    }
  }, [pipelines])

  // Load files for the active pipeline (including files with no pipelineId = global)
  useEffect(() => {
    if (!orgId || !activeId) return
    const q = query(
      collection(db, 'organizations', orgId, 'agent_files'),
      orderBy('createdAt', 'desc')
    )
    const unsub = onSnapshot(q, snap => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      // Show files for this pipeline OR files with no pipeline assigned
      setFiles(all.filter(f => f.pipelineId === activeId || !f.pipelineId))
    })
    return unsub
  }, [orgId, activeId])

  const handleUpload = async (file) => {
    if (!activeId) { toast.error('Selecciona un pipeline primero'); return }
    if (!ACCEPTED_TYPES_KB.includes(file.type)) { toast.error('Solo PDF, Word o TXT'); return }
    if (file.size > 10 * 1024 * 1024) { toast.error('Máximo 10MB'); return }
    setUploadingFile(true)
    const reader = new FileReader()
    reader.onload = async (e) => {
      try {
        const base64 = e.target.result.split(',')[1]
        const res = await fetch('/.netlify/functions/agent-manager', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'upload', orgId, fileData: base64, fileName: file.name, mimeType: file.type, pipelineId: activeId }),
        })
        const data = await res.json()
        if (data.error) throw new Error(data.error)
        toast.success('Archivo subido ✓')
      } catch (err) { toast.error('Error: ' + err.message) }
      finally { setUploadingFile(false) }
    }
    reader.readAsDataURL(file)
  }

  const handleDelete = async () => {
    if (!deleteModal) return
    try {
      await fetch('/.netlify/functions/agent-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_file', orgId, fileDocId: deleteModal.id }),
      })
      toast.success('Archivo eliminado')
      setDeleteModal(null)
    } catch { toast.error('Error al eliminar') }
  }

  if (pipelines.length === 0) {
    return (
      <div className="card p-8 text-center">
        <Brain size={32} className="text-tertiary mx-auto mb-3" strokeWidth={1.5} />
        <p className="font-semibold text-sm text-primary mb-1">Sin pipelines configurados</p>
        <p className="text-xs text-secondary">Crea un pipeline primero para cargar conocimiento por pipeline.</p>
      </div>
    )
  }

  const activePipeline = pipelines.find(p => p.id === activeId)
  const isFlowHubPipeline = activePipeline?.isFlowHubPipeline === true
  const currentInstructions = (typeof instructions === 'object' && !Array.isArray(instructions))
    ? (instructions[activeId] || '') : ''
  const handleInstructionsChange = (val) => {
    const base = (typeof instructions === 'object' && !Array.isArray(instructions)) ? instructions : {}
    onChange({ ...base, [activeId]: val })
  }

  return (
    <>
      {/* Pipeline tabs */}
      <div className="card p-1 flex gap-1">
        {pipelines.map(p => (
          <button key={p.id} onClick={() => setActiveId(p.id)}
            className={clsx(
              'flex-1 px-3 py-2 rounded-[8px] text-[12.5px] font-semibold transition-all text-center',
              activeId === p.id ? 'bg-primary text-white' : 'text-secondary hover:bg-surface-2 hover:text-primary'
            )}>
            {p.name}
          </button>
        ))}
      </div>

      {/* FlowHub pipeline — read-only, content comes from Superadmin */}
      {isFlowHubPipeline && (
        <>
          <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-[12px]">
            <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-[12.5px] text-amber-800 font-semibold mb-0.5">Conocimiento administrado por Flow Hub</p>
              <p className="text-[12px] text-amber-700 leading-relaxed">
                El contenido de este pipeline es configurado globalmente por el Superadmin. No puedes subir archivos ni editar instrucciones aquí.
              </p>
            </div>
          </div>
          {distribuidorConfig?.agentPrompt && (
            <Section title="Instrucciones globales" desc="Solo lectura — administrado por Flow Hub">
              <div className="text-[12px] text-primary bg-gray-50 border border-black/[0.08] rounded-[10px] p-4 max-h-64 overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed">
                {distribuidorConfig.agentPrompt}
              </div>
            </Section>
          )}
        </>
      )}

      {/* Regular pipeline — fully editable */}
      {!isFlowHubPipeline && (
        <>
          {/* Las mismas reglas que aplica el servidor (lib/agenteEnEmbudo):
              apagado a mano, o sin nada propio cuando hay varios embudos. */}
          {(() => {
            const apagado = apagadoEn?.[activeId] === true
            const sinNada = pipelines.length > 1
              && !currentInstructions.trim()
              && !String((instructions || {}).__default__ || '').trim()
              && !files.some(f => f.pipelineId === activeId)
            const contesta = !apagado && !sinNada
            return (
              <div className={clsx('flex items-start gap-3 p-4 rounded-[12px] border',
                contesta ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200')}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!apagado}
                  onClick={() => onApagadoEn?.({ ...(apagadoEn || {}), [activeId]: !apagado })}
                  className={clsx('relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
                    apagado ? 'bg-gray-300' : 'bg-green-500')}
                >
                  <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
                    apagado ? 'left-0.5' : 'left-[18px]')} />
                </button>
                <div>
                  <p className={clsx('text-[12.5px] font-semibold mb-0.5', contesta ? 'text-green-800' : 'text-amber-800')}>
                    {contesta
                      ? `El agente contesta en "${activePipeline?.name || ''}"`
                      : `El agente no contesta en "${activePipeline?.name || ''}"`}
                  </p>
                  <p className={clsx('text-[11.5px] leading-relaxed', contesta ? 'text-green-700' : 'text-amber-700')}>
                    {apagado
                      ? 'Lo apagaste. Los mensajes entran al inbox y los contesta una persona.'
                      : sinNada
                        ? 'Este embudo no tiene instrucciones ni documentos propios, y el agente nunca contesta con el guion de otro embudo. Los mensajes entran al inbox y los contesta una persona hasta que escribas sus instrucciones.'
                        : 'Usa solo las instrucciones y documentos de este embudo. Apágalo si quieres que aquí conteste siempre una persona.'}
                  </p>
                </div>
              </div>
            )
          })()}

          {/* Documents for this pipeline */}
          <Section title="Documentos" desc={`PDFs, Word o TXT — conocimiento específico para "${activePipeline?.name || ''}"`}>
            <div onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-black/[0.14] rounded-[14px] p-8 text-center cursor-pointer hover:border-accent-purple hover:bg-purple-50/50 transition-all">
              {uploadingFile
                ? <Zap size={28} className="text-accent-purple mx-auto mb-2 animate-bounce" />
                : <FileText size={28} className="text-tertiary mx-auto mb-2" />}
              <p className="font-semibold text-sm text-primary mb-1">
                {uploadingFile ? 'Subiendo archivo...' : 'Sube documentos al agente'}
              </p>
              <p className="text-xs text-secondary">PDF, Word, TXT · Máximo 10MB por archivo</p>
              <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.txt" className="hidden"
                onChange={e => { if (e.target.files[0]) { handleUpload(e.target.files[0]); e.target.value = '' } }} />
            </div>
            {files.length > 0 && (
              <div className="card overflow-hidden mt-1">
                <div className="px-5 py-3 border-b border-black/[0.06]">
                  <span className="font-display font-bold text-sm">Documentos ({files.length})</span>
                </div>
                <div className="divide-y divide-black/[0.04]">
                  {files.map(f => (
                    <div key={f.id} className="flex items-center gap-3 px-5 py-3">
                      <FileText size={18} className={clsx('flex-shrink-0',
                        f.mimeType === 'application/pdf' ? 'text-red-400' : 'text-blue-400')} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-primary truncate">{f.name}</p>
                        <p className="text-[10px] text-tertiary">
                          {(f.size / 1024).toFixed(0)} KB · {f.status === 'processing' ? '⏳ Procesando...' : '✓ Listo'}
                        </p>
                      </div>
                      <button onClick={() => setDeleteModal(f)}
                        className="text-tertiary hover:text-red-500 transition-colors p-1.5 rounded-lg hover:bg-red-50">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Section>

          {/* Manual instructions for this pipeline */}
          <Section title="Nombre del agente" desc={`Con quién habla la gente en "${activePipeline?.name || ''}"`}>
            <input
              value={(nombres && activeId && nombres[activeId]) || ''}
              onChange={e => onNombres?.({ ...(nombres || {}), [activeId]: e.target.value })}
              placeholder={nombrePorDefecto || 'Sofía'}
              className="input text-[13px]"
            />
            <p className="text-[11.5px] text-gray-500 mt-1.5">
              Si lo dejas vacío usa “{nombrePorDefecto || 'Sofía'}”, el nombre general.
              Con varias marcas en la misma cuenta conviene que cada una tenga el suyo.
            </p>
          </Section>

          <Section title="Instrucciones manuales" desc={`Texto libre que el agente usa como contexto para "${activePipeline?.name || ''}"`}>
            <textarea
              value={currentInstructions}
              onChange={e => handleInstructionsChange(e.target.value)}
              placeholder={`Instrucciones para "${activePipeline?.name || ''}"...\n\nEj: Cuando el lead pregunte por precios, menciona siempre el plan de financiamiento.`}
              rows={8}
              className="input text-[13px] leading-relaxed resize-none font-mono"
            />
            <p className="text-[11px] text-tertiary">
              Estas instrucciones se agregan al prompt solo cuando el agente atiende leads de este pipeline.
            </p>
          </Section>
        </>
      )}

      {deleteModal && (
        <DeleteFileModal file={deleteModal} onConfirm={handleDelete} onCancel={() => setDeleteModal(null)} />
      )}
    </>
  )
}

// ─── PROBAR LA AGENDA ────────────────────────────────────────────
/* Lo que el agente ve en los próximos 14 días, con el motivo de cada día
 * vacío. Sirve para saber si «no hay lugar» es verdad o es la configuración
 * (el horario guardado, o un evento de todo el día en Google Calendar).
 * Lee la versión guardada: los cambios sin guardar no cuentan. */
function ProbarAgenda({ orgId, pipelineId }) {
  const [res, setRes] = useState(null)
  const [cargando, setCargando] = useState(false)
  const probar = async () => {
    setCargando(true)
    try {
      const r = await fetch('/.netlify/functions/agent-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'probar_agenda', orgId, pipelineId, dias: 14 }),
      })
      const d = await r.json()
      if (!r.ok || d.error) throw new Error(d.error || `HTTP ${r.status}`)
      setRes(d)
    } catch (e) {
      toast.error('No se pudo leer la agenda: ' + e.message)
    } finally {
      setCargando(false)
    }
  }
  return (
    <Section title="Probar la agenda" desc="Lo que el agente ve en los próximos 14 días, con la versión guardada">
      <button onClick={probar} disabled={cargando || !orgId}
        className="self-start px-3.5 py-2 rounded-btn bg-accent-blue text-white text-[13px] font-bold disabled:opacity-50">
        {cargando ? 'Leyendo la agenda…' : 'Probar la agenda'}
      </button>
      {res && (
        <div className="mt-3 flex flex-col gap-1.5">
          <p className="text-[11.5px] text-secondary">
            Zona {res.tz} · citas de {res.duracion} min · respiro de {res.buffer} min
          </p>
          {res.dias.map(d => (
            <div key={d.fecha} className={clsx('rounded-[10px] border px-3 py-2 text-[12.5px]',
              d.huecos.length ? 'border-black/[0.08]' : d.motivo?.id === 'cerrado' ? 'border-black/[0.08] bg-surface-2' : 'border-red-200 bg-red-50')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-primary capitalize">{d.nombre}</span>
                <span className="text-[11px] text-tertiary">
                  {d.atiende ? `atiende ${d.atiende}` : 'cerrado'} · Google {d.ocupadoGoogle} · FlowHub {d.ocupadoFlowHub}
                </span>
              </div>
              {d.huecos.length
                ? <p className="text-secondary mt-0.5">{d.huecos.length} horarios: {d.huecos.slice(0, 8).join(', ')}{d.huecos.length > 8 ? '…' : ''}</p>
                : <p className={clsx('mt-0.5', d.motivo?.id === 'cerrado' ? 'text-tertiary' : 'text-red-700 font-semibold')}>Sin lugar: {d.motivo?.texto}</p>}
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

// ─── SCORING TAB ─────────────────────────────────────────────────
function ScoringTab({ pipelines, scoring, onChange, distribuidorConfig }) {
  const [activePipelineTab, setActivePipelineTab] = useState(pipelines[0]?.id || null)

  const activePipeline = pipelines.find(p => p.id === activePipelineTab)
  const isFlowHubPipeline = activePipeline?.isFlowHubPipeline === true
  const pipelineScoring = Array.isArray(scoring[activePipelineTab])
    ? scoring[activePipelineTab]
    : DEFAULT_AGENT_SCORING

  if (pipelines.length === 0) {
    return (
      <div className="card p-8 text-center">
        <BarChart2 size={32} className="text-tertiary mx-auto mb-3" strokeWidth={1.5} />
        <p className="font-semibold text-sm text-primary mb-1">Sin pipelines configurados</p>
        <p className="text-xs text-secondary">Crea un pipeline primero para configurar su scoring.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Pipeline tabs */}
      <div className="card p-1 flex gap-1">
        {pipelines.map(p => (
          <button key={p.id} onClick={() => setActivePipelineTab(p.id)}
            className={clsx(
              'flex-1 px-3 py-2 rounded-[8px] text-[12.5px] font-semibold transition-all text-center',
              activePipelineTab === p.id
                ? 'bg-primary text-white'
                : 'text-secondary hover:bg-surface-2 hover:text-primary'
            )}>
            <div>{p.name}</div>
            <div className={clsx('text-[10px] font-normal mt-0.5',
              activePipelineTab === p.id ? 'text-white/70' : 'text-tertiary')}>
              {PURPOSE_LABELS[p.purpose] || p.purpose || 'Pipeline'}
            </div>
          </button>
        ))}
      </div>

      {/* FlowHub pipeline → read-only global distribuidor scoring */}
      {isFlowHubPipeline && distribuidorConfig?.scoringSignals?.length > 0 && (
        <DistribuidorScoringReadOnly signals={distribuidorConfig.scoringSignals} />
      )}
      {isFlowHubPipeline && !distribuidorConfig?.scoringSignals?.length && (
        <div className="card p-8 text-center">
          <BarChart2 size={32} className="text-tertiary mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-semibold text-sm text-primary mb-1">Sin señales configuradas</p>
          <p className="text-xs text-secondary">El Superadmin no ha configurado señales de scoring para distribuidores todavía.</p>
        </div>
      )}

      {/* Regular pipeline → fully editable category/subcategory/signal scoring */}
      {!isFlowHubPipeline && (
        <PanelMarkdown
          titulo="Cargar el scoring pegando texto"
          ayuda="Pega el scoring escrito y se llena solo: categorías con su tope, subcategorías y cada señal con su peso. El signo delante del número decide si suma o resta. Reemplaza el scoring de este embudo."
          ejemplo={EJEMPLO_SCORING}
          textoActual={escribirScoring(pipelineScoring)}
          leer={leerScoring}
          resumen={r => {
            const subs = r.categorias.reduce((s, c) => s + c.subcategories.length, 0)
            const señales = r.categorias.reduce((s, c) => s + c.subcategories.reduce((t, x) => t + x.signals.length, 0), 0)
            const total = r.categorias.reduce((s, c) => s + (c.tope || 0), 0)
            return (
              <>
                {r.categorias.length} categorías, {subs} subcategorías, {señales} señales.
                {' '}Los topes suman <strong>{total}</strong> de 100.
              </>
            )
          }}
          onAplicar={r => onChange({ ...scoring, [activePipelineTab]: r.categorias })}
        />
      )}

      {!isFlowHubPipeline && (
        <PipelineScoringEditor
          data={pipelineScoring}
          onChange={newData => onChange({ ...scoring, [activePipelineTab]: newData })}
        />
      )}
    </div>
  )
}

// ─── PRODUCTS TAB ────────────────────────────────────────────────
/* Minutos con atajos y campo libre.
 *
 * Los atajos cubren lo habitual; el campo es para el resto. Sin él, un
 * consultorio que trabaja de 25 en 25 tenía que elegir el valor más parecido
 * y vivir con una agenda que no es la suya.
 */

/* Qué productos ve el agente, por embudo.
 *
 * Antes era una lista única para toda la cuenta. Con varios embudos daba una
 * lista larguísima donde parecía que todo estaba habilitado para todos, que
 * no es lo que pasaba ni lo que se quería.
 *
 * Ahora cada embudo elige del catálogo general, y los productos que son suyos
 * aparecen aparte: esos no se eligen, los usa siempre —si alguien los creó
 * para ese embudo, es porque los quiere ahí—. Y los productos de OTROS
 * embudos no se listan: no hay nada que decidir sobre ellos.
 */
function ProductsTab({ pipelines = [], enabledPorEmbudo = {}, legadoIds = [], onChange }) {
  const { products, loading } = useProducts()
  const [embudo, setEmbudo] = useState(pipelines[0]?.id || null)

  const activos = products.filter(p => (p.status || 'active') === 'active')
  const propios = activos.filter(p => p.pipelineId && p.pipelineId === embudo)
  const comunes = activos.filter(p => !p.pipelineId)

  // Sin lista propia todavía, vale la que había para toda la cuenta.
  const habilitados = enabledPorEmbudo[embudo] ?? legadoIds ?? []

  const toggle = (id) => {
    const siguiente = habilitados.includes(id)
      ? habilitados.filter(pid => pid !== id)
      : [...habilitados, id]
    onChange({ ...enabledPorEmbudo, [embudo]: siguiente })
  }

  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <div className="w-5 h-5 border-2 border-black/10 border-t-accent-purple rounded-full animate-spin" />
    </div>
  )

  if (activos.length === 0) return (
    <div className="card p-8 text-center">
      <Package size={32} className="text-tertiary mx-auto mb-3" />
      <p className="text-sm font-semibold text-primary mb-1">Sin productos en el catálogo</p>
      <p className="text-xs text-secondary">Crea productos en la sección Catálogo primero.</p>
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      {pipelines.length > 1 && (
        <div className="card p-1 flex gap-1">
          {pipelines.map(p => (
            <button key={p.id} onClick={() => setEmbudo(p.id)}
              className={clsx(
                'flex-1 px-3 py-2 rounded-[8px] text-[12.5px] font-semibold transition-all text-center',
                embudo === p.id ? 'bg-primary text-white' : 'text-secondary hover:bg-surface-2 hover:text-primary'
              )}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-start gap-3 p-4 bg-purple-50 border border-purple-200 rounded-[12px]">
        <Package size={16} className="text-purple-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[12.5px] text-purple-800 font-semibold mb-0.5">
            Productos que ve el agente{pipelines.length > 1 ? ' de este embudo' : ''}
          </p>
          <p className="text-[11.5px] text-purple-700 leading-relaxed">
            Asocia leads a estos productos durante la conversación, según los problemas que cada uno resuelve. Lo que elijas acá no afecta a los otros embudos.
          </p>
        </div>
      </div>

      {propios.length > 0 && (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-tertiary mt-1">
            De este embudo — siempre disponibles
          </p>
          <div className="flex flex-col gap-2">
            {propios.map(product => (
              <ProductoHabilitable key={product.id} product={product} fijo />
            ))}
          </div>
        </>
      )}

      <p className="text-[11px] font-semibold uppercase tracking-wide text-tertiary mt-1">
        Del catálogo general — elige cuáles
      </p>
      {comunes.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-[12.5px] text-secondary">
            No hay productos en el catálogo general. Todos pertenecen a algún embudo.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {comunes.map(product => (
            <ProductoHabilitable key={product.id} product={product}
              activo={habilitados.includes(product.id)}
              onToggle={() => toggle(product.id)} />
          ))}
        </div>
      )}

      <div className="text-[11px] text-secondary text-center pt-1">
        {habilitados.length === 0 && propios.length === 0
          ? 'Sin elegir ninguno, el agente usa todo el catálogo general.'
          : `${propios.length + habilitados.length} producto${propios.length + habilitados.length !== 1 ? 's' : ''} disponible${propios.length + habilitados.length !== 1 ? 's' : ''} para este agente`}
      </div>
    </div>
  )
}

/* Una fila del catálogo. `fijo` es para los productos del propio embudo: se
 * muestran marcados y sin interacción, porque no hay nada que decidir. */
function ProductoHabilitable({ product, activo = false, onToggle, fijo = false }) {
  const encendido = fijo || activo
  const badge = {
    product: { label: 'Producto', color: '#0066ff' },
    service: { label: 'Servicio', color: '#7c3aed' },
    subscription_monthly: { label: 'Susc. mensual', color: '#00b8d9' },
    subscription_annual: { label: 'Susc. anual', color: '#00c853' },
  }[product.type] || { label: product.type, color: '#8e8e93' }

  const contenido = (
    <div className="flex items-start gap-3">
      <div className={clsx('w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all',
        encendido ? 'border-accent-blue bg-accent-blue' : 'border-black/20')}>
        {encendido && <CheckCircle2 size={12} className="text-white" strokeWidth={3} />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-[13px] text-primary">{product.name}</span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
            style={{ background: badge.color + '18', color: badge.color }}>{badge.label}</span>
          {product.durationDays > 0 && (
            <span className="text-[10px] text-secondary flex items-center gap-0.5">
              <Clock size={10} /> {product.durationDays} días
            </span>
          )}
        </div>
        {product.description && (
          <p className="text-[11.5px] text-secondary mt-0.5 line-clamp-1">{product.description}</p>
        )}
        {product.problemTags?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {product.problemTags.map((tag, i) => (
              <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-surface-2 border border-black/[0.08] text-secondary">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="text-right flex-shrink-0">
        <span className="font-display font-bold text-sm text-primary">
          {product.currency} {Number(product.price).toLocaleString()}
        </span>
      </div>
    </div>
  )

  if (fijo) return (
    <div className="card p-4 border-2 border-accent-blue/30 bg-blue-50/30">{contenido}</div>
  )
  return (
    <button type="button" onClick={onToggle} aria-pressed={activo}
      className={clsx('card p-4 text-left w-full transition-all border-2',
        activo ? 'border-accent-blue bg-blue-50/50' : 'border-transparent hover:border-black/[0.1]')}>
      {contenido}
    </button>
  )
}

// ─── RESOURCE TYPE CONFIG ─────────────────────────────────────────
const RESOURCE_TYPES = [
  { value: 'video',   label: 'Video',   icon: Video,  color: '#ef4444', accept: 'video/*' },
  { value: 'imagen',  label: 'Imagen',  icon: Image,  color: '#0066ff', accept: 'image/*' },
  { value: 'enlace',  label: 'Enlace',  icon: Link,   color: '#00875a', accept: null      },
  { value: 'archivo', label: 'Archivo', icon: File,   color: '#7c3aed', accept: '*/*'     },
]

// ─── RESOURCES TAB ────────────────────────────────────────────────
function ResourcesTab({ orgId }) {
  const [resources, setResources] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', type: 'video', url: '', whenToShare: '' })
  const [file, setFile] = useState(null)
  const [sizeWarning, setSizeWarning] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [deletingId, setDeletingId] = useState(null)
  const fileInputRef = useRef()

  useEffect(() => {
    if (!orgId) return
    const unsub = onSnapshot(
      query(collection(db, 'organizations', orgId, 'agent_resources'), orderBy('createdAt', 'desc')),
      snap => { setResources(snap.docs.map(d => ({ id: d.id, ...d.data() }))); setLoading(false) },
      () => setLoading(false)
    )
    return unsub
  }, [orgId])

  const resetForm = () => { setForm({ name: '', type: 'video', url: '', whenToShare: '' }); setFile(null); setSizeWarning(null); setShowForm(false); setProgress(0) }

  const activeType = RESOURCE_TYPES.find(t => t.value === form.type)
  const isLink = form.type === 'enlace'

  const handleAdd = async () => {
    if (!form.name.trim()) return toast.error('El nombre es obligatorio')
    if (isLink && !form.url.trim()) return toast.error('El enlace es obligatorio')
    if (!isLink && !file) return toast.error('Selecciona un archivo')
    if (sizeWarning) return toast.error('Reduce el tamaño del video antes de subirlo')
    setUploading(true)
    try {
      let url = form.url.trim()
      let fileName = ''
      let fileSize = 0
      let storagePath = null
      if (!isLink && file) {
        storagePath = `organizations/${orgId}/agent_resources/${Date.now()}_${file.name}`
        const storageRef = ref(storage, storagePath)
        await new Promise((resolve, reject) => {
          const task = uploadBytesResumable(storageRef, file, { contentType: file.type })
          task.on('state_changed',
            snap => setProgress(Math.round(snap.bytesTransferred / snap.totalBytes * 100)),
            reject,
            async () => { url = await getDownloadURL(task.snapshot.ref); resolve() }
          )
        })
        fileName = file.name
        fileSize = file.size
      }
      await addDoc(collection(db, 'organizations', orgId, 'agent_resources'), {
        name: form.name.trim(),
        type: form.type,
        url,
        whenToShare: form.whenToShare.trim() || null,
        fileName: fileName || null,
        fileSize: fileSize || null,
        storagePath,
        createdAt: serverTimestamp(),
      })
      toast.success('Recurso agregado ✓')
      resetForm()
    } catch (err) {
      toast.error('Error al subir: ' + err.message)
    } finally {
      setUploading(false)
      setProgress(0)
    }
  }

  const handleDelete = async (resource) => {
    setDeletingId(resource.id)
    try {
      // Delete from Storage if it was uploaded
      if (resource.storagePath) {
        try { await deleteObject(ref(storage, resource.storagePath)) } catch {}
      }
      await deleteDoc(doc(db, 'organizations', orgId, 'agent_resources', resource.id))
      toast.success('Recurso eliminado')
    } catch (err) {
      toast.error('Error al eliminar')
    } finally {
      setDeletingId(null)
    }
  }

  const fmt = (bytes) => {
    if (!bytes) return ''
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
    return `${Math.round(bytes / 1024)} KB`
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Info banner */}
      <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-[12px]">
        <Folder size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[12.5px] text-amber-800 font-semibold mb-0.5">Recursos para el Agente</p>
          <p className="text-[11.5px] text-amber-700 leading-relaxed">
            Agrega videos, imágenes, enlaces y archivos. Define cuándo compartir cada uno — el agente seguirá esa instrucción durante la conversación.
          </p>
        </div>
      </div>

      {/* Add button / form */}
      {!showForm ? (
        <button onClick={() => setShowForm(true)}
          className="w-full border-2 border-dashed border-black/[0.12] rounded-[12px] py-3.5 text-[12.5px] text-secondary hover:border-accent-blue hover:text-accent-blue transition-all flex items-center justify-center gap-2">
          <Plus size={14} /> Agregar recurso
        </button>
      ) : (
        <div className="card p-4 flex flex-col gap-3 border-2 border-accent-blue/30">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold text-primary">Nuevo recurso</span>
            <button onClick={resetForm} className="text-tertiary hover:text-primary p-1"><X size={14} /></button>
          </div>

          {/* Type selector */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wide text-tertiary block mb-1.5">Tipo</label>
            <div className="flex gap-2">
              {RESOURCE_TYPES.map(t => (
                <button key={t.value} onClick={() => { setForm(f => ({ ...f, type: t.value, url: '' })); setFile(null); setSizeWarning(null) }}
                  className={clsx(
                    'flex-1 flex flex-col items-center gap-1 py-2.5 rounded-[10px] border-2 text-[11px] font-semibold transition-all',
                    form.type === t.value ? 'border-current' : 'border-transparent bg-surface-2 text-secondary hover:border-black/10'
                  )}
                  style={form.type === t.value ? { borderColor: t.color, color: t.color, background: t.color + '12' } : {}}>
                  <t.icon size={16} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Name */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wide text-tertiary block mb-1.5">Nombre del recurso</label>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder={`Ej: Video de presentación del producto, Catálogo ${new Date().getFullYear()}...`}
              className="input text-[13px] py-2" />
            <p className="text-[10.5px] text-tertiary mt-1">Usa un nombre descriptivo para identificar el recurso</p>
          </div>

          {/* When to share */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wide text-tertiary block mb-1.5">¿Cuándo compartirlo? <span className="normal-case font-normal text-tertiary/70">(recomendado)</span></label>
            <textarea
              value={form.whenToShare}
              onChange={e => setForm(f => ({ ...f, whenToShare: e.target.value }))}
              placeholder="Ej: Cuando el lead pida ver cómo funciona el producto o solicite una demostración"
              rows={2}
              className="input text-[12.5px] leading-relaxed resize-none"
            />
            <p className="text-[10.5px] text-tertiary mt-1">El agente compartirá este recurso exactamente cuando se cumpla esta condición</p>
          </div>

          {/* URL input (for links) or file upload */}
          {isLink ? (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wide text-tertiary block mb-1.5">URL del enlace</label>
              <input value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                placeholder="https://..." className="input text-[13px] py-2" />
            </div>
          ) : (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wide text-tertiary block mb-1.5">Archivo</label>
              <input ref={fileInputRef} type="file" accept={activeType?.accept} className="hidden"
                onChange={e => {
                  const f = e.target.files[0] || null
                  setFile(f)
                  // Validar tamaño para videos
                  if (f && form.type === 'video') {
                    const mb = f.size / 1024 / 1024
                    if (mb > 16) setSizeWarning(mb)
                    else setSizeWarning(null)
                  } else {
                    setSizeWarning(null)
                  }
                  // Auto-rellenar nombre con el nombre del archivo si está vacío
                  if (f && !form.name.trim()) {
                    const nameWithoutExt = f.name.replace(/\.[^/.]+$/, '')
                    setForm(prev => ({ ...prev, name: nameWithoutExt }))
                  }
                }} />
              {file ? (
                <div className="flex flex-col gap-1.5">
                  <div className={clsx(
                    'flex items-center gap-2 p-3 rounded-[8px] border',
                    sizeWarning ? 'bg-red-50 border-red-300' : 'bg-surface-2 border-black/[0.08]'
                  )}>
                    <activeType.icon size={14} style={{ color: sizeWarning ? '#ef4444' : activeType.color }} className="flex-shrink-0" />
                    <span className="text-[12px] text-primary flex-1 min-w-0 truncate">{file.name}</span>
                    <span className={clsx('text-[10px] flex-shrink-0 font-semibold', sizeWarning ? 'text-red-500' : 'text-secondary')}>{fmt(file.size)}</span>
                    <button onClick={() => { setFile(null); setSizeWarning(null); fileInputRef.current.value = '' }} className="text-tertiary hover:text-red-500 p-0.5">
                      <X size={12} />
                    </button>
                  </div>
                  {sizeWarning && (
                    <div className="flex items-start gap-2 p-2.5 bg-red-50 border border-red-200 rounded-[8px]">
                      <AlertTriangle size={13} className="text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11.5px] font-semibold text-red-700">Video demasiado grande ({sizeWarning.toFixed(1)} MB)</p>
                        <p className="text-[11px] text-red-600 leading-relaxed mt-0.5">
                          El límite recomendado es <strong>16 MB</strong> para garantizar entrega en WhatsApp, Messenger e Instagram.
                          Comprime el video antes de subirlo — puedes usar <strong>HandBrake</strong> (gratis) o <strong>Clideo.com</strong>.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button onClick={() => fileInputRef.current?.click()}
                  className="w-full flex flex-col items-center gap-1 p-3 bg-surface-2 border-2 border-dashed border-black/[0.12] rounded-[8px] text-[12px] text-secondary hover:border-black/25 transition-all">
                  <span className="flex items-center gap-2"><Upload size={14} /> Seleccionar archivo</span>
                  {form.type === 'video' && (
                    <span className="text-[10.5px] text-tertiary">Máximo recomendado: 16 MB · MP4</span>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Progress bar */}
          {uploading && !isLink && (
            <div className="flex flex-col gap-1">
              <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                <div className="h-full bg-accent-blue rounded-full transition-all" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-[10.5px] text-secondary text-right">{progress}%</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <button onClick={resetForm} className="btn-secondary text-[12.5px] py-2 px-4">Cancelar</button>
            <button onClick={handleAdd} disabled={uploading || !form.name.trim() || (isLink ? !form.url.trim() : !file) || !!sizeWarning}
              className="btn-primary text-[12.5px] py-2 px-4 flex-1 flex items-center justify-center gap-1.5 disabled:opacity-40">
              {uploading
                ? <><div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />{isLink ? 'Guardando...' : `Subiendo ${progress}%`}</>
                : <><Plus size={13} /> Agregar recurso</>}
            </button>
          </div>
        </div>
      )}

      {/* Resources list */}
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="w-5 h-5 border-2 border-black/10 border-t-accent-purple rounded-full animate-spin" />
        </div>
      ) : resources.length === 0 ? (
        <div className="card p-8 text-center">
          <Folder size={32} className="text-tertiary mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-semibold text-sm text-primary mb-1">Sin recursos todavía</p>
          <p className="text-xs text-secondary">Agrega videos, imágenes, enlaces o archivos para que el agente pueda compartirlos.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {resources.map(r => {
            const typeConf = RESOURCE_TYPES.find(t => t.value === r.type) || RESOURCE_TYPES[3]
            const Icon = typeConf.icon
            return (
              <div key={r.id} className="card px-4 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-[8px] flex items-center justify-center flex-shrink-0"
                  style={{ background: typeConf.color + '15' }}>
                  <Icon size={16} style={{ color: typeConf.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-primary truncate">{r.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                      style={{ background: typeConf.color + '18', color: typeConf.color }}>{typeConf.label}</span>
                    {r.fileName && <span className="text-[10.5px] text-tertiary truncate">{r.fileName}</span>}
                    {r.fileSize && <span className="text-[10px] text-tertiary flex-shrink-0">{fmt(r.fileSize)}</span>}
                  </div>
                  {r.whenToShare && (
                    <p className="text-[10.5px] text-tertiary mt-1 line-clamp-1" title={r.whenToShare}>
                      Compartir: {r.whenToShare}
                    </p>
                  )}
                </div>
                <a href={r.url} target="_blank" rel="noopener noreferrer"
                  className="p-1.5 rounded-[6px] text-tertiary hover:text-accent-blue hover:bg-blue-50 transition-colors flex-shrink-0">
                  <ExternalLink size={13} />
                </a>
                <button onClick={() => handleDelete(r)} disabled={deletingId === r.id}
                  className="p-1.5 rounded-[6px] text-tertiary hover:text-red-500 hover:bg-red-50 transition-colors flex-shrink-0 disabled:opacity-40">
                  {deletingId === r.id
                    ? <div className="w-3.5 h-3.5 border border-red-300 border-t-red-500 rounded-full animate-spin" />
                    : <Trash2 size={13} />}
                </button>
              </div>
            )
          })}
          <p className="text-[10.5px] text-tertiary text-center pt-1">
            {resources.length} recurso{resources.length !== 1 ? 's' : ''} disponible{resources.length !== 1 ? 's' : ''} para el agente
          </p>
        </div>
      )}
    </div>
  )
}

// ─── DELETE FILE MODAL ────────────────────────────────────────────
function DeleteFileModal({ file, onConfirm, onCancel }) {
  const [input, setInput] = useState('')
  const confirmed = input.trim().toUpperCase() === 'ELIMINAR'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-surface rounded-[18px] shadow-[0_24px_80px_rgba(0,0,0,0.18)] w-full max-w-sm border border-black/[0.08] p-6">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle size={18} className="text-red-500 flex-shrink-0" />
          <h3 className="font-display font-bold text-[15px]">¿Eliminar archivo?</h3>
        </div>
        <p className="text-[12.5px] text-secondary mb-1">
          Vas a eliminar <strong className="text-primary">"{file.name}"</strong> de la base de conocimiento. Esta acción no se puede deshacer.
        </p>
        <p className="text-[12px] text-red-600 mb-3">Escribe <strong>ELIMINAR</strong> para confirmar.</p>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="ELIMINAR"
          className="input text-sm mb-4 font-mono tracking-widest" autoFocus />
        <div className="flex gap-2">
          <button onClick={onCancel} className="btn-secondary flex-1">Cancelar</button>
          <button onClick={onConfirm} disabled={!confirmed}
            className="flex-1 py-2 px-4 rounded-[10px] bg-red-500 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors">
            Eliminar
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── DISTRIBUIDOR SCORING READ-ONLY VIEW ─────────────────────────
function DistribuidorScoringReadOnly({ signals }) {
  const total = signals.reduce((s, c) => s + (c.tope || 0), 0)
  return (
    <div>
      <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-[12px] mb-4">
        <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[12.5px] text-amber-800 font-semibold mb-0.5">Señales administradas globalmente</p>
          <p className="text-[11.5px] text-amber-700 leading-relaxed">
            Estas señales de scoring son configuradas por Flow Hub para todos los distribuidores. El agente IA las usa automáticamente en cada conversación.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3">
        <span className="font-display font-bold text-sm">Señales de Scoring del Agente IA</span>
        <span className={clsx(
          'text-[11px] font-bold px-2.5 py-1 rounded-full',
          total === 100
            ? 'bg-green-100 text-green-700 border border-green-200'
            : 'bg-red-100 text-red-600 border border-red-200'
        )}>
          {total} / 100 pts {total === 100 ? '✓' : '⚠'}
        </span>
      </div>

      <div className="space-y-3">
        {signals.map((cat, ci) => (
          <div key={cat.id || ci} className="border border-black/[0.08] rounded-[12px] overflow-hidden bg-white">
            <div className="flex items-center gap-2 px-4 py-3 bg-gray-50 border-b border-black/[0.06]">
              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color || '#8e8e93' }} />
              <span className="font-semibold text-[13px] text-primary flex-1">{cat.label}</span>
              <span className="text-[11px] text-secondary font-medium">Tope: {cat.tope} pts</span>
            </div>
            {(cat.subcategories || []).map((sub, si) => (
              <div key={sub.id || si} className="px-4 py-3 border-b border-black/[0.04] last:border-0">
                <p className="text-[12px] font-semibold text-secondary mb-2">{sub.label} <span className="font-normal text-tertiary">({sub.tope} pts)</span></p>
                <div className="space-y-1.5">
                  {(sub.signals || []).map((sig, sgi) => (
                    <div key={sig.id || sgi} className="flex items-start gap-2">
                      <span className={clsx(
                        'flex-shrink-0 text-[10px] font-bold mt-0.5 px-1.5 py-0.5 rounded',
                        sig.type === 'down' || sig.weight < 0
                          ? 'bg-red-100 text-red-600'
                          : 'bg-green-100 text-green-700'
                      )}>
                        {sig.weight >= 0 ? `+${sig.weight}` : sig.weight}
                      </span>
                      <span className="text-[12px] text-primary leading-snug">{sig.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────
export default function Agent() {
  const { org } = useAuthStore()
  const [activeTab, setActiveTab] = useState('identity')
  const [saving, setSaving] = useState(false)
  const [featureFlags, setFeatureFlags] = useState({})

  useEffect(() => {
    const unsub = onSnapshot(doc(db, '_global_config', 'feature_flags'), snap => {
      if (snap.exists()) setFeatureFlags(snap.data())
    })
    return unsub
  }, [])
  const [syncing, setSyncing] = useState(false)
  const [files, setFiles] = useState([])
  const [pipelines, setPipelines] = useState([])
  const [uploadingFile, setUploadingFile] = useState(false)
  const [deleteModal, setDeleteModal] = useState(null)
  const [distribuidorConfig, setDistribuidorConfig] = useState(null)
  const fileInputRef = useRef()

  const [config, setConfig] = useState({
    agentName: 'Sofía',
    responseDelay: 3,
    customInstructions: {},
    agentNames: {},
    // { [pipelineId]: true } — embudos donde el agente no contesta aunque
    // tenga instrucciones. Ver netlify/functions/lib/agenteEnEmbudo.js.
    agenteApagadoEn: {},
    enabledProductIds: [],
    // Por embudo. La lista vieja de arriba se conserva como respaldo para las
    // cuentas que la tenían antes de que esto se separara.
    enabledProducts: {},
    scoring: {},
    meetingBuffer: 15,
    // Lo que cada embudo quiera distinto. Lo que no declare, lo hereda.
    agendaPorEmbudo: {},
    scoreOnBooking: 25,
    workingHours: null,
    slotStep: 30,
    meetingDuration: 30,
    followUp: {
      enabled: false,
      delayMinutes: 60,
      maxFollowUps: 1,
    },
    /* Bandera propia, separada de `followUp`: ese interruptor quedó encendido
       en varias cuentas cuando el cron viejo corría en Railway, y reusarlo
       habría puesto a escribirle a clientes reales en el primer despliegue.
       Ésta nace apagada para todos. */
    /* Nace apagado: encenderlo cambia cómo se contesta el PRIMER mensaje de
       todos los leads nuevos, que es lo más delicado que hace el agente. */
    conmutador: {
      activo: false,
      instrucciones: '',
    },
    seguimiento: {
      activo: false,
      horasAntesDeCerrar: 6,
      maxIntentos: 2,
      horasEntreIntentos: 24,
      descartar: false,
      usarAgente: true,
    },
  })

  const set = (k, v) => setConfig(c => ({ ...c, [k]: v }))

  /* La agenda que se está editando: la de toda la organización, o la de un
   * embudo concreto. Un embudo hereda campo por campo lo que no declare, así
   * que uno que solo cambia el horario no tiene que repetir el respiro ni la
   * duración. El backend resuelve la herencia igual, en configDeAgenda. */
  const [embudoAgenda, setEmbudoAgenda] = useState('')
  const propioDelEmbudo = embudoAgenda ? (config.agendaPorEmbudo?.[embudoAgenda] || {}) : null
  const esPropio = (campo) =>
    propioDelEmbudo != null && propioDelEmbudo[campo] !== undefined && propioDelEmbudo[campo] !== null
  const marcaAgenda = (campo) => (esPropio(campo) ? ' · propio' : '')
  const valorAgenda = (campo, porOmision) => {
    if (esPropio(campo)) return propioDelEmbudo[campo]
    return config[campo] ?? porOmision
  }
  const setAgenda = (campo, valor) => {
    if (!embudoAgenda) return set(campo, valor)
    set('agendaPorEmbudo', {
      ...(config.agendaPorEmbudo || {}),
      [embudoAgenda]: { ...(config.agendaPorEmbudo?.[embudoAgenda] || {}), [campo]: valor },
    })
  }

  // Load pipelines from Firestore
  useEffect(() => {
    if (!org?.id) return
    const unsub = onSnapshot(
      query(collection(db, 'organizations', org.id, 'pipelines'), orderBy('createdAt', 'asc')),
      snap => setPipelines(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
    return unsub
  }, [org?.id])

  // Load agent config from Firestore
  useEffect(() => {
    if (!org?.id) return
    const unsub = onSnapshot(doc(db, 'organizations', org.id, 'settings', 'agent'), snap => {
      if (snap.exists()) {
        const data = snap.data()
        setConfig(c => ({
          ...c,
          agentName: data.agentName ?? c.agentName,
          agentNames: data.agentNames ?? c.agentNames,
          agenteApagadoEn: data.agenteApagadoEn ?? c.agenteApagadoEn,
          responseDelay: data.responseDelay ?? c.responseDelay,
          customInstructions: (data.customInstructions !== undefined)
            ? (typeof data.customInstructions === 'object' && !Array.isArray(data.customInstructions)
                ? data.customInstructions
                : {})
            : c.customInstructions,
          enabledProductIds: data.enabledProductIds ?? c.enabledProductIds,
          enabledProducts: data.enabledProducts ?? c.enabledProducts,
          scoring: data.scoring ?? c.scoring,
          meetingBuffer: data.meetingBuffer ?? c.meetingBuffer,
          agendaPorEmbudo: data.agendaPorEmbudo ?? c.agendaPorEmbudo,
          scoreOnBooking: data.scoreOnBooking ?? c.scoreOnBooking,
          workingHours: data.workingHours ?? c.workingHours,
          slotStep: data.slotStep ?? c.slotStep,
          meetingDuration: data.meetingDuration ?? c.meetingDuration,
          assistantId: data.assistantId,
          followUp: data.followUp ?? c.followUp,
          conmutador: { ...c.conmutador, ...(data.conmutador || {}) },
          seguimiento: { ...c.seguimiento, ...(data.seguimiento || {}) },
        }))
      }
    })
    return unsub
  }, [org?.id])

  // Load global distribuidor config (prompt + scoring signals set by Superadmin)
  useEffect(() => {
    if (!org?.isDistribuidor) return
    const unsub = onSnapshot(doc(db, 'flowhub_config', 'distribuidor_niveles'), snap => {
      setDistribuidorConfig(snap.exists() ? snap.data() : null)
    })
    return unsub
  }, [org?.isDistribuidor])

  const handleSave = async () => {
    setSaving(true)
    try {
      // Firestore rechaza undefined — filtrar antes de guardar
      const cleanConfig = Object.fromEntries(
        Object.entries({ ...config, updatedAt: serverTimestamp() })
          .filter(([, v]) => v !== undefined)
      )
      await setDoc(
        doc(db, 'organizations', org.id, 'settings', 'agent'),
        cleanConfig,
        { merge: true }
      )
      setSyncing(true)
      const res = await fetch('/.netlify/functions/agent-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync', orgId: org.id, config }),
      })
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      toast.success('Agente actualizado y sincronizado ✓')
    } catch (err) {
      toast.error('Error: ' + err.message)
    } finally { setSaving(false); setSyncing(false) }
  }



  return (
    <div className="h-full flex flex-col overflow-hidden">

      {/* TOPBAR */}
      <div className="bg-surface border-b border-black/[0.08] px-5 h-14 flex items-center gap-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md flex items-center justify-center bg-purple-50 text-accent-purple">
            <Bot size={14} />
          </div>
          <h1 className="font-display font-bold text-[15px] tracking-tight">Agente IA</h1>
          {config.assistantId && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-50 border border-green-200 text-green-700">
              ● Activo
            </span>
          )}
        </div>
        <div className="ml-auto flex gap-2 items-center">
          {syncing && (
            <div className="flex items-center gap-1.5 text-xs text-secondary">
              <div className="w-3 h-3 border border-black/20 border-t-accent-purple rounded-full animate-spin" />
              Sincronizando...
            </div>
          )}
          <button onClick={handleSave} disabled={saving}
            className="btn-primary text-[12.5px] py-1.5 px-4 flex items-center gap-1.5">
            {saving
              ? <><div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />Guardando...</>
              : <><Save size={14} /> Guardar y sincronizar</>}
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">

        {/* SIDEBAR */}
        <div className="w-[180px] min-w-[180px] border-r border-black/[0.08] flex flex-col py-2 bg-surface flex-shrink-0" data-guia="agente-pestanas">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'flex items-center gap-2.5 px-4 py-2.5 text-[12.5px] font-semibold transition-all text-left group',
                activeTab === tab.id
                  ? 'bg-primary/[0.06] text-primary border-r-2 border-primary'
                  : 'text-secondary hover:bg-surface-2 hover:text-primary'
              )}>
              <tab.icon size={15} className="opacity-70 group-hover:opacity-100 transition-opacity" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="max-w-2xl mx-auto flex flex-col gap-4">

            {/* ── IDENTIDAD ── */}
            {activeTab === 'identity' && (
              <>
                <Section title="Nombre del agente" desc="Cómo se presenta ante los leads">
                  <input value={config.agentName} onChange={e => set('agentName', e.target.value)}
                    placeholder="Sofía, Carlos, Alex..." className="input text-sm" />
                </Section>

                {/* ── La agenda, por embudo ────────────────────────────────
                    Cada embudo puede ser una unidad con su propio horario: una
                    marca personal, una sede, un consultorio. Lo que no cambie
                    lo hereda de la organización, campo por campo. */}
                <Section title="¿De quién es esta agenda?" desc="Elige a quién le estás configurando los horarios">
                  <select value={embudoAgenda} onChange={e => setEmbudoAgenda(e.target.value)}
                    className="input text-sm">
                    <option value="">Toda la organización</option>
                    {pipelines.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  {embudoAgenda && (
                    <div className="flex items-center justify-between gap-3 mt-2">
                      <p className="text-[11px] text-tertiary">
                        Lo que no cambies acá lo hereda de la organización. Se marca lo que ya es propio de este embudo.
                      </p>
                      {Object.values(config.agendaPorEmbudo?.[embudoAgenda] || {}).some(v => v !== null && v !== undefined) && (
                        <button onClick={() => {
                          /* Nulos y no borrar la clave: el guardado usa
                             merge, que fusiona mapas anidados, así que una
                             clave quitada acá volvería a aparecer desde la
                             base. Un nulo sí pisa el valor anterior, y tanto
                             la pantalla como configDeAgenda lo leen como
                             "no declarado". */
                          set('agendaPorEmbudo', {
                            ...(config.agendaPorEmbudo || {}),
                            [embudoAgenda]: {
                              meetingDuration: null, slotStep: null,
                              meetingBuffer: null, workingHours: null, timezone: null,
                            },
                          })
                        }} className="text-[11px] font-semibold text-accent-blue whitespace-nowrap hover:underline">
                          Volver a heredar todo
                        </button>
                      )}
                    </div>
                  )}
                </Section>

                <Section title={`Cuánto dura una cita${marcaAgenda('meetingDuration')}`} desc="Los minutos que el agente aparta al ofrecer un horario">
                  <Minutos
                    valor={valorAgenda('meetingDuration', 30)}
                    onChange={v => setAgenda('meetingDuration', v)}
                    presets={[15, 20, 30, 45, 60]}
                    min={5}
                  />
                  <p className="text-[11px] text-tertiary mt-2">
                    Junto con el respiro, decide cuánto espacio libre necesita un hueco para servir: una consulta de 20 min con respiro de 15 pide 50 minutos limpios; una de 30, pide 60. Ponerlo más largo de lo real hace desaparecer los huecos de en medio del día.
                  </p>
                </Section>

                <Section title={`Cada cuánto puede empezar una cita${marcaAgenda('slotStep')}`} desc="El agente ofrece horarios en múltiplos de este intervalo">
                  <Minutos
                    valor={valorAgenda('slotStep', 30)}
                    onChange={v => setAgenda('slotStep', v)}
                    presets={[10, 15, 20, 30, 60]}
                    min={5}
                  />
                  <p className="text-[11px] text-tertiary mt-2">
                    Con 30 min ofrece 9:00, 9:30, 10:00… Con 15 aprovecha mejor la agenda pero da más opciones al lead.
                  </p>
                </Section>

                <Section title={`Respiro entre citas${marcaAgenda('meetingBuffer')}`} desc="Tiempo libre que queda antes y después de cada cita ya tomada">
                  <Minutos
                    valor={valorAgenda('meetingBuffer', 15)}
                    onChange={v => setAgenda('meetingBuffer', v)}
                    presets={[0, 10, 15, 30, 45]}
                  />
                  <p className="text-[11px] text-tertiary mt-2">
                    Solo pesa alrededor de las citas que ya existen; con la agenda vacía no quita horarios. El agente cruza las citas de FlowHub con lo ocupado en Google Calendar antes de ofrecer.
                  </p>
                </Section>

                <Section title="Puntos por agendar" desc="Cuánto sube el score cuando el agente logra agendar una cita">
                  <div className="flex flex-wrap gap-2">
                    {[0, 15, 25, 40, 60].map(p => (
                      <button key={p} onClick={() => set('scoreOnBooking', p)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                          (config.scoreOnBooking ?? 25) === p
                            ? 'bg-accent-blue text-white border-accent-blue'
                            : 'bg-surface-2 text-secondary border-transparent hover:border-accent-blue/40'
                        }`}>
                        {p === 0 ? 'Sin bono' : `+${p}`}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-tertiary mt-2">
                    Si para tu negocio la cita ya es la conversión, conviene que pese. Con 0 el score solo se mueve por las categorías de scoring.
                  </p>
                </Section>

                <HorariosDeAtencion
                  valor={valorAgenda('workingHours', null)}
                  onChange={h => setAgenda('workingHours', h)}
                />

                <ProbarAgenda orgId={org?.id} pipelineId={embudoAgenda || null} />

                <Section
                  title="Conmutador de entrada"
                  desc="Cuando una misma cuenta atiende varios embudos, el agente pregunta a cuál pertenece el lead antes de venderle"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <button
                      onClick={() => set('conmutador', { ...config.conmutador, activo: !config.conmutador?.activo })}
                      className={`relative w-10 h-5 rounded-full transition-colors ${
                        config.conmutador?.activo ? 'bg-accent-blue' : 'bg-gray-200'
                      }`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        config.conmutador?.activo ? 'translate-x-5' : 'translate-x-0.5'
                      }`} />
                    </button>
                    <span className="text-sm text-secondary">{config.conmutador?.activo ? 'Activado' : 'Desactivado'}</span>
                  </div>

                  {config.conmutador?.activo ? (
                    <div className="flex flex-col gap-4">
                      <p className="text-[11px] text-secondary leading-relaxed">
                        Los leads que entren por una cuenta que no apunta a un embudo concreto nacen sin embudo, y el agente
                        los coloca cuando entiende qué buscan. Nunca los coloca en el embudo de una marca personal. Mientras tanto no da precios ni agenda nada, porque podría
                        ser del negocio equivocado. Para que acierte, cada embudo necesita su descripción en
                        Pipeline → Editar → «Para quién es este embudo».
                      </p>

                      <div>
                        <label className="text-xs font-semibold text-secondary mb-2 block">Cómo quieres que reciba</label>
                        <textarea
                          value={config.conmutador?.instrucciones || ''}
                          onChange={e => set('conmutador', { ...config.conmutador, instrucciones: e.target.value })}
                          rows={4}
                          placeholder="Ej: Saluda por el nombre de la empresa, sé breve y cálido, y averigua qué busca con una sola pregunta."
                          className="w-full resize-none bg-surface-2 border border-black/[0.08] rounded-[8px] px-3 py-2 text-[13px] text-primary placeholder-tertiary outline-none focus:border-primary/40 transition-colors"
                        />
                        <p className="text-[11px] text-secondary mt-2">
                          Estas instrucciones mandan solo mientras el lead no tiene embudo. En cuanto el agente lo coloca,
                          pasan a regir las del embudo que le tocó.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-secondary leading-relaxed">
                      Apagado, cada lead que no llega por la cuenta de una marca cae en el embudo principal: el más
                      antiguo de la organización que no sea de una marca personal. Los embudos de las marcas solo
                      reciben lo que llega por su propia cuenta.
                    </p>
                  )}
                </Section>

                <Section
                  title="Rescate y descarte por silencio"
                  desc="Retoma la conversación antes de que cierre la ventana de 24 horas de WhatsApp, y descarta al que sigue sin contestar"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <button
                      onClick={() => set('seguimiento', { ...config.seguimiento, activo: !config.seguimiento?.activo })}
                      className={`relative w-10 h-5 rounded-full transition-colors ${
                        config.seguimiento?.activo ? 'bg-accent-blue' : 'bg-gray-200'
                      }`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        config.seguimiento?.activo ? 'translate-x-5' : 'translate-x-0.5'
                      }`} />
                    </button>
                    <span className="text-sm text-secondary">{config.seguimiento?.activo ? 'Activado' : 'Desactivado'}</span>
                  </div>

                  {config.seguimiento?.activo && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <label className="text-xs font-semibold text-secondary mb-2 block">
                          Cuántas horas antes de que cierre la ventana
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {[2, 4, 6, 8, 12].map(h => (
                            <button
                              key={h}
                              onClick={() => set('seguimiento', { ...config.seguimiento, horasAntesDeCerrar: h })}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                                config.seguimiento?.horasAntesDeCerrar === h
                                  ? 'bg-accent-blue text-white border-accent-blue'
                                  : 'border-black/[0.1] text-secondary hover:border-black/[0.2]'
                              }`}
                            >{h} h</button>
                          ))}
                        </div>
                        <p className="text-[11px] text-secondary mt-2">
                          Las 24 horas las pone Meta y no se cambian. Esto es el margen para intentarlo antes.
                          Pasada la ventana solo entran plantillas aprobadas.
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-secondary mb-2 block">Cuántos intentos</label>
                        <div className="flex flex-wrap gap-2">
                          {[1, 2, 3].map(n => (
                            <button
                              key={n}
                              onClick={() => set('seguimiento', { ...config.seguimiento, maxIntentos: n })}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                                config.seguimiento?.maxIntentos === n
                                  ? 'bg-accent-blue text-white border-accent-blue'
                                  : 'border-black/[0.1] text-secondary hover:border-black/[0.2]'
                              }`}
                            >{n}</button>
                          ))}
                        </div>
                      </div>

                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={!!config.seguimiento?.usarAgente}
                          onChange={e => set('seguimiento', { ...config.seguimiento, usarAgente: e.target.checked })}
                        />
                        <span className="text-sm text-secondary">
                          <strong className="text-primary">Que lo escriba el agente.</strong> Lee la conversación y
                          redacta una línea que encaje. Apagado, manda un mensaje fijo. Si el agente falla o devuelve
                          algo con cifras, sale el fijo de todos modos.
                        </span>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={!!config.seguimiento?.descartar}
                          onChange={e => set('seguimiento', { ...config.seguimiento, descartar: e.target.checked })}
                        />
                        <span className="text-sm text-secondary">
                          <strong className="text-primary">Descartar al agotar los intentos.</strong> Sale del embudo
                          con la razón «No contesta». Si esa persona vuelve a escribir, regresa sola a donde estaba.
                        </span>
                      </label>
                    </div>
                  )}
                </Section>

                {featureFlags.followup !== false && <Section title="Follow-up automático" desc="El agente manda un mensaje si el lead no responde antes de llegar al handoff">
                  <div className="flex items-center gap-3 mb-3">
                    <button
                      onClick={() => set('followUp', { ...config.followUp, enabled: !config.followUp?.enabled })}
                      className={`relative w-10 h-5 rounded-full transition-colors ${
                        config.followUp?.enabled ? 'bg-accent-blue' : 'bg-gray-200'
                      }`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        config.followUp?.enabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`} />
                    </button>
                    <span className="text-sm text-secondary">{config.followUp?.enabled ? 'Activado' : 'Desactivado'}</span>
                  </div>

                  {config.followUp?.enabled && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <label className="text-xs font-semibold text-secondary mb-2 block">Tiempo de inactividad para enviar follow-up</label>
                        <div className="flex flex-wrap gap-2">
                          {[
                            { label: '30 min', value: 30 },
                            { label: '1 hora', value: 60 },
                            { label: '2 horas', value: 120 },
                            { label: '4 horas', value: 240 },
                            { label: '6 horas', value: 360 },
                            { label: '12 horas', value: 720 },
                          ].map(opt => (
                            <button
                              key={opt.value}
                              onClick={() => set('followUp', { ...config.followUp, delayMinutes: opt.value })}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                                config.followUp?.delayMinutes === opt.value
                                  ? 'bg-accent-blue text-white border-accent-blue'
                                  : 'bg-surface-2 text-secondary border-transparent hover:border-accent-blue/40'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-secondary mb-2 block">¿Cuántos follow-ups si sigue sin responder?</label>
                        <div className="flex gap-2">
                          {[1, 2, 3].map(n => (
                            <button
                              key={n}
                              onClick={() => set('followUp', { ...config.followUp, maxFollowUps: n })}
                              className={`w-10 h-10 rounded-lg text-sm font-bold border transition-all ${
                                config.followUp?.maxFollowUps === n
                                  ? 'bg-accent-blue text-white border-accent-blue'
                                  : 'bg-surface-2 text-secondary border-transparent hover:border-accent-blue/40'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] text-tertiary mt-1.5">
                          Después del último follow-up sin respuesta, el lead pasa a <strong>Sin respuesta</strong> en el pipeline.
                          {config.followUp?.maxFollowUps > 1 && ` Cada follow-up espera ${config.followUp?.delayMinutes >= 60 ? `${config.followUp?.delayMinutes / 60}h` : `${config.followUp?.delayMinutes}min`} adicionales.`}
                        </p>
                      </div>
                    </div>
                  )}
                </Section>}

                <Section title="Delay de respuesta"
                  desc={`El agente espera ${config.responseDelay}s antes de responder — simula conversación humana`}>
                  <input type="range" min={0} max={30} value={config.responseDelay}
                    onChange={e => set('responseDelay', Number(e.target.value))}
                    className="w-full accent-accent-blue" />
                  <div className="flex justify-between text-[10px] text-tertiary -mt-1">
                    <span>0s — inmediato</span>
                    <span className="font-bold text-primary">{config.responseDelay}s</span>
                    <span>30s — máximo</span>
                  </div>
                </Section>
              </>
            )}

            {/* ── CONOCIMIENTO ── */}
            {activeTab === 'knowledge' && (
              <>
                <div className="flex items-start gap-3 p-4 bg-purple-50 border border-purple-200 rounded-[12px]">
                  <Brain size={16} className="text-purple-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[12.5px] text-purple-800 font-semibold mb-0.5">Base de conocimiento por pipeline</p>
                    <p className="text-[11.5px] text-purple-700 leading-relaxed">
                      Cada pipeline tiene su propio set de documentos e instrucciones. El agente solo usa el conocimiento del pipeline al que pertenece el lead.
                    </p>
                  </div>
                </div>

                <KnowledgeByPipelineTab
                  orgId={org?.id}
                  pipelines={pipelines}
                  instructions={config.customInstructions}
                  onChange={v => set('customInstructions', v)}
                  nombres={config.agentNames}
                  onNombres={v => set('agentNames', v)}
                  nombrePorDefecto={config.agentName}
                  distribuidorConfig={distribuidorConfig}
                  apagadoEn={config.agenteApagadoEn}
                  onApagadoEn={v => set('agenteApagadoEn', v)}
                />
              </>
            )}

            {/* ── PRODUCTOS ── */}
            {activeTab === 'products' && (
              <ProductsTab
                pipelines={pipelines}
                enabledPorEmbudo={config.enabledProducts || {}}
                legadoIds={config.enabledProductIds || []}
                onChange={v => set('enabledProducts', v)}
              />
            )}

            {/* ── SCORING ── */}
            {activeTab === 'scoring' && (
              <ScoringTab
                pipelines={pipelines}
                scoring={config.scoring}
                onChange={v => set('scoring', v)}
                distribuidorConfig={distribuidorConfig}
              />
            )}

            {/* ── RECURSOS ── */}
            {activeTab === 'recursos' && (
              <ResourcesTab orgId={org?.id} />
            )}

            {/* ── PROBAR ── */}
            {activeTab === 'test' && (
              <>
                <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-[12px] mb-1">
                  <Zap size={16} className="text-blue-600 flex-shrink-0 mt-0.5" />
                  <p className="text-[12.5px] text-blue-800 leading-relaxed">
                    Guarda los cambios primero, luego simula una conversación real con el agente.
                  </p>
                </div>
                <TestPanel orgId={org?.id} config={config} pipelines={pipelines} />
              </>
            )}

          </div>
        </div>
      </div>

    </div>
  )
}
