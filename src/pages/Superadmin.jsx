import { useState, useEffect, useRef } from 'react'
import {
  collection, onSnapshot, query, orderBy, doc, setDoc,
  updateDoc, deleteDoc, addDoc, serverTimestamp, getDoc, getDocs, where
} from 'firebase/firestore'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { db, auth } from '@/lib/firebase'
import { syncAuthClaims } from '@/lib/authClaims'
import toast from 'react-hot-toast'
import clsx from 'clsx'
import { Target, MessageSquare, Bot, Clapperboard, Globe, BarChart, Gift, Zap, Building2, Handshake, Package, Key, ClipboardList, Save, Download, CreditCard, Hourglass, LogOut, Smartphone, Check, Calendar, Ticket, ChevronDown, ChevronRight, Edit2, Trash2, X, Plus, Settings, Users, ShieldCheck, AlertCircle, RefreshCw, Crown, Lock, TrendingUp, TrendingDown, FileText, Upload, ExternalLink, Search, FolderOpen, BookOpen, Shield, FileCheck, Link, Mail } from 'lucide-react'
import ImplementationPortal from './ImplementationPortal'
import SupportTickets from './SupportTickets'
import PortalFacturacion from '@/features/facturacion/PortalFacturacion'
import OnboardingResponses from './OnboardingResponses'
import PipelineBuilder from './PipelineBuilder'
import CompanyProfilesPanel from './CompanyProfilesPanel'
import { ADDONS, tieneExtra } from '@/lib/addons'
import { BarChart as ReBarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { alTocarFondo } from '@/lib/alTocarFondo'

// ─── DIAGNOSTICO CONFIG ───
const DEFAULT_DIAG_CATEGORIES = [
  {
    id: 'proceso', name: 'Proceso comercial', color: '#0066ff',
    questions: [
      'Tengo claro cuáles son los pasos que sigue un prospecto desde que me contacta hasta que toma una decisión.',
      'Cuando un prospecto no responde, tengo un proceso definido para darle seguimiento sin perder el hilo.',
      'Sé exactamente en qué punto del proceso se me pierden más prospectos.',
      'Registro la información de mis prospectos en algún lugar antes de que se me olvide.',
      'Mis cierres de venta son el resultado de un proceso consistente, no de la improvisación.',
      'Cuando termino una conversación con un prospecto, siempre queda claro cuál es el siguiente paso.',
      'Tengo un tiempo de respuesta promedio definido para cuando alguien me escribe por primera vez.',
      'Distingo claramente entre prospectos que tienen potencial real y los que no van a comprar.',
      'Cuando un prospecto dice "lo pienso", tengo una respuesta y una estrategia preparada.',
      'Puedo describir mi proceso de ventas en menos de cinco pasos sin esfuerzo.',
    ]
  },
  {
    id: 'producto', name: 'Conocimiento del producto', color: '#7c3aed',
    questions: [
      'Puedo explicar los beneficios de mi producto con claridad y confianza sin necesitar apoyarme en materiales.',
      'Conozco la diferencia entre cada producto o servicio de mi catálogo y sé cuál recomendar según el perfil del prospecto.',
      'Tengo respuestas preparadas para las objeciones más frecuentes que recibo sobre lo que vendo.',
      'Sé argumentar el precio de mi producto en términos de valor, no de costo.',
      'Cuando un prospecto compara mi producto con otra opción, sé cómo posicionarlo sin hablar mal de la competencia.',
      'Conozco los componentes o características clave de mi producto y puedo explicarlos de forma sencilla.',
      'Entiendo el modelo de negocio detrás de lo que vendo lo suficientemente bien como para explicárselo a alguien desde cero.',
      'Sé qué tipo de resultados puede esperar un cliente nuevo en sus primeras semanas usando mi producto.',
      'Tengo claridad sobre qué diferencia mi producto de otras opciones que existen en el mercado hoy.',
      'Me siento seguro respondiendo preguntas difíciles o técnicas sobre mi producto sin dudar.',
    ]
  },
  {
    id: 'cliente', name: 'Conocimiento del cliente ideal', color: '#00c853',
    questions: [
      'Tengo claro el perfil de la persona que tiene más probabilidades de comprar lo que vendo.',
      'Sé qué problema específico resuelve mi producto en la vida de mi cliente ideal.',
      'Conozco las razones emocionales que llevan a mi cliente a tomar la decisión de compra.',
      'Puedo identificar rápidamente si un prospecto encaja con mi cliente ideal o no.',
      'Sé en qué canales o espacios se encuentra la mayoría de mis clientes potenciales.',
      'Entiendo qué objeciones son típicas de mi cliente ideal y por qué las tiene.',
      'Conozco el nivel de ingreso o contexto económico promedio de las personas a las que le vendo.',
      'Sé qué otras soluciones ha probado mi cliente ideal antes de llegar a mí.',
      'Puedo describir a mi cliente ideal con suficiente detalle como para que alguien más lo identifique por mí.',
      'Distingo claramente entre el cliente que compra una vez y el que se convierte en cliente recurrente.',
    ]
  },
  {
    id: 'herramientas', name: 'Herramientas y hábitos actuales', color: '#ff9500',
    questions: [
      'Tengo un lugar definido donde registro la información de cada prospecto con el que hablo.',
      'Reviso mis pendientes y conversaciones abiertas al inicio de cada día de trabajo.',
      'Cuando termino mi jornada, sé exactamente qué quedó pendiente y qué sigue al día siguiente.',
      'Uso algún sistema para recordarme dar seguimiento a prospectos sin depender de mi memoria.',
      'Tengo un horario de trabajo definido y lo respeto la mayoría de los días.',
      'Cuando recibo un mensaje de un prospecto, tengo el hábito de responder dentro de un tiempo razonable.',
      'Mi información de prospectos está organizada de una forma que puedo consultar fácilmente en cualquier momento.',
      'Separo el tiempo de prospección del tiempo de seguimiento para no mezclar tareas.',
      'Llevo algún registro de mis resultados semanales aunque sea de forma básica.',
      'Siento que mis herramientas actuales me ayudan a vender más, no me generan trabajo extra.',
    ]
  },
  {
    id: 'digital', name: 'Canales y presencia digital', color: '#00b8d9',
    questions: [
      'Tengo perfiles activos en las redes sociales donde se encuentra mi cliente ideal.',
      'Publico contenido de forma regular y con una intención clara de atraer prospectos.',
      'Mis perfiles en redes sociales comunican con claridad qué vendo y a quién le puede servir.',
      'Recibo prospectos de forma orgánica gracias a mi presencia digital, sin tener que buscarlos siempre yo.',
      'Sé responder mensajes directos de prospectos de forma oportuna desde cualquier canal donde me contacten.',
      'Tengo una forma clara de llevar a un prospecto desde una red social hasta una conversación de venta.',
      'Uso WhatsApp de forma profesional y separada de mi uso personal para atender prospectos.',
      'Sé qué tipo de contenido genera más interés y conversaciones entre mi audiencia.',
      'Tengo claridad sobre en qué canal me llegan más prospectos de calidad actualmente.',
      'Cuando invierto en publicidad pagada, tengo claro qué quiero lograr y cómo medir si funcionó.',
    ]
  },
  {
    id: 'mentalidad', name: 'Mentalidad y disciplina', color: '#ff3b30',
    questions: [
      'Mantengo un ritmo de trabajo constante incluso en semanas donde los resultados no son los esperados.',
      'Cuando un prospecto me dice que no, lo proceso rápido y continúo sin que afecte mi energía.',
      'Invierto tiempo regularmente en aprender y mejorar mis habilidades de venta.',
      'Tengo metas claras de ventas y las reviso con frecuencia para saber si voy bien.',
      'Priorizo las tareas que generan ingresos antes que las que solo generan actividad.',
      'Soy consistente en mis hábitos de trabajo independientemente de cómo me sienta ese día.',
      'Cuando algo no funciona, analizo qué salió mal antes de seguir haciendo lo mismo.',
      'Me organizo con suficiente anticipación para no trabajar siempre apagando incendios.',
      'Confío en el proceso y no abandono una estrategia antes de darle el tiempo suficiente para funcionar.',
      'Siento que mi mentalidad actual es un activo para mis resultados, no un obstáculo.',
    ]
  }
]

const SCALE_LABELS_DIAG = ['', 'Nunca', 'Casi nunca', 'A veces', 'Casi siempre', 'Siempre']
const SCALE_COLORS_DIAG = ['', '#ff3b30', '#ff9500', '#ffcc00', '#00c853', '#0066ff']

function diagScoreLevel(score, min, max) {
  const pct = (score - min) / (max - min)
  if (pct < 0.2) return { label: 'Inicial', color: '#ff3b30' }
  if (pct < 0.4) return { label: 'En desarrollo', color: '#ff9500' }
  if (pct < 0.6) return { label: 'Intermedio', color: '#ffcc00' }
  if (pct < 0.8) return { label: 'Avanzado', color: '#00c853' }
  return { label: 'Profesional', color: '#0066ff' }
}

// ─── MODULES CATALOG ───
const MODULES_CATALOG = [
  // CRM
  { id: 'pipeline',  icon: <Target size={16} strokeWidth={2} />,       name: 'Pipeline',          tag: 'CRM' },
  { id: 'leads',     icon: <Users size={16} strokeWidth={2} />,         name: 'Contactos',         tag: 'CRM' },
  { id: 'products',  icon: <Package size={16} strokeWidth={2} />,       name: 'Catálogo',          tag: 'CRM' },
  { id: 'agent',     icon: <Bot size={16} strokeWidth={2} />,           name: 'Agente IA',         tag: 'CRM' },
  { id: 'inbox',     icon: <MessageSquare size={16} strokeWidth={2} />, name: 'Inbox',             tag: 'CRM' },
  { id: 'meetings',  icon: <Calendar size={16} strokeWidth={2} />,      name: 'Meetings',          tag: 'CRM' },
  { id: 'team',      icon: <Building2 size={16} strokeWidth={2} />,     name: 'Equipo',            tag: 'CRM' },
  // Tools
  { id: 'import',    icon: <Download size={16} strokeWidth={2} />,      name: 'Import',            tag: 'Tools' },
  { id: 'analytics', icon: <BarChart size={16} strokeWidth={2} />,      name: 'Analytics',         tag: 'Tools' },
  { id: 'content',   icon: <Clapperboard size={16} strokeWidth={2} />,  name: 'Content Studio',    tag: 'Tools' },
  { id: 'landing',   icon: <Globe size={16} strokeWidth={2} />,         name: 'Pages',             tag: 'Tools' },
  { id: 'referrals', icon: <Gift size={16} strokeWidth={2} />,          name: 'Referidos',         tag: 'Tools' },
  { id: 'goals',     icon: <Zap size={16} strokeWidth={2} />,           name: 'Goals',             tag: 'Tools' },
]

const PLANS = [
  { id: 'starter', name: 'Starter', color: '#8e8e93' },
  { id: 'pro', name: 'Pro', color: '#0066ff' },
  { id: 'enterprise', name: 'Enterprise', color: '#7c3aed' },
]

// ─── STYLES ───
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800;900&family=Inter:wght@300;400;500;600&display=swap');

  .sa-root *, .sa-root *::before, .sa-root *::after { box-sizing: border-box; }

  .sa-root {
    font-family: 'Inter', sans-serif;
    background: #070708;
    color: white;
    min-height: 100vh;
    --black: #070708;
    --gray-1: #f5f5f7;
    --gray-2: #e8e8ed;
    --gray-3: #c7c7cc;
    --gray-4: #8e8e93;
    --gray-5: #3a3a3c;
    --gray-6: #1c1c1e;
    --blue: #0066ff;
    --green: #00c853;
    --purple: #7c3aed;
    --amber: #ff9500;
    --red: #ff3b30;
    --radius: 14px;
  }

  /* LOGIN */
  .sa-login {
    min-height: 100vh;
    display: flex; align-items: center; justify-content: center;
    background: #070708;
    position: relative; overflow: hidden;
  }

  .sa-login::before {
    content: '';
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 60% 60% at 20% 50%, rgba(0,102,255,0.08) 0%, transparent 60%),
      radial-gradient(ellipse 40% 50% at 80% 30%, rgba(124,58,237,0.07) 0%, transparent 60%);
    pointer-events: none;
  }

  .sa-login-card {
    position: relative; z-index: 1;
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 20px;
    padding: 40px;
    width: 100%; max-width: 380px;
  }

  .sa-login-logo { display: flex; align-items: center; gap: 10px; margin-bottom: 28px; justify-content: center; }

  .sa-logo-icon {
    width: 36px; height: 36px;
    background: linear-gradient(135deg, #0066ff, #7c3aed);
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
  }

  .sa-logo-text { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 19px; font-weight: 800; }
  .sa-logo-badge {
    font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;
    background: rgba(124,58,237,0.15); color: #a78bfa;
    border: 1px solid rgba(124,58,237,0.25); border-radius: 5px; padding: 2px 7px;
  }

  .sa-login-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 22px; font-weight: 900; text-align: center; margin-bottom: 4px; }
  .sa-login-sub { font-size: 14px; color: var(--gray-4); text-align: center; margin-bottom: 28px; }

  /* Nació para el login, que es oscuro, pero hoy se usa sobre todo en paneles
     claros — búsqueda de Documentos, formulario de documentos, filtros de
     Analíticas, perfiles de empresa. Ahí un color blanco dejaba el texto
     invisible mientras se escribía. El default pasa a ser claro y lo oscuro
     queda acotado al login. */
  .sa-input {
    width: 100%;
    background: white;
    border: 1px solid rgba(0,0,0,0.15);
    border-radius: 9px; padding: 11px 14px;
    font-size: 15px; color: #070708;
    font-family: 'Inter', sans-serif; outline: none;
    transition: border-color 0.15s; margin-bottom: 10px;
  }

  .sa-input:focus { border-color: #0066ff; }
  .sa-input::placeholder { color: #8e8e93; }

  .sa-login .sa-input {
    background: rgba(255,255,255,0.05);
    border-color: rgba(255,255,255,0.1);
    color: white;
  }
  .sa-login .sa-input::placeholder { color: #c0c0c5; }

  .sa-btn-primary {
    width: 100%; padding: 12px;
    background: white; color: #070708;
    border: none; border-radius: 9px;
    font-size: 15px; font-weight: 700;
    cursor: pointer; font-family: 'Inter', sans-serif;
    transition: all 0.15s; margin-top: 6px;
  }

  .sa-btn-primary:hover { background: #e8e8ed; transform: translateY(-1px); }
  .sa-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

  /* LAYOUT */
  .sa-layout { display: flex; min-height: 100vh; }

  .sa-sidebar {
    width: 220px; min-width: 220px;
    background: #0d0d0f;
    border-right: 1px solid rgba(255,255,255,0.06);
    display: flex; flex-direction: column;
    position: sticky; top: 0; height: 100vh;
  }

  .sa-sidebar-header {
    padding: 20px 18px 16px;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }

  .sa-nav { flex: 1; padding: 12px 10px; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; overflow-x: hidden; }

  .sa-nav-item {
    display: flex; align-items: center; gap: 9px;
    padding: 9px 10px; border-radius: 8px;
    font-size: 14px; font-weight: 600; color: var(--gray-4);
    cursor: pointer; transition: all 0.15s; border: none;
    background: transparent; width: 100%; text-align: left;
    font-family: 'Inter', sans-serif;
  }

  .sa-nav-item:hover { background: rgba(255,255,255,0.05); color: white; }
  .sa-nav-item.active { background: rgba(255,255,255,0.08); color: white; }
  .sa-nav-icon { font-size: 16px; flex-shrink: 0; }

  .sa-nav-section {
    font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.8px;
    color: var(--gray-5); font-weight: 700; padding: 10px 10px 4px;
  }

  .sa-sidebar-footer {
    padding: 12px 10px;
    border-top: 1px solid rgba(255,255,255,0.06);
  }

  .sa-logout {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 10px; border-radius: 7px;
    font-size: 14px; font-weight: 600; color: var(--gray-5);
    cursor: pointer; transition: all 0.15s; border: none;
    background: transparent; width: 100%; text-align: left;
    font-family: 'Inter', sans-serif;
  }

  .sa-logout:hover { color: var(--red); background: rgba(255,59,48,0.06); }

  /* MAIN */
  .sa-main { flex: 1; overflow-y: auto; background: #fdfdfd; color: #070708; }

  .sa-topbar {
    padding: 0 32px;
    height: 60px;
    border-bottom: 1px solid rgba(0,0,0,0.08);
    display: flex; align-items: center;
    background: rgba(253,253,253,0.95);
    position: sticky; top: 0; z-index: 40;
    gap: 12px;
  }

  .sa-topbar-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 17px; font-weight: 800; flex: 1; }
  .sa-topbar-sub { font-size: 14px; color: var(--gray-4); }

  .sa-content { padding: 28px 32px; max-width: 1100px; }

  /* CARDS */
  .sa-card {
    background: white;
    border: 1px solid rgba(0,0,0,0.08);
    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .sa-card-header {
    padding: 16px 20px;
    border-bottom: 1px solid rgba(0,0,0,0.06);
    display: flex; align-items: center; gap: 10px;
  }

  .sa-card-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 15px; font-weight: 800; flex: 1; }

  /* STATS */
  .sa-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }

  .sa-stat {
    background: white;
    border: 1px solid rgba(0,0,0,0.08);
    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
    border-radius: var(--radius);
    padding: 18px 20px;
  }

  .sa-stat-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--gray-4); font-weight: 700; margin-bottom: 8px; }
  .sa-stat-value { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 28px; font-weight: 900; letter-spacing: -1px; }
  .sa-stat-sub { font-size: 13px; color: var(--gray-5); margin-top: 3px; }

  /* TABLE */
  /* La tarjeta tiene overflow:hidden para redondear las esquinas, así que
   * una tabla ancha se recortaba y se comía los botones del final. Este
   * carril le devuelve el desplazamiento horizontal. */
  .sa-table-scroll { overflow-x: auto; }
  .sa-table { width: 100%; border-collapse: collapse; }
  .sa-table th {
    padding: 10px 16px; text-align: left;
    font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;
    color: var(--gray-5); font-weight: 700;
    border-bottom: 1px solid rgba(0,0,0,0.06);
  }
  .sa-table td {
    padding: 12px 16px;
    font-size: 14px;
    border-bottom: 1px solid rgba(0,0,0,0.04);
    vertical-align: middle;
  }
  .sa-table tr:last-child td { border-bottom: none; }
  .sa-table tr:hover td { background: rgba(0,0,0,0.02); }

  /* BADGES */
  .sa-badge {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 3px 8px; border-radius: 5px;
    font-size: 12px; font-weight: 700;
  }

  .badge-green { background: rgba(0,200,83,0.12); color: #00c853; border: 1px solid rgba(0,200,83,0.2); }
  .badge-blue { background: rgba(0,102,255,0.12); color: #4d9fff; border: 1px solid rgba(0,102,255,0.2); }
  .badge-purple { background: rgba(124,58,237,0.12); color: #a78bfa; border: 1px solid rgba(124,58,237,0.2); }
  .badge-gray { background: rgba(255,255,255,0.06); color: var(--gray-4); border: 1px solid rgba(255,255,255,0.1); }
  .badge-red { background: rgba(255,59,48,0.12); color: #ff6b6b; border: 1px solid rgba(255,59,48,0.2); }
  .badge-amber { background: rgba(255,149,0,0.12); color: #ff9500; border: 1px solid rgba(255,149,0,0.2); }

  /* BUTTONS */
  .sa-btn {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 8px 14px; border-radius: 8px;
    font-size: 14px; font-weight: 700; cursor: pointer; border: none;
    font-family: 'Inter', sans-serif; transition: all 0.15s;
  }

  .sa-btn-white { background: #070708; color: white; }
  .sa-btn-white:hover { background: #1c1c1e; }

  .sa-btn-ghost {
    background: transparent; color: var(--gray-3);
    border: 1px solid rgba(255,255,255,0.1);
  }
  .sa-btn-ghost:hover { background: rgba(255,255,255,0.06); color: white; }

  .sa-btn-danger { background: rgba(255,59,48,0.1); color: #ff6b6b; border: 1px solid rgba(255,59,48,0.2); }
  .sa-btn-danger:hover { background: rgba(255,59,48,0.2); }

  .sa-btn-blue { background: #0066ff; color: white; }
  .sa-btn-blue:hover { opacity: 0.88; }

  .sa-btn-sm { padding: 5px 10px; font-size: 13px; border-radius: 6px; }

  /* FORM */
  .sa-form-group { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; }
  .sa-form-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--gray-4); font-weight: 700; }
  .sa-form-input {
    background: white; border: 1px solid rgba(0,0,0,0.15);
    border-radius: 8px; padding: 9px 13px;
    font-size: 15px; color: #070708; font-family: 'Inter', sans-serif; outline: none;
    transition: border-color 0.15s; width: 100%;
  }
  .sa-form-input:focus { border-color: #0066ff; }
  .sa-form-input::placeholder { color: #c0c0c5; }
  .sa-form-select { cursor: pointer; }
  .sa-form-select option { background: white; color: #070708; }
  .sa-form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

  /* MODAL */
  .sa-modal-overlay {
    position: fixed; inset: 0; z-index: 100;
    background: rgba(0,0,0,0.7); backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center; padding: 20px;
  }

  .sa-modal {
    background: #1c1c1e; border: 1px solid rgba(255,255,255,0.1);
    border-radius: 18px; padding: 28px;
    width: 100%; max-width: 520px; max-height: 90vh; overflow-y: auto;
  }

  .sa-modal-light {
    background: #ffffff; border: 1px solid rgba(0,0,0,0.1);
    border-radius: 18px; padding: 28px;
    width: 100%; max-width: 560px; max-height: 90vh; overflow-y: auto;
    color: #070708;
  }

  .sa-modal-light .sa-modal-title { color: #070708; }
  .sa-modal-light .sa-form-label { color: var(--gray-4); }
  .sa-modal-light .sa-form-input { background: #f5f5f7; border-color: rgba(0,0,0,0.12); color: #070708; }
  .sa-modal-light .sa-form-input:focus { border-color: #0066ff; background: white; }
  .sa-modal-light .sa-form-input::placeholder { color: #c7c7cc; }
  .sa-modal-light .sa-divider { background: rgba(0,0,0,0.08); }
  .sa-modal-light .sa-btn-ghost { color: #3a3a3c; border-color: rgba(0,0,0,0.15); }
  .sa-modal-light .sa-btn-ghost:hover { background: rgba(0,0,0,0.05); color: #070708; }

  .sa-modal-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 19px; font-weight: 800; margin-bottom: 20px; color: white; }
  .sa-modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 20px; }

  /* MODULE TOGGLES */
  .sa-module-grid { display: flex; flex-direction: column; gap: 6px; }
  .sa-module-toggle {
    display: flex; align-items: center; gap: 10px;
    padding: 9px 12px; border-radius: 8px; cursor: pointer;
    border: 1.5px solid rgba(0,0,0,0.1);
    background: white; transition: all 0.15s;
  }
  .sa-module-toggle:hover { border-color: rgba(0,0,0,0.2); }
  .sa-module-toggle.on { border-color: rgba(0,102,255,0.4); background: rgba(0,102,255,0.06); }
  .sa-module-check {
    width: 16px; height: 16px; border-radius: 4px;
    border: 1.5px solid rgba(0,0,0,0.15);
    display: flex; align-items: center; justify-content: center;
    font-size: 9px; flex-shrink: 0; transition: all 0.15s;
  }
  .sa-module-toggle.on .sa-module-check { background: #0066ff; border-color: #0066ff; }

  /* API CONFIG */
  .sa-api-section { margin-bottom: 20px; }
  .sa-api-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 15px; font-weight: 700; margin-bottom: 10px; display: flex; align-items: center; gap-8px; gap: 8px; }
  .sa-api-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

  /* QUOTER */
  .sa-quoter { display: flex; gap: 24px; }
  .sa-quoter-form { width: 360px; min-width: 360px; }
  .sa-quoter-preview { flex: 1; min-height: 600px; }

  /* PLAN CARD */
  .sa-plan-card {
    background: white;
    border: 1px solid rgba(0,0,0,0.08);
    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
    border-radius: var(--radius); padding: 20px;
    margin-bottom: 12px;
  }

  .sa-plan-header { display: flex; align-items: center; gap-10px; gap: 10px; margin-bottom: 14px; }
  .sa-plan-name { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 17px; font-weight: 800; flex: 1; }

  /* DIVIDER */
  .sa-divider { height: 1px; background: rgba(0,0,0,0.05); margin: 16px 0; }

  /* EMPTY */
  .sa-empty { text-align: center; padding: 40px 20px; color: var(--gray-5); }
  .sa-empty-icon { font-size: 32px; margin-bottom: 10px; opacity: 0.4; }
  .sa-empty-text { font-size: 15px; }

  /* DOT */
  .sa-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }

  /* TABS */
  .sa-tabs { display: flex; gap: 0; border-bottom: 1px solid rgba(0,0,0,0.06); margin-bottom: 20px; }
  .sa-tab {
    padding: 10px 16px; font-size: 14px; font-weight: 600;
    color: var(--gray-4); border-bottom: 2px solid transparent;
    cursor: pointer; transition: all 0.15s; font-family: 'Inter', sans-serif;
    background: none; border-top: none; border-left: none; border-right: none;
  }
  .sa-tab:hover { color: black; }
  .sa-tab.active { color: black; border-bottom-color: #0066ff; }

  /* TOGGLE */
  .sa-toggle { position: relative; width: 36px; height: 20px; cursor: pointer; }
  .sa-toggle input { opacity: 0; width: 0; height: 0; }
  .sa-toggle-slider {
    position: absolute; inset: 0; background: rgba(255,255,255,0.1);
    border-radius: 20px; transition: 0.2s;
  }
  .sa-toggle-slider::before {
    content: ''; position: absolute;
    width: 14px; height: 14px; border-radius: 50%;
    background: white; left: 3px; top: 3px; transition: 0.2s;
  }
  .sa-toggle input:checked + .sa-toggle-slider { background: #0066ff; }
  .sa-toggle input:checked + .sa-toggle-slider::before { transform: translateX(16px); }
`

// ─── HELPER COMPONENTS ───
function Modal({ title, onClose, children, actions, light = false }) {
  return (
    <div className="sa-modal-overlay" {...alTocarFondo(onClose)}>
      <div className={light ? 'sa-modal-light' : 'sa-modal'}>
        <div className="sa-modal-title">{title}</div>
        {children}
        {actions && <div className="sa-modal-actions">{actions}</div>}
      </div>
    </div>
  )
}

function Btn({ children, onClick, variant = 'ghost', sm, disabled, className = '' }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={clsx('sa-btn', `sa-btn-${variant}`, sm && 'sa-btn-sm', className)}
    >
      {children}
    </button>
  )
}

function Badge({ children, color = 'gray' }) {
  return <span className={clsx('sa-badge', `badge-${color}`)}>{children}</span>
}

// ─── MODULES ───

// DASHBOARD
function Dashboard({ orgs, resellers }) {
  const activeOrgs = orgs.filter(o => o.status === 'active').length
  const totalMRR = orgs.reduce((s, o) => s + (o.mrr || 0), 0)

  return (
    <div className="sa-content">
      <div className="sa-stats">
        <div className="sa-stat">
          <div className="sa-stat-label">Organizaciones</div>
          <div className="sa-stat-value">{orgs.length}</div>
          <div className="sa-stat-sub">{activeOrgs} activas</div>
        </div>
        <div className="sa-stat">
          <div className="sa-stat-label">Resellers</div>
          <div className="sa-stat-value">{resellers.length}</div>
          <div className="sa-stat-sub">Partners activos</div>
        </div>
        <div className="sa-stat">
          <div className="sa-stat-label">MRR estimado</div>
          <div className="sa-stat-value" style={{ fontSize: 22 }}>${totalMRR.toLocaleString()}</div>
          <div className="sa-stat-sub">USD / mes</div>
        </div>
        <div className="sa-stat">
          <div className="sa-stat-label">Módulos activos</div>
          <div className="sa-stat-value">{MODULES_CATALOG.length}</div>
          <div className="sa-stat-sub">En catálogo</div>
        </div>
      </div>

      <div className="sa-card">
        <div className="sa-card-header">
          <div className="sa-card-title">Organizaciones recientes</div>
        </div>
        <table className="sa-table">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Plan</th>
              <th>Usuarios</th>
              <th>MRR</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {orgs.slice(0, 8).map(org => (
              <tr key={org.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{org.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--gray-4)' }}>{org.ownerEmail}</div>
                </td>
                <td><Badge color={org.plan === 'enterprise' ? 'purple' : org.plan === 'pro' ? 'blue' : 'gray'}>{org.plan || 'starter'}</Badge></td>
                <td style={{ color: 'var(--gray-3)' }}>{org.users || 1}</td>
                <td style={{ fontWeight: 700 }}>${org.mrr || 0}</td>
                <td><Badge color={org.status === 'active' ? 'green' : 'red'}>{org.status || 'active'}</Badge></td>
              </tr>
            ))}
            {orgs.length === 0 && (
              <tr><td colSpan={5} className="sa-empty"><div className="sa-empty-icon" style={{ display: "flex", justifyContent: "center" }}><Building2 size={32} strokeWidth={1.5} /></div><div className="sa-empty-text">Sin organizaciones aún</div></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ORGANIZATIONS
function Organizations({ orgs, resellers, onRefresh }) {
  const [showModal, setShowModal] = useState(false)
  const [editOrg, setEditOrg] = useState(null)
  const [plans, setPlans] = useState([])
  const [form, setForm] = useState({ ownerNombre: '', ownerApellido: '', name: '', ownerEmail: '', ownerPassword: '', planId: '', maxUsers: '', status: 'active' })
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [repairing, setRepairing] = useState(null)

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'plans'), snap => {
      setPlans(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.status === 'active'))
    })
    return unsub
  }, [])

  const emptyForm = () => ({ ownerNombre: '', ownerApellido: '', name: '', ownerEmail: '', ownerPassword: '', planId: plans[0]?.id || '', maxUsers: '', status: 'active' })

  const openNew = () => { setEditOrg(null); setForm(emptyForm()); setShowModal(true) }
  const openEdit = (org) => { setEditOrg(org); setForm({ ownerNombre: org.ownerNombre || '', ownerApellido: org.ownerApellido || '', name: org.name || '', ownerEmail: org.ownerEmail || '', ownerPassword: '', planId: org.planId || '', maxUsers: org.maxUsers ?? '', status: org.status || 'active' }); setShowModal(true) }

  const save = async () => {
    if (!form.name || !form.ownerEmail) { toast.error('Empresa y email son requeridos'); return }
    if (!editOrg && !form.ownerPassword) { toast.error('El password inicial es requerido'); return }
    setSaving(true)
    try {
      const selectedPlan = plans.find(p => p.id === form.planId)
      const orgData = {
        ownerNombre: form.ownerNombre,
        ownerApellido: form.ownerApellido,
        name: form.name,
        ownerEmail: form.ownerEmail,
        planId: form.planId,
        planName: selectedPlan?.name || '',
        modules: selectedPlan?.features || [],
        maxUsers: form.maxUsers !== '' ? parseInt(form.maxUsers) : (selectedPlan?.maxUsers ?? 1),
        mrr: selectedPlan?.monthlyUSD || 0,
        status: form.status,
        updatedAt: serverTimestamp(),
      }

      if (editOrg) {
        const nuevoEmail = form.ownerEmail.trim().toLowerCase()
        const emailAnterior = (editOrg.ownerEmail || '').toLowerCase()

        // El correo del dueño vive en Auth y en tres documentos. Solo el Admin
        // SDK puede tocar Auth, así que ese cambio va por la function; si falla,
        // no se escribe nada más y el panel sigue reflejando la realidad.
        if (nuevoEmail !== emailAnterior) {
          const idToken = await auth.currentUser?.getIdToken()
          const res = await fetch('/.netlify/functions/change-owner-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
            body: JSON.stringify({ orgId: editOrg.id, newEmail: nuevoEmail }),
          })
          const out = await res.json().catch(() => ({}))
          if (!res.ok) {
            toast.error(out.error || 'No se pudo cambiar el correo')
            return
          }
          toast.success(`Ahora entra con ${nuevoEmail}`)
        }

        await updateDoc(doc(db, 'organizations', editOrg.id), { ...orgData, ownerEmail: nuevoEmail })

        // Backfill: si la org no tenía perfil de Zernio, se lo crea ahora.
        // No renombra el perfil existente — la API de Zernio que usamos solo
        // crea. Si hace falta renombrar, se hace desde el portal de Zernio.
        try {
          const zRes = await fetch('/.netlify/functions/zernio-profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orgId: editOrg.id }),
          })
          const zData = await zRes.json()
          if (!zRes.ok) throw new Error(zData.error || 'Error desconocido')
          console.log('[Zernio] Perfil ok para:', form.name, zData.profileId)
        } catch (err) {
          console.error('[Zernio] Error al sincronizar perfil:', err)
          toast.error(`Organización guardada, pero Zernio falló: ${err.message}`)
        }

        toast.success('Organización actualizada')
      } else {
        // Use backend function — Admin SDK creates the user without affecting the
        // superadmin's current auth session (client SDK would sign in as the new user)
        const res = await fetch('/.netlify/functions/create-org-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: form.ownerEmail,
            password: form.ownerPassword,
            nombre: form.ownerNombre,
            apellido: form.ownerApellido,
            orgData,
          }),
        })
        const result = await res.json()
        if (!res.ok) throw new Error(result.error || 'Error al crear organización')

        // Crear el perfil de Zernio y registrar su webhook. Antes esto fallaba
        // en silencio con un console.error, así que las orgs quedaban sin perfil
        // y nadie se enteraba: ahora el error se ve.
        if (result.orgId) {
          try {
            const zRes = await fetch('/.netlify/functions/zernio-profile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ orgId: result.orgId }),
            })
            const zData = await zRes.json()
            if (!zRes.ok) throw new Error(zData.error || 'Error desconocido')
            console.log('[Zernio] Perfil creado para:', form.name, zData.profileId)
          } catch (err) {
            console.error('[Zernio] Error creando perfil:', err)
            toast.error(`Organización creada, pero Zernio falló: ${err.message}`)
          }
        }

        toast.success('Organización creada')
      }
      setShowModal(false)
      onRefresh()
    } catch (e) {
      console.error(e)
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  const deleteOrg = async (org) => {
    if (!window.confirm(`¿Eliminar permanentemente la organización "${org.name}"? Esta acción no se puede deshacer.`)) return
    setDeleting(org.id)
    try {
      await deleteDoc(doc(db, 'organizations', org.id))
      toast.success('Organización eliminada')
      onRefresh()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setDeleting(null)
    }
  }

  const repairAuth = async (org) => {
    const password = window.prompt(
      `Asignar contraseña para ${org.ownerEmail}\n(Se creará el usuario en Auth y se vinculará a esta org)`
    )
    if (!password) return
    if (password.length < 6) { toast.error('La contraseña debe tener al menos 6 caracteres'); return }
    setRepairing(org.id)
    try {
      const res = await fetch('/.netlify/functions/create-org-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: org.ownerEmail, password, existingOrgId: org.id }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Error al reparar')
      toast.success(`Usuario Auth creado para ${org.ownerEmail}`)
      onRefresh()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setRepairing(null)
    }
  }

  /* Los extras se cobran aparte del plan, así que se encienden uno por uno y
   * por organización. Cambiar de plan no los toca. */
  const toggleAddon = async (org, addon) => {
    const actuales = org.addons || []
    const encendido = actuales.includes(addon.id)
    const nuevos = encendido
      ? actuales.filter(a => a !== addon.id)
      : [...actuales, addon.id]
    await updateDoc(doc(db, 'organizations', org.id), { addons: nuevos, updatedAt: serverTimestamp() })
    toast.success(`${addon.nombre} ${encendido ? 'desactivado' : 'activado'} para ${org.name}`)
    onRefresh()
  }

  const toggleStatus = async (org) => {
    const newStatus = org.status === 'active' ? 'suspended' : 'active'
    await updateDoc(doc(db, 'organizations', org.id), { status: newStatus, updatedAt: serverTimestamp() })
    toast.success(`Organización ${newStatus === 'active' ? 'activada' : 'suspendida'}`)
    onRefresh()
  }

  const resendAccess = async (org) => {
    const newPass = window.prompt(
      `Reenviar acceso a ${org.ownerEmail}\n\nEscribe una nueva contraseña (mín. 6 caracteres):\n(Si la dejas en blanco solo se reenvía el correo con la contraseña que elijas)`
    )
    if (newPass === null) return
    if (newPass && newPass.length < 6) { toast.error('Mínimo 6 caracteres'); return }
    try {
      // Si se dio nueva contraseña, actualizarla vía la función existente
      if (newPass) {
        const res = await fetch('/.netlify/functions/create-org-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: org.ownerEmail, password: newPass, existingOrgId: org.id }),
        })
        const result = await res.json()
        if (!res.ok) throw new Error(result.error || 'Error actualizando contraseña')
      }
      // El aviso al cliente es opcional: durante la configuración inicial
      // conviene cambiar la contraseña sin que le llegue nada todavía.
      if (newPass && !window.confirm(
        `Contraseña actualizada a la que escribiste.\n\n¿Enviar también el correo con los accesos a ${org.ownerEmail}?\n\nCancelar = la contraseña queda cambiada pero el cliente no recibe ningún correo.`
      )) {
        toast.success('Contraseña actualizada — sin aviso al cliente')
        return
      }

      // Enviar correo
      const passToSend = newPass || '(La contraseña no fue cambiada — usa tu contraseña actual)'
      await fetch('/.netlify/functions/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: newPass ? 'reset_password' : 'welcome_org',
          to: org.ownerEmail,
          data: {
            nombre: org.ownerNombre || org.ownerEmail.split('@')[0],
            orgName: org.name,
            email: org.ownerEmail,
            password: passToSend,
            newPassword: passToSend,
          },
        }),
      })
      toast.success(`Correo enviado a ${org.ownerEmail}`)
    } catch (e) {
      toast.error(e.message)
    }
  }

  return (
    <div className="sa-content">
      <div className="sa-card">
        <div className="sa-card-header">
          <div className="sa-card-title">Organizaciones ({orgs.length})</div>
          <Btn variant="white" onClick={openNew}>+ Nueva organización</Btn>
        </div>
        <div className="sa-table-scroll">
        <table className="sa-table">
          <thead>
            <tr>
              <th>Administrador</th>
              <th>Organización</th>
              <th>Correo</th>
              <th>Plan</th>
              <th>Extras</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {orgs.map(org => (
              <tr key={org.id}>
                <td style={{ fontWeight: 700 }}>
                  {[org.ownerNombre, org.ownerApellido].filter(Boolean).join(' ') || '—'}
                </td>
                <td>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{org.name}</div>
                </td>
                <td style={{ fontSize: 13, color: 'var(--gray-4)' }}>{org.ownerEmail}</td>
                <td>
                  {org.planName
                    ? <Badge color="blue">{org.planName}</Badge>
                    : <span style={{ fontSize: 13, color: 'var(--gray-5)' }}>{org.plan || '—'}</span>
                  }
                </td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {ADDONS.map(addon => {
                      const on = tieneExtra(org, addon.id)
                      return (
                        <button
                          key={addon.id}
                          onClick={() => toggleAddon(org, addon)}
                          title={`${addon.nombre} — ${addon.descripcion}`}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            padding: '3px 9px', borderRadius: 999, cursor: 'pointer',
                            fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
                            border: `1px solid ${on ? 'var(--green)' : 'var(--gray-2)'}`,
                            background: on ? 'rgba(0,200,83,0.12)' : 'transparent',
                            color: on ? 'var(--green)' : 'var(--gray-4)',
                          }}
                        >
                          <span style={{
                            width: 6, height: 6, borderRadius: 999,
                            background: on ? 'var(--green)' : 'var(--gray-3)',
                          }} />
                          {addon.nombre}
                        </button>
                      )
                    })}
                  </div>
                </td>
                <td>
                  <span className="sa-dot" style={{ background: org.status === 'active' ? 'var(--green)' : 'var(--red)', marginRight: 5 }} />
                  <span style={{ fontSize: 13, color: 'var(--gray-4)' }}>{org.status || 'active'}</span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 4, whiteSpace: 'nowrap' }}>
                    <Btn sm variant="ghost" onClick={() => openEdit(org)}>Editar</Btn>
                    <Btn sm variant="ghost" onClick={() => resendAccess(org)} title="Enviar correo de acceso al administrador">
                      <Mail size={12} />
                    </Btn>
                    {!org.ownerId && (
                      <Btn sm variant="ghost" onClick={() => repairAuth(org)} disabled={repairing === org.id}
                        title="La org no tiene usuario en Firebase Auth. Haz clic para crearlo.">
                        {repairing === org.id ? '...' : <Key size={12} />}
                      </Btn>
                    )}
                    <Btn sm variant={org.status === 'active' ? 'danger' : 'ghost'} onClick={() => toggleStatus(org)}>
                      {org.status === 'active' ? 'Suspender' : 'Activar'}
                    </Btn>
                    <Btn sm variant="danger" onClick={() => deleteOrg(org)} disabled={deleting === org.id}>
                      {deleting === org.id ? '...' : <Trash2 size={12} />}
                    </Btn>
                  </div>
                </td>
              </tr>
            ))}
            {orgs.length === 0 && (
              <tr><td colSpan={7}><div className="sa-empty"><div className="sa-empty-icon" style={{ display: "flex", justifyContent: "center" }}><Building2 size={32} strokeWidth={1.5} /></div><div className="sa-empty-text">Sin organizaciones — crea la primera</div></div></td></tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      {showModal && (
        <Modal
          title={editOrg ? `Editar: ${editOrg.name}` : 'Nueva organización'}
          onClose={() => setShowModal(false)}
          actions={<>
            <Btn variant="ghost" onClick={() => setShowModal(false)}>Cancelar</Btn>
            <Btn variant="white" onClick={save} disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Btn>
          </>}
        >
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Nombre del administrador</label>
              <input className="sa-form-input" value={form.ownerNombre} onChange={e => setForm(f => ({ ...f, ownerNombre: e.target.value }))} placeholder="Carlos" />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Apellido</label>
              <input className="sa-form-input" value={form.ownerApellido} onChange={e => setForm(f => ({ ...f, ownerApellido: e.target.value }))} placeholder="Medina" />
            </div>
          </div>
          <div className="sa-form-group">
            <label className="sa-form-label">Empresa / Organización</label>
            <input className="sa-form-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Aktivz" />
          </div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Email del administrador</label>
              <input className="sa-form-input" type="email" value={form.ownerEmail} onChange={e => setForm(f => ({ ...f, ownerEmail: e.target.value }))} placeholder="carlos@aktivz.com" />
              {editOrg && form.ownerEmail.trim().toLowerCase() !== (editOrg.ownerEmail || '').toLowerCase() && (
                <div style={{ fontSize: 12, color: '#b26a00', marginTop: 6, lineHeight: 1.5 }}>
                  Esto también cambia la cuenta con la que entra a la app. A partir de entonces
                  tendrá que iniciar sesión con <strong>{form.ownerEmail.trim()}</strong>; su contraseña no cambia.
                </div>
              )}
            </div>
            {!editOrg && (
              <div className="sa-form-group">
                <label className="sa-form-label">Password inicial</label>
                <input className="sa-form-input" type="password" value={form.ownerPassword} onChange={e => setForm(f => ({ ...f, ownerPassword: e.target.value }))} placeholder="Mínimo 6 caracteres" />
              </div>
            )}
          </div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Plan contratado</label>
              <select className="sa-form-input sa-form-select" value={form.planId} onChange={e => setForm(f => ({ ...f, planId: e.target.value }))}>
                <option value="">— Sin plan —</option>
                {plans.map(p => (
                  <option key={p.id} value={p.id}>{p.name} · ${p.monthlyUSD} USD/mes</option>
                ))}
              </select>
              {form.planId && (() => {
                const pl = plans.find(p => p.id === form.planId)
                return pl ? (
                  <div style={{ marginTop: 6, fontSize: 12, color: 'var(--gray-4)' }}>
                    {pl.features?.length || 0} módulos · {pl.maxUsers === 999 ? '∞' : pl.maxUsers} usuarios · {pl.maxLeads === 999999 ? '∞' : pl.maxLeads?.toLocaleString()} leads
                  </div>
                ) : null
              })()}
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Estado</label>
              <select className="sa-form-input sa-form-select" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                <option value="active">Activo</option>
                <option value="suspended">Suspendido</option>
                <option value="trial">Trial</option>
              </select>
            </div>
          </div>
          <div className="sa-form-group">
            <label className="sa-form-label">Usuarios máximos (override)</label>
            <input className="sa-form-input" type="number" min="1" value={form.maxUsers} onChange={e => setForm(f => ({ ...f, maxUsers: e.target.value }))} placeholder={`Del plan: ${plans.find(p => p.id === form.planId)?.maxUsers ?? '—'}`} />
            <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 3 }}>Deja vacío para heredar del plan · 999 para ilimitado</div>
          </div>
        </Modal>
      )}
    </div>
  )
}

// RESELLERS
function Resellers({ resellers, orgs, onRefresh }) {
  const [showModal, setShowModal] = useState(false)
  const [editR, setEditR] = useState(null)
  const [form, setForm] = useState({ name: '', email: '', phone: '', commissionPct: 20, setupFee: 2000, monthlyFee: 300, maxOrgs: 10, status: 'active' })
  const [saving, setSaving] = useState(false)

  const openNew = () => { setEditR(null); setForm({ name: '', email: '', phone: '', commissionPct: 20, setupFee: 2000, monthlyFee: 300, maxOrgs: 10, status: 'active' }); setShowModal(true) }
  const openEdit = (r) => { setEditR(r); setForm({ ...r }); setShowModal(true) }

  const save = async () => {
    if (!form.name || !form.email) { toast.error('Nombre y email requeridos'); return }
    setSaving(true)
    try {
      if (editR) {
        await updateDoc(doc(db, 'resellers', editR.id), { ...form, updatedAt: serverTimestamp() })
      } else {
        await addDoc(collection(db, 'resellers'), { ...form, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      }
      toast.success(editR ? 'Reseller actualizado' : 'Reseller creado')
      setShowModal(false)
      onRefresh()
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  return (
    <div className="sa-content">
      <div className="sa-card">
        <div className="sa-card-header">
          <div className="sa-card-title">Resellers ({resellers.length})</div>
          <Btn variant="white" onClick={openNew}>+ Nuevo reseller</Btn>
        </div>
        <table className="sa-table">
          <thead>
            <tr>
              <th>Reseller</th>
              <th>Comisión</th>
              <th>Setup fee</th>
              <th>Mensualidad</th>
              <th>Orgs activas</th>
              <th>Max orgs</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {resellers.map(r => {
              const activeOrgs = orgs.filter(o => o.resellerId === r.id).length
              return (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{r.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--gray-4)' }}>{r.email}</div>
                  </td>
                  <td style={{ fontWeight: 700, color: 'var(--green)' }}>{r.commissionPct}%</td>
                  <td>${r.setupFee?.toLocaleString()} USD</td>
                  <td>${r.monthlyFee?.toLocaleString()} USD</td>
                  <td style={{ fontWeight: 700 }}>{activeOrgs}</td>
                  <td style={{ color: 'var(--gray-4)' }}>{r.maxOrgs}</td>
                  <td><Badge color={r.status === 'active' ? 'green' : 'red'}>{r.status}</Badge></td>
                  <td><Btn sm variant="ghost" onClick={() => openEdit(r)}>Editar</Btn></td>
                </tr>
              )
            })}
            {resellers.length === 0 && (
              <tr><td colSpan={8}><div className="sa-empty"><div className="sa-empty-icon" style={{ display: "flex", justifyContent: "center" }}><Handshake size={32} strokeWidth={1.5} /></div><div className="sa-empty-text">Sin resellers — agrega el primero</div></div></td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <Modal
          title={editR ? `Editar: ${editR.name}` : 'Nuevo reseller'}
          onClose={() => setShowModal(false)}
          actions={<>
            <Btn variant="ghost" onClick={() => setShowModal(false)}>Cancelar</Btn>
            <Btn variant="white" onClick={save} disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Btn>
          </>}
        >
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Nombre del reseller</label>
              <input className="sa-form-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Agencia XYZ" />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Email</label>
              <input className="sa-form-input" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
          </div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Teléfono</label>
              <input className="sa-form-input" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="+52..." />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Comisión (%)</label>
              <input className="sa-form-input" type="number" min="0" max="100" value={form.commissionPct} onChange={e => setForm(f => ({ ...f, commissionPct: parseFloat(e.target.value) }))} />
            </div>
          </div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Setup fee (USD)</label>
              <input className="sa-form-input" type="number" value={form.setupFee} onChange={e => setForm(f => ({ ...f, setupFee: parseFloat(e.target.value) }))} />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Mensualidad (USD)</label>
              <input className="sa-form-input" type="number" value={form.monthlyFee} onChange={e => setForm(f => ({ ...f, monthlyFee: parseFloat(e.target.value) }))} />
            </div>
          </div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Máx. organizaciones</label>
              <input className="sa-form-input" type="number" value={form.maxOrgs} onChange={e => setForm(f => ({ ...f, maxOrgs: parseInt(e.target.value) }))} />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Estado</label>
              <select className="sa-form-input sa-form-select" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                <option value="active">Activo</option>
                <option value="suspended">Suspendido</option>
              </select>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

// ALL FEATURES CATALOG
const COLOR_OPTIONS = ['#8e8e93','#0066ff','#7c3aed','#00c853','#ff9500','#ff3b30','#00b8d9','#f97316']
const MODULE_TAGS = ['CRM', 'Tools']

const EMPTY_PLAN = {
  name: '', color: '#0066ff', monthlyUSD: 49, annualUSD: 41, monthlyMXN: 0,
  maxUsers: 1, maxLeads: 500, features: [], status: 'active',
  // El precio de Stripe vive en el plan, no en cada cliente. Uno por moneda:
  // la organización dice en cuál paga y el checkout toma el que toca.
  stripePriceIdUSD: '', stripePriceIdMXN: '',
  stripePriceIdUSDAnual: '', stripePriceIdMXNAnual: '',
  // Lo que se cobra por cada lead por encima del cupo.
  precioLeadExtraMXN: 0, precioLeadExtraUSD: 0,
}

// PLANS
function Plans() {
  const [plans, setPlans] = useState([])
  const [implementations, setImplementations] = useState([])
  const [loading, setLoading] = useState(true)
  const [showPlanModal, setShowPlanModal] = useState(false)
  const [showImplModal, setShowImplModal] = useState(false)
  const [editPlan, setEditPlan] = useState(null)
  const [editImpl, setEditImpl] = useState(null)
  const [planForm, setPlanForm] = useState(EMPTY_PLAN)
  const [implForm, setImplForm] = useState({ name: '', description: '', priceUSD: 1400, type: 'raiz', status: 'active' })
  const [saving, setSaving] = useState(false)
  const [activeModuleTab, setActiveModuleTab] = useState('CRM')

  useEffect(() => {
    const unsub1 = onSnapshot(collection(db, 'plans'), snap => {
      setPlans(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    const unsub2 = onSnapshot(collection(db, 'flowhub_implementations'), snap => {
      setImplementations(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    })
    return () => { unsub1(); unsub2() }
  }, [])

  const openNewPlan = () => { setEditPlan(null); setPlanForm(EMPTY_PLAN); setActiveModuleTab('CRM'); setShowPlanModal(true) }
  const openEditPlan = (plan) => { setEditPlan(plan); setPlanForm({ ...EMPTY_PLAN, ...plan }); setActiveModuleTab('CRM'); setShowPlanModal(true) }
  const openNewImpl = () => { setEditImpl(null); setImplForm({ name: '', description: '', priceUSD: 1400, type: 'raiz', status: 'active' }); setShowImplModal(true) }
  const openEditImpl = (impl) => { setEditImpl(impl); setImplForm({ ...impl }); setShowImplModal(true) }

  const savePlan = async () => {
    if (!planForm.name) { toast.error('El nombre del plan es requerido'); return }
    setSaving(true)
    try {
      if (editPlan) {
        await updateDoc(doc(db, 'plans', editPlan.id), { ...planForm, updatedAt: serverTimestamp() })

        // Propagar límites a todas las orgs que usan este plan
        // (algunas orgs usan campo 'planId', otras usan 'plan')
        const [snap1, snap2] = await Promise.all([
          getDocs(query(collection(db, 'organizations'), where('planId', '==', editPlan.id))),
          getDocs(query(collection(db, 'organizations'), where('plan', '==', editPlan.id))),
        ])
        const seen = new Set()
        const allOrgDocs = [...snap1.docs, ...snap2.docs].filter(d => {
          if (seen.has(d.id)) return false
          seen.add(d.id)
          return true
        })
        const updates = allOrgDocs.map(orgDoc =>
          updateDoc(doc(db, 'organizations', orgDoc.id), {
            maxUsers: planForm.maxUsers,
            maxLeads: planForm.maxLeads,
            modules: planForm.features || [],
            planName: planForm.name,
            updatedAt: serverTimestamp(),
          })
        )
        await Promise.all(updates)
        if (updates.length > 0) toast.success(`Plan actualizado — ${updates.length} org(s) sincronizadas`)
        else toast.success('Plan actualizado')
      } else {
        await addDoc(collection(db, 'plans'), { ...planForm, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
        toast.success('Plan creado')
      }
      setShowPlanModal(false)
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  const deletePlan = async (planId) => {
    if (!window.confirm('¿Eliminar este plan?')) return
    await deleteDoc(doc(db, 'plans', planId))
    toast.success('Plan eliminado')
  }

  const saveImpl = async () => {
    if (!implForm.name) { toast.error('El nombre es requerido'); return }
    setSaving(true)
    try {
      if (editImpl) {
        await updateDoc(doc(db, 'flowhub_implementations', editImpl.id), { ...implForm, updatedAt: serverTimestamp() })
        toast.success('Implementación actualizada')
      } else {
        await addDoc(collection(db, 'flowhub_implementations'), { ...implForm, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
        toast.success('Implementación creada')
      }
      setShowImplModal(false)
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  const deleteImpl = async (implId) => {
    if (!window.confirm('¿Eliminar esta implementación?')) return
    await deleteDoc(doc(db, 'flowhub_implementations', implId))
    toast.success('Implementación eliminada')
  }

  const toggleFeature = (featId) => {
    setPlanForm(f => ({
      ...f,
      features: f.features?.includes(featId)
        ? f.features.filter(id => id !== featId)
        : [...(f.features || []), featId]
    }))
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--gray-4)' }}>Cargando planes...</div>

  return (
    <div className="sa-content">
      {/* PLANES */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 16, fontWeight: 800 }}>Planes de suscripción</div>
          <div style={{ fontSize: 13, color: 'var(--gray-4)', marginTop: 2 }}>Cada plan es un producto en el catálogo del distribuidor</div>
        </div>
        <Btn variant="white" onClick={openNewPlan}><Plus size={14} /> Nuevo plan</Btn>
      </div>

      <div className="sa-card" style={{ marginBottom: 32 }}>
        <table className="sa-table">
          <thead>
            <tr>
              <th>Plan</th>
              <th>Mensual USD</th>
              <th>Mensual MXN</th>
              <th>Anual/mes</th>
              <th>Usuarios</th>
              <th>Leads</th>
              <th>Funciones</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {plans.map(plan => (
              <tr key={plan.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: plan.color || '#8e8e93', flexShrink: 0 }} />
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{plan.name}</div>
                  </div>
                </td>
                <td style={{ fontWeight: 700, color: '#0066ff' }}>${plan.monthlyUSD} USD</td>
                <td style={{ fontWeight: 600, color: plan.monthlyMXN > 0 ? '#00b4d8' : '#334155' }}>{plan.monthlyMXN > 0 ? `$${plan.monthlyMXN?.toLocaleString()} MXN` : '—'}</td>
                <td style={{ color: 'var(--gray-4)' }}>${plan.annualUSD || '—'} USD</td>
                <td style={{ fontWeight: 600 }}>{plan.maxUsers === 999 || plan.maxUsers === 0 ? '∞' : plan.maxUsers}</td>
                <td style={{ fontWeight: 600 }}>{plan.maxLeads === 999999 || plan.maxLeads === 0 ? '∞' : (plan.maxLeads || '—')?.toLocaleString?.()}</td>
                <td><Badge color="blue">{plan.features?.length || 0} funciones</Badge></td>
                <td><Badge color={plan.status === 'active' ? 'green' : 'red'}>{plan.status === 'active' ? 'Activo' : 'Inactivo'}</Badge></td>
                <td>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <Btn sm variant="ghost" onClick={() => openEditPlan(plan)}>Editar</Btn>
                    <Btn sm variant="danger" onClick={() => deletePlan(plan.id)}><Trash2 size={12} /></Btn>
                  </div>
                </td>
              </tr>
            ))}
            {plans.length === 0 && (
              <tr><td colSpan={8}>
                <div className="sa-empty">
                  <div className="sa-empty-icon" style={{ display: 'flex', justifyContent: 'center' }}><Package size={32} strokeWidth={1.5} /></div>
                  <div className="sa-empty-text">Sin planes — crea el primero</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* IMPLEMENTACIONES */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 16, fontWeight: 800 }}>Implementaciones</div>
          <div style={{ fontSize: 13, color: 'var(--gray-4)', marginTop: 2 }}>Productos independientes que se crean en el catálogo del distribuidor al activarse</div>
        </div>
        <Btn variant="white" onClick={openNewImpl}><Plus size={14} /> Nueva implementación</Btn>
      </div>

      <div className="sa-card" style={{ marginBottom: 16 }}>
        <table className="sa-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Precio</th>
              <th>Descripción</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {implementations.map(impl => (
              <tr key={impl.id}>
                <td style={{ fontWeight: 700 }}>{impl.name}</td>
                <td><Badge color={impl.type === 'raiz' ? 'purple' : 'blue'}>{impl.type === 'raiz' ? 'Cliente raíz' : 'Distribuidor'}</Badge></td>
                <td style={{ fontWeight: 700, color: '#0066ff' }}>${impl.priceUSD?.toLocaleString()} USD</td>
                <td style={{ fontSize: 13, color: 'var(--gray-4)', maxWidth: 240 }}>{impl.description || '—'}</td>
                <td><Badge color={impl.status === 'active' ? 'green' : 'red'}>{impl.status === 'active' ? 'Activo' : 'Inactivo'}</Badge></td>
                <td>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <Btn sm variant="ghost" onClick={() => openEditImpl(impl)}>Editar</Btn>
                    <Btn sm variant="danger" onClick={() => deleteImpl(impl.id)}><Trash2 size={12} /></Btn>
                  </div>
                </td>
              </tr>
            ))}
            {implementations.length === 0 && (
              <tr><td colSpan={6}>
                <div className="sa-empty">
                  <div className="sa-empty-icon" style={{ display: 'flex', justifyContent: 'center' }}><Package size={32} strokeWidth={1.5} /></div>
                  <div className="sa-empty-text">Sin implementaciones — crea la primera</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ padding: '12px 16px', background: 'rgba(0,102,255,0.05)', border: '1px solid rgba(0,102,255,0.15)', borderRadius: 10, fontSize: 13, color: '#4d9fff' }}>
        ℹ️ Al aprobar un distribuidor, los planes e implementaciones activos se crean automáticamente en su catálogo de productos con los precios configurados aquí.
      </div>

      {/* MODAL PLAN */}
      {showPlanModal && (
        <Modal
          light
          title={editPlan ? `Editar: ${editPlan.name}` : 'Nuevo plan'}
          onClose={() => setShowPlanModal(false)}
          actions={<>
            <Btn variant="ghost" onClick={() => setShowPlanModal(false)}>Cancelar</Btn>
            <Btn variant="white" onClick={savePlan} disabled={saving}>{saving ? 'Guardando...' : 'Guardar plan'}</Btn>
          </>}
        >
          {/* Color + nombre */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 14 }}>
            <div>
              <div className="sa-form-label" style={{ marginBottom: 5 }}>Color</div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', width: 120 }}>
                {COLOR_OPTIONS.map(c => (
                  <div key={c} onClick={() => setPlanForm(f => ({ ...f, color: c }))}
                    style={{ width: 22, height: 22, borderRadius: '50%', background: c, cursor: 'pointer', border: planForm.color === c ? '3px solid #070708' : '2px solid transparent', transition: 'all 0.1s' }} />
                ))}
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div className="sa-form-group" style={{ margin: 0 }}>
                <label className="sa-form-label">Nombre del plan</label>
                <input className="sa-form-input" value={planForm.name} onChange={e => setPlanForm(f => ({ ...f, name: e.target.value }))} placeholder="Plan Básico" />
              </div>
            </div>
          </div>

          {/* Precios */}
          <div className="sa-form-row" style={{ marginBottom: 14 }}>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Precio mensual (USD)</label>
              <input className="sa-form-input" type="number" min="0" value={planForm.monthlyUSD} onChange={e => setPlanForm(f => ({ ...f, monthlyUSD: parseFloat(e.target.value) }))} />
            </div>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Precio anual / mes (USD)</label>
              <input className="sa-form-input" type="number" min="0" value={planForm.annualUSD} onChange={e => setPlanForm(f => ({ ...f, annualUSD: parseFloat(e.target.value) }))} />
            </div>
          </div>
          <div className="sa-form-row" style={{ marginBottom: 14 }}>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Precio mensual MXN <span style={{ fontWeight: 400, color: 'var(--gray-4)' }}>(opcional — Mercado Pago)</span></label>
              <input className="sa-form-input" type="number" min="0" placeholder="0 = no disponible en MXN"
                value={planForm.monthlyMXN || ''}
                onChange={e => setPlanForm(f => ({ ...f, monthlyMXN: e.target.value ? parseFloat(e.target.value) : 0 }))} />
              <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 3 }}>Deja en 0 si no se vende por Mercado Pago</div>
            </div>
            <div style={{ flex: 1 }} />
          </div>

          {/* Los Price ID de Stripe, uno por moneda. Sin esto el checkout no
              sabe qué cobrar y la organización no puede pagar. */}
          <div className="sa-form-row" style={{ marginBottom: 14 }}>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Stripe Price ID — USD</label>
              <input className="sa-form-input" type="text" placeholder="price_1AbCdEf…"
                value={planForm.stripePriceIdUSD || ''}
                onChange={e => setPlanForm(f => ({ ...f, stripePriceIdUSD: e.target.value.trim() }))} />
              <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 3 }}>Stripe → Products → este plan → el precio en USD</div>
            </div>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Stripe Price ID — MXN</label>
              <input className="sa-form-input" type="text" placeholder="price_1XyZ…"
                value={planForm.stripePriceIdMXN || ''}
                onChange={e => setPlanForm(f => ({ ...f, stripePriceIdMXN: e.target.value.trim() }))} />
              <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 3 }}>El precio en pesos del mismo producto</div>
            </div>
          </div>

          {/* Lo que se cobra por cada lead por encima del cupo del plan. Al
              cierre de cada mes se agrega como una linea a la proxima factura
              del cliente. En cero, no se cobra excedente. */}
          <div className="sa-form-row" style={{ marginBottom: 14 }}>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Lead extra — MXN</label>
              <input className="sa-form-input" type="number" min="0" step="0.5" placeholder="0 = no se cobra"
                value={planForm.precioLeadExtraMXN || ''}
                onChange={e => setPlanForm(f => ({ ...f, precioLeadExtraMXN: e.target.value ? parseFloat(e.target.value) : 0 }))} />
            </div>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Lead extra — USD</label>
              <input className="sa-form-input" type="number" min="0" step="0.5" placeholder="0 = no se cobra"
                value={planForm.precioLeadExtraUSD || ''}
                onChange={e => setPlanForm(f => ({ ...f, precioLeadExtraUSD: e.target.value ? parseFloat(e.target.value) : 0 }))} />
            </div>
          </div>

          {/* El anual no es el mensual por doce —son diez meses—, así que en
              Stripe es un precio propio y necesita su propio identificador. */}
          <div className="sa-form-row" style={{ marginBottom: 14 }}>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Stripe Price ID — USD anual</label>
              <input className="sa-form-input" type="text" placeholder="price_…"
                value={planForm.stripePriceIdUSDAnual || ''}
                onChange={e => setPlanForm(f => ({ ...f, stripePriceIdUSDAnual: e.target.value.trim() }))} />
            </div>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Stripe Price ID — MXN anual</label>
              <input className="sa-form-input" type="text" placeholder="price_…"
                value={planForm.stripePriceIdMXNAnual || ''}
                onChange={e => setPlanForm(f => ({ ...f, stripePriceIdMXNAnual: e.target.value.trim() }))} />
            </div>
          </div>

          {/* Límites */}
          <div className="sa-form-row" style={{ marginBottom: 14 }}>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Usuarios máximos</label>
              <input className="sa-form-input" type="number" min="1" value={planForm.maxUsers} onChange={e => setPlanForm(f => ({ ...f, maxUsers: parseInt(e.target.value) }))} />
              <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 3 }}>Usa 999 para ilimitado</div>
            </div>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Leads activos máximos</label>
              <input className="sa-form-input" type="number" min="0" value={planForm.maxLeads} onChange={e => setPlanForm(f => ({ ...f, maxLeads: parseInt(e.target.value) }))} />
              <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 3 }}>Usa 999999 para ilimitado</div>
            </div>
          </div>

          {/* Estado */}
          <div className="sa-form-group" style={{ marginBottom: 16 }}>
            <label className="sa-form-label">Estado</label>
            <select className="sa-form-input sa-form-select" value={planForm.status} onChange={e => setPlanForm(f => ({ ...f, status: e.target.value }))}>
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          </div>

          <div className="sa-divider" />

          {/* Módulos */}
          <div className="sa-form-label" style={{ marginBottom: 10 }}>
            Módulos incluidos — {planForm.features?.length || 0} seleccionados
          </div>
          <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
            {MODULE_TAGS.map(tag => (
              <button key={tag} onClick={() => setActiveModuleTab(tag)}
                style={{ padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: 'none', background: activeModuleTab === tag ? '#070708' : 'rgba(0,0,0,0.06)', color: activeModuleTab === tag ? 'white' : 'var(--gray-4)', fontFamily: "'Inter',sans-serif" }}>
                {tag}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {MODULES_CATALOG.filter(m => m.tag === activeModuleTab).map(mod => {
              const on = planForm.features?.includes(mod.id)
              return (
                <div key={mod.id} onClick={() => toggleFeature(mod.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 8, cursor: 'pointer', border: `1.5px solid ${on ? 'rgba(0,102,255,0.3)' : 'rgba(0,0,0,0.08)'}`, background: on ? 'rgba(0,102,255,0.06)' : 'transparent', transition: 'all 0.1s' }}>
                  <div style={{ width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${on ? '#0066ff' : 'rgba(0,0,0,0.15)'}`, background: on ? '#0066ff' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {on && <Check size={10} color="white" />}
                  </div>
                  <span style={{ fontSize: 15, color: on ? '#0066ff' : 'var(--gray-3)', flexShrink: 0 }}>{mod.icon}</span>
                  <div style={{ fontSize: 13, fontWeight: 600, color: on ? '#4d9fff' : '#070708' }}>{mod.name}</div>
                </div>
              )
            })}
          </div>
        </Modal>
      )}

      {/* MODAL IMPLEMENTACIÓN */}
      {showImplModal && (
        <Modal
          light
          title={editImpl ? `Editar: ${editImpl.name}` : 'Nueva implementación'}
          onClose={() => setShowImplModal(false)}
          actions={<>
            <Btn variant="ghost" onClick={() => setShowImplModal(false)}>Cancelar</Btn>
            <Btn variant="white" onClick={saveImpl} disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Btn>
          </>}
        >
          <div className="sa-form-group">
            <label className="sa-form-label">Nombre</label>
            <input className="sa-form-input" value={implForm.name} onChange={e => setImplForm(f => ({ ...f, name: e.target.value }))} placeholder="Implementación Raíz" />
          </div>
          <div className="sa-form-row">
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Tipo</label>
              <select className="sa-form-input sa-form-select" value={implForm.type} onChange={e => setImplForm(f => ({ ...f, type: e.target.value }))}>
                <option value="raiz">Cliente raíz</option>
                <option value="distribuidor">Distribuidor</option>
              </select>
            </div>
            <div className="sa-form-group" style={{ margin: 0 }}>
              <label className="sa-form-label">Precio (USD)</label>
              <input className="sa-form-input" type="number" min="0" value={implForm.priceUSD} onChange={e => setImplForm(f => ({ ...f, priceUSD: parseFloat(e.target.value) }))} />
            </div>
          </div>
          <div className="sa-form-group">
            <label className="sa-form-label">Descripción</label>
            <textarea className="sa-form-input" rows={3} style={{ resize: 'vertical' }} value={implForm.description} onChange={e => setImplForm(f => ({ ...f, description: e.target.value }))} placeholder="Qué incluye esta implementación..." />
          </div>
          <div className="sa-form-group">
            <label className="sa-form-label">Estado</label>
            <select className="sa-form-input sa-form-select" value={implForm.status} onChange={e => setImplForm(f => ({ ...f, status: e.target.value }))}>
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          </div>
        </Modal>
      )}
    </div>
  )
}

// API CONFIG
function ApiConfig({ orgs }) {
  const [selectedOrg, setSelectedOrg] = useState('')
  const [config, setConfig] = useState({
    metaPageAccessToken: '', metaVerifyToken: '', whatsappToken: '', whatsappPhoneId: '',
    openaiApiKey: '', instagramPageId: '', facebookPageId: '',
  })
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!selectedOrg) return
    setLoading(true)
    getDoc(doc(db, 'organizations', selectedOrg, 'settings', 'apis'))
      .then(snap => { if (snap.exists()) setConfig({ ...config, ...snap.data() }) })
      .finally(() => setLoading(false))
  }, [selectedOrg])

  const save = async () => {
    if (!selectedOrg) { toast.error('Selecciona una organización'); return }
    setSaving(true)
    try {
      await setDoc(doc(db, 'organizations', selectedOrg, 'settings', 'apis'), {
        ...config, updatedAt: serverTimestamp()
      })
      toast.success('APIs guardadas')
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  const Field = ({ label, id, type = 'text', placeholder }) => (
    <div className="sa-form-group">
      <label className="sa-form-label">{label}</label>
      <input
        className="sa-form-input"
        type={type}
        value={config[id] || ''}
        onChange={e => setConfig(c => ({ ...c, [id]: e.target.value }))}
        placeholder={placeholder}
      />
    </div>
  )

  return (
    <div className="sa-content">
      <div className="sa-card">
        <div className="sa-card-header">
          <div className="sa-card-title">Configuración de APIs por organización</div>
        </div>
        <div style={{ padding: '20px 20px 0' }}>
          <div className="sa-form-group">
            <label className="sa-form-label">Organización</label>
            <select className="sa-form-input sa-form-select" value={selectedOrg} onChange={e => setSelectedOrg(e.target.value)}>
              <option value="">— Selecciona una organización —</option>
              {orgs.map(o => <option key={o.id} value={o.id}>{o.name} — {o.ownerEmail}</option>)}
            </select>
          </div>
        </div>

        {selectedOrg && !loading && (
          <div style={{ padding: '0 20px 20px' }}>
            <div className="sa-api-section">
              <div className="sa-api-title"><MessageSquare size={16} /> Meta — Messenger & Instagram</div>
              <div className="sa-api-grid">
                <Field label="Page Access Token" id="metaPageAccessToken" placeholder="EAAGm0..." />
                <Field label="Verify Token" id="metaVerifyToken" placeholder="flowcrm2025" />
                <Field label="Facebook Page ID" id="facebookPageId" placeholder="128809..." />
                <Field label="Instagram Page ID" id="instagramPageId" placeholder="178..." />
              </div>
            </div>
            <div className="sa-divider" />
            <div className="sa-api-section">
              <div className="sa-api-title"><Smartphone size={16} /> WhatsApp Business</div>
              <div className="sa-api-grid">
                <Field label="WhatsApp Token" id="whatsappToken" placeholder="EAAGm0..." />
                <Field label="Phone Number ID" id="whatsappPhoneId" placeholder="123456..." />
              </div>
            </div>
            <div className="sa-divider" />
            <div className="sa-api-section">
              <div className="sa-api-title"><Bot size={16} /> OpenAI</div>
              <div className="sa-api-grid">
                <Field label="API Key" id="openaiApiKey" type="password" placeholder="sk-..." />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <Btn variant="white" onClick={save} disabled={saving}>{saving ? 'Guardando...' : <><Save size={14} style={{ marginRight: 4 }} /> Guardar APIs</>}</Btn>
            </div>
          </div>
        )}

        {selectedOrg && loading && (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--gray-4)', fontSize: 15 }}>Cargando configuración...</div>
        )}

        {!selectedOrg && (
          <div className="sa-empty" style={{ padding: '32px 20px' }}>
            <div className="sa-empty-icon" style={{ display: "flex", justifyContent: "center" }}><Key size={32} strokeWidth={1.5} /></div>
            <div className="sa-empty-text">Selecciona una organización para configurar sus APIs</div>
          </div>
        )}
      </div>
    </div>
  )
}

// QUOTER — embeds the standalone quoter logic
function Quoter() {
  const [form, setForm] = useState({
    name: '', company: '', users: 1, validityDays: 10,
    implTime: '30 días hábiles', implPrice: '', implCurrency: 'MXN',
    saasPrice: '50', saasCurrency: 'USD',
    paymentTerms: '100% por adelantado de contado',
    payLink: '', payBtnText: 'Pagar implementación',
    folio: '', notes: '',
  })
  const [selectedModules, setSelectedModules] = useState(new Set(['pipeline', 'inbox', 'agent', 'analytics']))

  const genFolio = () => {
    const now = new Date()
    return `QC-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(Math.random() * 900 + 100)}`
  }

  useEffect(() => {
    if (!form.folio) setForm(f => ({ ...f, folio: genFolio() }))
  }, [])

  const toggleMod = (id) => {
    setSelectedModules(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const formatDate = (d) => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })

  const addBusinessDays = (date, days) => {
    let d = new Date(date), added = 0
    while (added < days) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) added++ }
    return d
  }

  const today = new Date()
  const expiry = addBusinessDays(today, form.validityDays || 10)
  const initials = [form.name.split(' ')[0]?.[0], form.name.split(' ')[1]?.[0]].filter(Boolean).join('').toUpperCase() || '?'
  const activeMods = MODULES_CATALOG.filter(m => selectedModules.has(m.id))

  const downloadHTML = () => {
    const preview = document.getElementById('sa-quote-preview')
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Cotización — ${form.company}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800;900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>body{font-family:Inter,sans-serif;background:#070708;color:white;margin:0;padding:0;}${document.querySelector('#sa-quote-style')?.textContent || ''}</style></head><body>${preview.innerHTML}</body></html>`
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    a.download = `cotizacion-${form.company.toLowerCase().replace(/\s+/g, '-')}-${form.folio}.html`
    a.click()
    toast.success('HTML descargado')
  }

  const f = form

  return (
    <div className="sa-content" style={{ maxWidth: '100%' }}>
      <style id="sa-quote-style">{`
        .q2-header { padding: 40px 48px 32px; display:flex; align-items:flex-start; justify-content:space-between; border-bottom:1px solid rgba(255,255,255,0.06); position:relative; overflow:hidden; }
        .q2-header::before { content:''; position:absolute; inset:0; background:radial-gradient(ellipse 60% 80% at 10% 50%,rgba(0,102,255,0.08) 0%,transparent 60%),radial-gradient(ellipse 40% 60% at 90% 30%,rgba(124,58,237,0.07) 0%,transparent 60%); pointer-events:none; }
        .q2-logo-row { display:flex; align-items:center; gap:10px; margin-bottom:18px; position:relative; z-index:1; }
        .q2-logo-icon { width:34px; height:34px; background:linear-gradient(135deg,#0066ff,#7c3aed); border-radius:9px; display:flex; align-items:center; justify-content:center; }
        .q2-logo-text { font-family:'Plus Jakarta Sans',sans-serif; font-size: 19px; font-weight:800; }
        .q2-logo-sub { font-size: 12px; color:#8e8e93; font-weight:500; letter-spacing:0.5px; text-transform:uppercase; }
        .q2-title { font-family:'Plus Jakarta Sans',sans-serif; font-size:26px; font-weight:900; letter-spacing:-0.5px; margin-bottom:5px; position:relative; z-index:1; }
        .q2-meta { font-size: 14px; color:#8e8e93; line-height:1.7; position:relative; z-index:1; }
        .q2-meta strong { color:#c7c7cc; }
        .q2-badge { display:inline-flex; align-items:center; gap:5px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:20px; padding:4px 11px; font-size: 13px; font-weight:600; color:#c7c7cc; margin-bottom:10px; }
        .q2-folio-dot { width:5px; height:5px; border-radius:50%; background:#ff9500; }
        .q2-client-section { padding:28px 48px; border-bottom:1px solid rgba(255,255,255,0.06); }
        .q2-client-card { background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:14px; padding:22px 26px; display:flex; gap:16px; align-items:center; }
        .q2-avatar { width:44px; height:44px; border-radius:12px; background:linear-gradient(135deg,#0066ff,#7c3aed); display:flex; align-items:center; justify-content:center; font-family:'Plus Jakarta Sans',sans-serif; font-size: 19px; font-weight:800; flex-shrink:0; }
        .q2-client-name { font-family:'Plus Jakarta Sans',sans-serif; font-size: 18px; font-weight:800; margin-bottom:2px; }
        .q2-client-co { font-size: 14px; color:#8e8e93; }
        .q2-client-meta { margin-left:auto; display:flex; gap:24px; }
        .q2-meta-item { text-align:right; }
        .q2-meta-label { font-size:9.5px; text-transform:uppercase; letter-spacing:0.5px; color:#3a3a3c; font-weight:700; margin-bottom:3px; }
        .q2-meta-value { font-family:'Plus Jakarta Sans',sans-serif; font-size: 15px; font-weight:700; color:#e8e8ed; }
        .q2-section { padding:28px 48px; border-bottom:1px solid rgba(255,255,255,0.06); }
        .q2-section-label { font-size:9.5px; text-transform:uppercase; letter-spacing:1px; color:#3a3a3c; font-weight:700; margin-bottom:5px; }
        .q2-section-title { font-family:'Plus Jakarta Sans',sans-serif; font-size:18px; font-weight:800; letter-spacing:-0.3px; margin-bottom:16px; }
        .q2-modules { display:flex; flex-direction:column; gap:8px; }
        .q2-module { background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:14px 18px; display:flex; gap:12px; }
        .q2-mod-icon { width:30px; height:30px; border-radius:7px; display:flex; align-items:center; justify-content:center; font-size: 15px; flex-shrink:0; }
        .q2-mod-name { font-family:'Plus Jakarta Sans',sans-serif; font-size: 15px; font-weight:700; margin-bottom:5px; }
        .q2-mod-features { display:flex; flex-wrap:wrap; gap:4px; }
        .q2-feat { font-size: 12px; color:#8e8e93; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.07); border-radius:4px; padding:2px 7px; }
        .q2-price-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px; }
        .q2-price-card { background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:14px; padding:22px; }
        .q2-price-card-hl { border-color:rgba(0,102,255,0.3); background:rgba(0,102,255,0.05); }
        .q2-price-label { font-size:9.5px; text-transform:uppercase; letter-spacing:0.8px; color:#8e8e93; font-weight:700; margin-bottom:7px; }
        .q2-price-amount { font-family:'Plus Jakarta Sans',sans-serif; font-size:32px; font-weight:900; letter-spacing:-1.5px; line-height:1; margin-bottom:5px; }
        .q2-price-amount span { font-size: 15px; font-weight:600; color:#8e8e93; letter-spacing:0; }
        .q2-price-note { font-size: 13px; color:#8e8e93; margin-bottom:10px; }
        .q2-includes { display:flex; flex-direction:column; gap:5px; }
        .q2-include { display:flex; align-items:center; gap:6px; font-size: 13px; color:#c7c7cc; }
        .q2-check { width:13px; height:13px; border-radius:50%; background:rgba(0,200,83,0.12); border:1px solid rgba(0,200,83,0.2); display:flex; align-items:center; justify-content:center; font-size:7px; color:#00c853; font-weight:700; flex-shrink:0; }
        .q2-payment { background:rgba(255,149,0,0.05); border:1px solid rgba(255,149,0,0.2); border-radius:10px; padding:16px 20px; display:flex; align-items:center; gap:12px; margin-bottom:10px; }
        .q2-pay-icon { width:36px; height:36px; border-radius:8px; background:rgba(255,149,0,0.12); display:flex; align-items:center; justify-content:center; font-size: 18px; flex-shrink:0; }
        .q2-pay-title { font-family:'Plus Jakarta Sans',sans-serif; font-size: 14px; font-weight:700; margin-bottom:2px; }
        .q2-pay-desc { font-size: 13px; color:#8e8e93; }
        .q2-pay-btn { display:inline-flex; align-items:center; gap:5px; background:#ff9500; color:#070708; padding:8px 14px; border-radius:7px; font-size: 13px; font-weight:700; text-decoration:none; margin-left:auto; flex-shrink:0; }
        .q2-validity { display:flex; align-items:center; justify-content:space-between; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:12px 18px; }
        .q2-validity-label { font-size: 13px; color:#8e8e93; }
        .q2-validity-date { font-family:'Plus Jakarta Sans',sans-serif; font-size: 14px; font-weight:700; color:#e8e8ed; }
        .q2-validity-badge { display:inline-flex; align-items:center; gap:4px; background:rgba(255,59,48,0.1); border:1px solid rgba(255,59,48,0.2); border-radius:5px; padding:3px 8px; font-size: 12px; font-weight:700; color:#ff6b6b; }
        .q2-footer { padding:24px 48px; border-top:1px solid rgba(255,255,255,0.06); display:flex; align-items:center; justify-content:space-between; }
        .q2-footer-brand { font-family:'Plus Jakarta Sans',sans-serif; font-size: 13px; font-weight:700; color:#3a3a3c; }
        .q2-footer-note { font-size: 12px; color:#3a3a3c; text-align:center; line-height:1.5; }
        .q2-footer-folio { font-size: 13px; color:#8e8e93; text-align:right; }
      `}</style>

      <div style={{ display: 'flex', gap: 24 }}>
        {/* Form */}
        <div style={{ width: 320, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="sa-card" style={{ padding: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-5)', marginBottom: 12 }}>Cliente</div>
            <div className="sa-form-row">
              <div className="sa-form-group" style={{ margin: 0 }}>
                <label className="sa-form-label">Nombre</label>
                <input className="sa-form-input" value={f.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Omar Pizarro" />
              </div>
              <div className="sa-form-group" style={{ margin: 0 }}>
                <label className="sa-form-label">Empresa</label>
                <input className="sa-form-input" value={f.company} onChange={e => setForm(p => ({ ...p, company: e.target.value }))} placeholder="Aktivz" />
              </div>
            </div>
            <div className="sa-form-row" style={{ marginTop: 10 }}>
              <div className="sa-form-group" style={{ margin: 0 }}>
                <label className="sa-form-label">Usuarios</label>
                <input className="sa-form-input" type="number" min="1" value={f.users} onChange={e => setForm(p => ({ ...p, users: parseInt(e.target.value) }))} />
              </div>
              <div className="sa-form-group" style={{ margin: 0 }}>
                <label className="sa-form-label">Vigencia (días)</label>
                <input className="sa-form-input" type="number" value={f.validityDays} onChange={e => setForm(p => ({ ...p, validityDays: parseInt(e.target.value) }))} />
              </div>
            </div>
            <div className="sa-form-group" style={{ marginTop: 10 }}>
              <label className="sa-form-label">Tiempo de implementación</label>
              <input className="sa-form-input" value={f.implTime} onChange={e => setForm(p => ({ ...p, implTime: e.target.value }))} placeholder="30 días hábiles" />
            </div>
          </div>

          <div className="sa-card" style={{ padding: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-5)', marginBottom: 10 }}>Módulos</div>
            <div className="sa-module-grid">
              {MODULES_CATALOG.map(m => (
                <div key={m.id} className={clsx('sa-module-toggle', selectedModules.has(m.id) && 'on')} onClick={() => toggleMod(m.id)}>
                  <div className="sa-module-check">{selectedModules.has(m.id) && <Check size={12} />}</div>
                  <span style={{ fontSize: 15 }}>{m.icon}</span>
                  <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{m.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sa-card" style={{ padding: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-5)', marginBottom: 12 }}>Inversión</div>
            <div className="sa-form-group">
              <label className="sa-form-label">Implementación</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <select className="sa-form-input sa-form-select" style={{ width: 72 }} value={f.implCurrency} onChange={e => setForm(p => ({ ...p, implCurrency: e.target.value }))}>
                  <option>MXN</option><option>USD</option>
                </select>
                <input className="sa-form-input" value={f.implPrice} onChange={e => setForm(p => ({ ...p, implPrice: e.target.value }))} placeholder="20,000" />
              </div>
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">SaaS por usuario</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <select className="sa-form-input sa-form-select" style={{ width: 72 }} value={f.saasCurrency} onChange={e => setForm(p => ({ ...p, saasCurrency: e.target.value }))}>
                  <option>USD</option><option>MXN</option>
                </select>
                <input className="sa-form-input" value={f.saasPrice} onChange={e => setForm(p => ({ ...p, saasPrice: e.target.value }))} placeholder="50" />
              </div>
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Condiciones de pago</label>
              <select className="sa-form-input sa-form-select" value={f.paymentTerms} onChange={e => setForm(p => ({ ...p, paymentTerms: e.target.value }))}>
                <option>100% por adelantado de contado</option>
                <option>50% al inicio, 50% al entregar</option>
                <option>Mensualidades desde el inicio</option>
                <option>A convenir</option>
              </select>
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Link de pago</label>
              <input className="sa-form-input" value={f.payLink} onChange={e => setForm(p => ({ ...p, payLink: e.target.value }))} placeholder="https://mpago.la/..." />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Texto botón de pago</label>
              <input className="sa-form-input" value={f.payBtnText} onChange={e => setForm(p => ({ ...p, payBtnText: e.target.value }))} placeholder="Pagar implementación" />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Folio</label>
              <input className="sa-form-input" value={f.folio} onChange={e => setForm(p => ({ ...p, folio: e.target.value }))} />
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Notas</label>
              <input className="sa-form-input" value={f.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} placeholder="Observaciones..." />
            </div>
          </div>

          <Btn variant="white" onClick={downloadHTML}><Download size={14} /> Descargar HTML</Btn>
        </div>

        {/* Preview */}
        <div style={{ flex: 1, background: '#0d0d0f', borderRadius: 14, overflow: 'auto', border: '1px solid rgba(255,255,255,0.06)' }}>
          <div id="sa-quote-preview" style={{ background: "#070708", color: "white", minHeight: "100%" }}>

            {/* Header */}
            <div className="q2-header">
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div className="q2-logo-row"><img src="/flowhub-logo2.png" alt="Logo" style={{ height: 56, objectFit: "contain" }} /></div><div className="q2-title">Propuesta Comercial</div>
                <div className="q2-meta">
                  <strong>Solución:</strong> FlowCRM — Suite completa<br />
                  <strong>Elaborado por:</strong> Equipo &nbsp;·&nbsp; <strong>Fecha:</strong> {formatDate(today)}
                </div>
              </div>
              <div style={{ position: 'relative', zIndex: 1, textAlign: 'right' }}>
                <div className="q2-badge"><div className="q2-folio-dot" />{f.folio}</div>
                <div className="q2-meta" style={{ textAlign: 'right', lineHeight: 1.9 }}>
                  <strong>Vigencia:</strong> {f.validityDays} días hábiles<br />
                  <strong>Vence:</strong> {formatDate(expiry)}<br />
                  <strong>Moneda:</strong> {f.implCurrency} / {f.saasCurrency}
                </div>
              </div>
            </div>

            {/* Client */}
            <div className="q2-client-section">
              <div className="q2-client-card">
                <div className="q2-avatar">{initials}</div>
                <div>
                  <div className="q2-client-name">{f.name || 'Nombre del cliente'}</div>
                  <div className="q2-client-co">{f.company || 'Empresa'}</div>
                </div>
                <div className="q2-client-meta">
                  <div className="q2-meta-item"><div className="q2-meta-label">Usuarios</div><div className="q2-meta-value">{f.users}</div></div>
                  <div className="q2-meta-item"><div className="q2-meta-label">Modalidad</div><div className="q2-meta-value">SaaS + Impl.</div></div>
                  <div className="q2-meta-item"><div className="q2-meta-label">Implementación</div><div className="q2-meta-value">{f.implTime}</div></div>
                </div>
              </div>
            </div>

            {/* Modules */}
            {activeMods.length > 0 && (
              <div className="q2-section">
                <div className="q2-section-label">Alcance de la solución</div>
                <div className="q2-section-title">Módulos incluidos</div>
                <div className="q2-modules">
                  {activeMods.map(m => (
                    <div key={m.id} className="q2-module">
                      <div className="q2-mod-icon" style={{ background: 'rgba(255,255,255,0.05)' }}>{m.icon}</div>
                      <div style={{ flex: 1 }}>
                        <div className="q2-mod-name">{m.name}</div>
                        <div className="q2-mod-features">
                          {(m.features || []).map(feat => <span key={feat} className="q2-feat">{feat}</span>)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pricing */}
            <div className="q2-section">
              <div className="q2-section-label">Inversión</div>
              <div className="q2-section-title">Resumen de costos</div>
              <div className="q2-price-grid">
                <div className="q2-price-card q2-price-card-hl">
                  <div className="q2-price-label">Implementación (pago único)</div>
                  <div className="q2-price-amount">{f.implPrice ? '$' + f.implPrice : '—'} <span>{f.implCurrency}</span></div>
                  <div className="q2-price-note">Configuración completa, integraciones y sesiones de trabajo.</div>
                  <div className="q2-includes">
                    <div className="q2-include"><div className="q2-check">✓</div> Setup completo de la plataforma</div>
                    <div className="q2-include"><div className="q2-check">✓</div> Sesiones de trabajo videollamada</div>
                    <div className="q2-include"><div className="q2-check">✓</div> Capacitación y documentación</div>
                  </div>
                </div>
                <div className="q2-price-card">
                  <div className="q2-price-label">Renta mensual SaaS</div>
                  <div className="q2-price-amount">{f.saasPrice ? '$' + f.saasPrice : '—'} <span>{f.saasCurrency}/usuario</span></div>
                  <div className="q2-price-note">Acceso completo. Facturado mensualmente.</div>
                  <div className="q2-includes">
                    <div className="q2-include"><div className="q2-check">✓</div> {activeMods.length} módulos incluidos</div>
                    <div className="q2-include"><div className="q2-check">✓</div> Soporte técnico por WhatsApp</div>
                    <div className="q2-include"><div className="q2-check">✓</div> Actualizaciones incluidas</div>
                  </div>
                </div>
              </div>
              <div className="q2-payment">
                <div className="q2-pay-icon"><CreditCard size={20} /></div>
                <div>
                  <div className="q2-pay-title">Condiciones de pago — {f.paymentTerms}</div>
                  <div className="q2-pay-desc">La renta mensual se activa al finalizar la implementación.</div>
                </div>
                {f.payLink && <a href={f.payLink} className="q2-pay-btn" target="_blank" rel="noreferrer"><CreditCard size={14} /> {f.payBtnText}</a>}
              </div>
              <div className="q2-validity">
                <div>
                  <div className="q2-validity-label">Vigencia de esta cotización</div>
                  <div className="q2-validity-date">Válida hasta el {formatDate(expiry)}</div>
                </div>
                <div className="q2-validity-badge"><Hourglass size={12} /> {f.validityDays} días hábiles</div>
              </div>
              {f.notes && <div style={{ marginTop: 10, padding: '12px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8, fontSize: 14, color: 'var(--gray-4)' }}><strong style={{ color: 'var(--gray-3)' }}>Notas: </strong>{f.notes}</div>}
            </div>

            {/* Footer */}
            <div className="q2-footer">
              <div className="q2-footer-brand">© {today.getFullYear()}</div>
              <div className="q2-footer-note">Propuesta confidencial dirigida a {f.name || 'el cliente'} / {f.company}.<br />Sujeta a la vigencia indicada.</div>
              <div className="q2-footer-folio">{f.folio}<br /></div>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}

// ─── DIAGNOSTICO CONFIG ───
function DiagnosticoConfig({ orgs = [] }) {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState({})
  const [editingCat, setEditingCat] = useState(null)
  const [editingQ, setEditingQ] = useState(null)
  const [editText, setEditText] = useState('')
  const [dirty, setDirty] = useState(false)
  const [copied, setCopied] = useState(false)
  const [linkOrg, setLinkOrg] = useState('')
  const [linkName, setLinkName] = useState('')

  const baseUrl = window.location.origin
  const selectedOrgData = orgs.find(o => o.id === linkOrg)
  const generatedLink = linkOrg
    ? `${baseUrl}/diagnostico?org=${linkOrg}&orgName=${encodeURIComponent(selectedOrgData?.name || '')}&name=${encodeURIComponent(linkName)}`
    : ''

  const copyLink = () => {
    if (!generatedLink) return
    navigator.clipboard.writeText(generatedLink)
    setCopied(true)
    toast.success('Link copiado al portapapeles')
    setTimeout(() => setCopied(false), 2000)
  }

  useEffect(() => {
    getDoc(doc(db, 'diagnostico_config', 'v1')).then(snap => {
      setCategories(snap.exists() ? snap.data().categories : DEFAULT_DIAG_CATEGORIES)
      if (!snap.exists()) setDirty(true)
    }).finally(() => setLoading(false))
  }, [])

  const save = async () => {
    setSaving(true)
    try {
      await setDoc(doc(db, 'diagnostico_config', 'v1'), { categories, updatedAt: serverTimestamp() })
      toast.success('Configuración guardada')
      setDirty(false)
    } catch { toast.error('Error guardando') } finally { setSaving(false) }
  }

  const toggleExpand = id => setExpanded(p => ({ ...p, [id]: !p[id] }))

  const addCategory = () => {
    const c = { id: 'cat_' + Date.now(), name: 'Nueva categoría', color: '#8e8e93', questions: ['Nueva afirmación.'] }
    setCategories(p => [...p, c])
    setExpanded(p => ({ ...p, [c.id]: true }))
    setDirty(true)
  }

  const deleteCategory = id => {
    if (!window.confirm('¿Eliminar esta categoría y todas sus preguntas?')) return
    setCategories(p => p.filter(c => c.id !== id))
    setDirty(true)
  }

  const updateCat = (id, key, val) => { setCategories(p => p.map(c => c.id === id ? { ...c, [key]: val } : c)); setDirty(true) }

  const addQuestion = catId => { setCategories(p => p.map(c => c.id === catId ? { ...c, questions: [...c.questions, 'Nueva afirmación.'] } : c)); setDirty(true) }
  const deleteQuestion = (catId, qi) => { setCategories(p => p.map(c => c.id === catId ? { ...c, questions: c.questions.filter((_, i) => i !== qi) } : c)); setDirty(true) }

  const saveEditQ = () => {
    setCategories(p => p.map(c => c.id === editingQ.catId ? { ...c, questions: c.questions.map((q, i) => i === editingQ.qi ? editText : q) } : c))
    setEditingQ(null); setDirty(true)
  }

  const totalQ = categories.reduce((s, c) => s + c.questions.length, 0)

  if (loading) return <div className="sa-content" style={{ color: 'var(--gray-4)', paddingTop: 40 }}>Cargando...</div>

  return (
    <div className="sa-content">
      <style>{diagConfigCss}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <div style={{ flex: 1, fontSize: 13, color: 'var(--gray-4)' }}>{categories.length} categorías · {totalQ} afirmaciones · Score máximo: {totalQ * 5} pts</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {dirty && <span style={{ fontSize: 13, color: 'var(--amber)', fontWeight: 600 }}>● Cambios sin guardar</span>}
          <button className="sa-btn sa-btn-blue" onClick={save} disabled={saving || !dirty}>{saving ? 'Guardando...' : '💾 Guardar cambios'}</button>
        </div>
      </div>

      <div className="sa-card" style={{ padding: '18px 20px', marginBottom: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-4)', marginBottom: 14 }}>Generar link del cuestionario</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontSize: 12, color: 'var(--gray-4)', fontWeight: 600, marginBottom: 5 }}>Organización</div>
            <select className="sa-form-input sa-form-select" value={linkOrg} onChange={e => setLinkOrg(e.target.value)}>
              <option value="">— Selecciona —</option>
              {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontSize: 12, color: 'var(--gray-4)', fontWeight: 600, marginBottom: 5 }}>Nombre del participante</div>
            <input className="sa-form-input" placeholder="Omar Pizarro" value={linkName} onChange={e => setLinkName(e.target.value)} />
          </div>
          <button
            className="sa-btn sa-btn-blue"
            onClick={copyLink}
            disabled={!generatedLink}
            style={{ opacity: generatedLink ? 1 : 0.4 }}
          >
            {copied ? <><Check size={14} /> Copiado</> : <><Download size={14} /> Copiar link</>}
          </button>
        </div>
        {generatedLink && (
          <div style={{ marginTop: 10, padding: '8px 12px', background: '#f5f5f7', borderRadius: 8, fontSize: 12, color: 'var(--gray-4)', fontFamily: 'monospace', wordBreak: 'break-all' }}>
            {generatedLink}
          </div>
        )}
      </div>

      <div className="sa-card" style={{ padding: '14px 20px', marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-4)', marginBottom: 8 }}>Escala de respuestas (igual para todas las afirmaciones)</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {['Nunca', 'Casi nunca', 'A veces', 'Casi siempre', 'Siempre'].map((opt, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f5f5f7', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 20, padding: '5px 12px', fontSize: 13, fontWeight: 600, color: '#3a3a3c' }}>
              <div style={{ width: 18, height: 18, borderRadius: '50%', background: '#070708', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800 }}>{i + 1}</div>
              {opt}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
        {categories.map((cat) => (
          <div key={cat.id} className="sa-card">
            <div className="dc-cat-header" onClick={() => toggleExpand(cat.id)}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: cat.color, flexShrink: 0 }} />
              {editingCat === cat.id
                ? <input className="dc-cat-name-input" value={cat.name} onChange={e => updateCat(cat.id, 'name', e.target.value)} onClick={e => e.stopPropagation()} onBlur={() => setEditingCat(null)} autoFocus />
                : <div className="dc-cat-name">{cat.name}</div>
              }
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                <span style={{ fontSize: 12, color: 'var(--gray-4)', fontWeight: 600 }}>{cat.questions.length} afirmaciones</span>
                <input type="color" value={cat.color} onChange={e => updateCat(cat.id, 'color', e.target.value)} onClick={e => e.stopPropagation()} style={{ width: 22, height: 22, border: 'none', background: 'none', cursor: 'pointer', borderRadius: 4 }} />
                <button className="dc-icon-btn" onClick={e => { e.stopPropagation(); setEditingCat(cat.id) }} title="Renombrar"><Edit2 size={13} /></button>
                <button className="dc-icon-btn dc-icon-btn-danger" onClick={e => { e.stopPropagation(); deleteCategory(cat.id) }}><Trash2 size={13} /></button>
                {expanded[cat.id] ? <ChevronDown size={15} color="var(--gray-4)" /> : <ChevronRight size={15} color="var(--gray-4)" />}
              </div>
            </div>

            {expanded[cat.id] && (
              <div style={{ borderTop: '1px solid rgba(0,0,0,0.05)', padding: '10px 18px 14px' }}>
                {cat.questions.map((q, qi) => (
                  <div key={qi} className="dc-q-row">
                    <div style={{ width: 24, height: 24, borderRadius: 6, background: cat.color + '22', color: cat.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{qi + 1}</div>
                    {editingQ?.catId === cat.id && editingQ?.qi === qi
                      ? <div style={{ flex: 1, display: 'flex', gap: 6 }}>
                          <textarea className="dc-q-textarea" value={editText} onChange={e => setEditText(e.target.value)} autoFocus rows={2} />
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                            <button className="dc-icon-btn" style={{ color: '#00c853', borderColor: 'rgba(0,200,83,0.3)' }} onClick={saveEditQ}><Check size={13} /></button>
                            <button className="dc-icon-btn" onClick={() => setEditingQ(null)}><X size={13} /></button>
                          </div>
                        </div>
                      : <>
                          <div style={{ flex: 1, fontSize: 14, color: '#3a3a3c', lineHeight: 1.5, paddingTop: 2 }}>{q}</div>
                          <div className="dc-q-actions">
                            <button className="dc-icon-btn" onClick={() => { setEditingQ({ catId: cat.id, qi }); setEditText(q) }}><Edit2 size={12} /></button>
                            <button className="dc-icon-btn dc-icon-btn-danger" onClick={() => deleteQuestion(cat.id, qi)}><Trash2 size={12} /></button>
                          </div>
                        </>
                    }
                  </div>
                ))}
                <button className="dc-add-q-btn" onClick={() => addQuestion(cat.id)}><Plus size={13} /> Agregar afirmación</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <button className="dc-add-cat-btn" onClick={addCategory}><Plus size={15} /> Agregar categoría</button>
    </div>
  )
}

// ─── DIAGNOSTICO RESPONSES ───
function DiagnosticoResponses({ orgs }) {
  const [responses, setResponses] = useState([])
  const [config, setConfig] = useState(null)
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState({})
  const [generating, setGenerating] = useState({})

  useEffect(() => {
    getDoc(doc(db, 'diagnostico_config', 'v1')).then(snap => { if (snap.exists()) setConfig(snap.data()) })
    const q = query(collection(db, 'diagnosticos'), orderBy('respondedAt', 'desc'))
    const unsub = onSnapshot(q, snap => { setResponses(snap.docs.map(d => ({ id: d.id, ...d.data() }))); setLoading(false) })
    return () => unsub()
  }, [])

  const generateAndExport = async (resp) => {
    if (!config) return toast.error('Configuración no cargada')
    setGenerating(p => ({ ...p, [resp.id]: true }))
    try {
      const cats = config.categories
      const totalQ = cats.reduce((s, c) => s + c.questions.length, 0)
      const minScore = totalQ, maxScore = totalQ * 5
      const catSummaries = cats.map(cat => {
        const score = cat.questions.reduce((s, _, qi) => s + (resp.answers?.[`${cat.id}_${qi}`] || 1), 0)
        const max = cat.questions.length * 5, min = cat.questions.length
        return { name: cat.name, score, max, min, level: diagScoreLevel(score, min, max), color: cat.color }
      })
      const weakCats = [...catSummaries].sort((a, b) => (a.score / a.max) - (b.score / b.max)).slice(0, 3)
      const totalLevel = diagScoreLevel(resp.totalScore, minScore, maxScore)

      const prompt = `Eres un consultor de ventas y CRM experto. Recibiste los resultados del diagnóstico comercial de un vendedor. Genera un reporte profesional, directo y útil.

PARTICIPANTE: ${resp.respondentName || 'Participante'} · ${resp.orgName || 'Sin org'}
SCORE TOTAL: ${resp.totalScore} / ${maxScore} — Nivel: ${totalLevel.label}
SCORES POR CATEGORÍA:
${catSummaries.map(c => `- ${c.name}: ${c.score}/${c.max} (${c.level.label})`).join('\n')}
CATEGORÍAS MÁS DÉBILES: ${weakCats.map(c => c.name).join(', ')}

Genera el reporte con tono humilde, profesional, directo. Sin drama. Máximo 3-4 oraciones por sección.

Responde SOLO con JSON válido, sin markdown ni backticks, con estas claves:
resumen, fortalezas, oportunidades, recomendaciones, implementacion, mensaje`

      const res = await fetch('/.netlify/functions/diagnose-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 1500,
          messages: [{ role: 'user', content: prompt }],
          respId: resp.id,
          respondentName: resp.respondentName,
        })
      })
      const data = await res.json()
      const analysis = JSON.parse(data.content?.[0]?.text?.replace(/```json|```/g, '').trim() || '{}')
      const html = buildDiagReportHTML(resp, catSummaries, totalLevel, analysis, maxScore, minScore)
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `diagnostico-${(resp.respondentName || resp.id).replace(/\s+/g, '-').toLowerCase()}.html`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Reporte exportado')
    } catch (e) { console.error(e); toast.error('Error generando reporte') }
    finally { setGenerating(p => ({ ...p, [resp.id]: false })) }
  }

  const cats = config?.categories || []
  const totalQ = cats.reduce((s, c) => s + c.questions.length, 0)
  const minScore = totalQ, maxScore = totalQ * 5

  if (loading) return <div className="sa-content" style={{ color: 'var(--gray-4)', paddingTop: 40 }}>Cargando respuestas...</div>

  return (
    <div className="sa-content">
      <style>{diagRespCss}</style>
      {responses.length === 0
        ? <div className="sa-card"><div className="sa-empty" style={{ padding: '60px 20px' }}><div className="sa-empty-icon" style={{ display: 'flex', justifyContent: 'center' }}><BarChart size={40} strokeWidth={1.2} /></div><div className="sa-empty-text">Aún no hay respuestas del diagnóstico</div></div></div>
        : <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {responses.map(resp => {
              const level = diagScoreLevel(resp.totalScore || minScore, minScore, maxScore)
              const pct = Math.round(((resp.totalScore || minScore) - minScore) / (maxScore - minScore) * 100)
              const isOpen = expanded[resp.id]
              return (
                <div key={resp.id} className="sa-card">
                  <div className="dr-row-header" onClick={() => setExpanded(p => ({ ...p, [resp.id]: !p[resp.id] }))}>
                    <div className="dr-avatar">{(resp.respondentName || '?')[0].toUpperCase()}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontWeight: 800, fontSize: 15 }}>{resp.respondentName || 'Sin nombre'}</div>
                      <div style={{ fontSize: 13, color: 'var(--gray-4)', marginTop: 2 }}>{resp.orgName || resp.id}</div>
                    </div>
                    <div style={{ textAlign: 'right', minWidth: 80 }}>
                      <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 20, fontWeight: 900, color: level.color, lineHeight: 1 }}>{resp.totalScore || '—'}<span style={{ fontSize: 13, color: 'var(--gray-4)', fontWeight: 500 }}>/{maxScore}</span></div>
                      <div style={{ display: 'inline-block', marginTop: 4, padding: '2px 8px', borderRadius: 20, background: level.color + '18', color: level.color, border: `1px solid ${level.color}33`, fontSize: 11, fontWeight: 700 }}>{level.label}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 110 }}>
                      {cats.map(cat => {
                        const cs = cat.questions.reduce((s, _, qi) => s + (resp.answers?.[`${cat.id}_${qi}`] || 1), 0)
                        const cp = Math.round((cs - cat.questions.length) / (cat.questions.length * 4) * 100)
                        return <div key={cat.id} style={{ height: 4, background: 'rgba(0,0,0,0.07)', borderRadius: 2, overflow: 'hidden' }} title={`${cat.name}: ${cs}/${cat.questions.length * 5}`}><div style={{ height: '100%', width: cp + '%', background: cat.color, borderRadius: 2 }} /></div>
                      })}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 12, color: 'var(--gray-4)' }}>{resp.respondedAt?.toDate?.()?.toLocaleDateString('es-MX') || '—'}</div>
                      <button className="sa-btn sa-btn-blue sa-btn-sm" onClick={e => { e.stopPropagation(); generateAndExport(resp) }} disabled={generating[resp.id]}><Download size={13} />{generating[resp.id] ? 'Generando...' : 'Exportar'}</button>
                      {isOpen ? <ChevronDown size={15} color="var(--gray-4)" /> : <ChevronRight size={15} color="var(--gray-4)" />}
                    </div>
                  </div>

                  {isOpen && (
                    <div style={{ borderTop: '1px solid rgba(0,0,0,0.05)', padding: 20 }}>
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-4)' }}>Score total</span>
                          <span style={{ fontSize: 13, fontWeight: 700, color: level.color }}>{resp.totalScore} pts · {pct}%</span>
                        </div>
                        <div style={{ height: 8, background: 'rgba(0,0,0,0.07)', borderRadius: 4, overflow: 'hidden' }}><div style={{ height: '100%', width: pct + '%', background: level.color, borderRadius: 4 }} /></div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 20 }}>
                        {cats.map(cat => {
                          const cs = cat.questions.reduce((s, _, qi) => s + (resp.answers?.[`${cat.id}_${qi}`] || 1), 0)
                          const cp = Math.round((cs - cat.questions.length) / (cat.questions.length * 4) * 100)
                          const cl = diagScoreLevel(cs, cat.questions.length, cat.questions.length * 5)
                          return (
                            <div key={cat.id} style={{ background: '#f9f9f9', border: '1px solid rgba(0,0,0,0.06)', borderRadius: 10, padding: 12 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                <div style={{ width: 7, height: 7, borderRadius: '50%', background: cat.color }} />
                                <div style={{ fontWeight: 700, fontSize: 12, flex: 1 }}>{cat.name}</div>
                                <div style={{ fontSize: 12, fontWeight: 800, color: cl.color }}>{cs}/{cat.questions.length * 5}</div>
                              </div>
                              <div style={{ height: 5, background: 'rgba(0,0,0,0.08)', borderRadius: 3, overflow: 'hidden' }}><div style={{ height: '100%', width: cp + '%', background: cat.color, borderRadius: 3 }} /></div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontSize: 11, color: 'var(--gray-4)' }}><span>{cl.label}</span><span>{cp}%</span></div>
                            </div>
                          )
                        })}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--gray-4)', marginBottom: 12 }}>Respuestas individuales</div>
                      {cats.map(cat => (
                        <div key={cat.id} style={{ marginBottom: 14 }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: cat.color, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ width: 6, height: 6, borderRadius: '50%', background: cat.color }} />{cat.name}
                          </div>
                          {cat.questions.map((q, qi) => {
                            const val = resp.answers?.[`${cat.id}_${qi}`] || 1
                            return (
                              <div key={qi} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '7px 10px', borderRadius: 7, marginBottom: 3 }}>
                                <div style={{ flex: 1, fontSize: 13, color: '#3a3a3c', lineHeight: 1.45 }}>{q}</div>
                                <div style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, whiteSpace: 'nowrap', background: SCALE_COLORS_DIAG[val] + '18', color: SCALE_COLORS_DIAG[val], border: `1px solid ${SCALE_COLORS_DIAG[val]}33` }}>{val} · {SCALE_LABELS_DIAG[val]}</div>
                              </div>
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
      }
    </div>
  )
}

function buildDiagReportHTML(resp, catSummaries, totalLevel, analysis, maxScore, minScore) {
  const pct = Math.round(((resp.totalScore || minScore) - minScore) / (maxScore - minScore) * 100)
  const date = resp.respondedAt?.toDate?.()?.toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' }) || 'Reciente'
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Diagnóstico — ${resp.respondentName || 'Participante'}</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800;900&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}body{font-family:'Inter',sans-serif;background:#f5f5f7;color:#070708}.page{max-width:860px;margin:0 auto;padding:48px 24px}.header{background:#070708;border-radius:20px;padding:40px 44px;margin-bottom:24px;position:relative;overflow:hidden}.header::before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 70% 70% at 20% 50%,rgba(0,102,255,.2) 0%,transparent 60%),radial-gradient(ellipse 50% 60% at 80% 30%,rgba(124,58,237,.15) 0%,transparent 60%)}.hi{position:relative;z-index:1}.logo{display:flex;align-items:center;gap:10px;margin-bottom:28px}.lm{width:32px;height:32px;background:linear-gradient(135deg,#0066ff,#7c3aed);border-radius:9px;display:flex;align-items:center;justify-content:center}.lt{font-family:'Plus Jakarta Sans',sans-serif;font-size:16px;font-weight:800;color:white}.card{background:white;border:1px solid rgba(0,0,0,.07);border-radius:16px;padding:28px;margin-bottom:16px}.ct{font-family:'Plus Jakarta Sans',sans-serif;font-size:17px;font-weight:800;margin-bottom:16px;display:flex;align-items:center;gap:10px}.ci{width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}.st{font-size:15px;line-height:1.7;color:#3a3a3c}.cg{display:grid;grid-template-columns:1fr 1fr;gap:12px}.cc{border:1px solid rgba(0,0,0,.07);border-radius:12px;padding:16px}.cn{font-size:13px;font-weight:700;margin-bottom:8px}.cb{height:6px;background:#f0f0f2;border-radius:3px;overflow:hidden;margin-bottom:6px}.cbf{height:100%;border-radius:3px}.cm{display:flex;justify-content:space-between;font-size:11px;color:#8e8e93}.footer{text-align:center;padding:32px 0 0;color:#8e8e93;font-size:13px;border-top:1px solid rgba(0,0,0,.07);margin-top:32px}</style></head><body><div class="page">
<div class="header"><div class="hi">
<div class="logo"><div class="lm"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg></div><span class="lt">FlowCRM</span></div>
<div style="font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(255,255,255,.35);margin-bottom:8px">Diagnóstico Comercial · ${date}</div>
<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:36px;font-weight:900;color:white;letter-spacing:-1px;margin-bottom:4px">${resp.respondentName || 'Participante'}</div>
<div style="font-size:15px;color:rgba(255,255,255,.4);margin-bottom:28px">${resp.orgName || ''}</div>
<div style="display:flex;align-items:center;gap:20px">
<div><div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:52px;font-weight:900;color:white;letter-spacing:-2px;line-height:1">${resp.totalScore}<span style="font-size:18px;color:rgba(255,255,255,.35);font-weight:500">/${maxScore}</span></div>
<div style="margin-top:8px"><span style="display:inline-flex;padding:6px 18px;border-radius:20px;background:${totalLevel.color}18;color:${totalLevel.color};border:1px solid ${totalLevel.color}33;font-weight:700;font-size:14px">${totalLevel.label}</span></div></div>
<div style="flex:1"><div style="height:6px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#0066ff,#7c3aed);border-radius:3px"></div></div>
<div style="font-size:12px;color:rgba(255,255,255,.3);margin-top:6px">${pct}% del máximo posible</div></div></div>
</div></div>

<div class="card"><div class="ct"><div class="ci" style="background:#f5f5f7">📊</div>Resultados por categoría</div>
<div class="cg">${catSummaries.map(c => { const cp = Math.round((c.score - c.min) / (c.max - c.min) * 100); return `<div class="cc"><div class="cn" style="color:${c.color}">${c.name}</div><div class="cb"><div class="cbf" style="width:${cp}%;background:${c.color}"></div></div><div class="cm"><span>${c.level.label}</span><span>${c.score}/${c.max} · ${cp}%</span></div></div>` }).join('')}</div></div>

<div class="card"><div class="ct"><div class="ci" style="background:#f0f7ff">🔍</div>Resumen ejecutivo</div><div class="st">${analysis.resumen || ''}</div></div>
<div class="card"><div class="ct"><div class="ci" style="background:#f0fdf4">💪</div>Fortalezas</div><div class="st">${analysis.fortalezas || ''}</div></div>
<div class="card"><div class="ct"><div class="ci" style="background:#fffbeb">🎯</div>Áreas de oportunidad</div><div class="st">${analysis.oportunidades || ''}</div></div>
<div class="card"><div class="ct"><div class="ci" style="background:#fdf4ff">⚡</div>Recomendaciones específicas</div><div class="st">${analysis.recomendaciones || ''}</div></div>
<div class="card" style="border-color:rgba(0,102,255,.2);background:rgba(0,102,255,.02)"><div class="ct"><div class="ci" style="background:rgba(0,102,255,.1)">🚀</div>Cómo enfocar su implementación de FlowCRM</div><div class="st">${analysis.implementacion || ''}</div></div>
<div style="background:#070708;border-radius:16px;padding:32px;text-align:center;margin-bottom:16px"><div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:22px;font-weight:900;color:white;line-height:1.3;max-width:600px;margin:0 auto">"${analysis.mensaje || ''}"</div><div style="margin-top:16px;font-size:13px;color:rgba(255,255,255,.3)">FlowCRM · Qubit Corp.</div></div>
<div class="footer">Reporte generado el ${new Date().toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })} · FlowCRM by Qubit Corp.</div>
</div></body></html>`
}

const diagConfigCss = `
  .dc-cat-header{display:flex;align-items:center;gap:12px;padding:14px 18px;cursor:pointer;transition:background .15s;border-radius:14px 14px 0 0}
  .dc-cat-header:hover{background:rgba(0,0,0,.02)}
  .dc-cat-name{font-family:'Plus Jakarta Sans',sans-serif;font-size:15px;font-weight:800;flex:1;color:#070708}
  .dc-cat-name-input{flex:1;font-family:'Plus Jakarta Sans',sans-serif;font-size:15px;font-weight:800;color:#070708;border:1px solid #0066ff;border-radius:6px;padding:3px 8px;outline:none}
  .dc-icon-btn{width:27px;height:27px;border-radius:6px;border:1px solid rgba(0,0,0,.1);background:white;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--gray-4);transition:all .15s}
  .dc-icon-btn:hover{color:#070708;border-color:rgba(0,0,0,.2)}
  .dc-icon-btn-danger:hover{color:#ff3b30;border-color:rgba(255,59,48,.3);background:rgba(255,59,48,.05)}
  .dc-q-row{display:flex;align-items:flex-start;gap:10px;padding:7px 10px;border-radius:8px;margin-bottom:3px;transition:background .1s}
  .dc-q-row:hover{background:rgba(0,0,0,.02)}
  .dc-q-actions{display:flex;gap:4px;opacity:0;transition:opacity .15s}
  .dc-q-row:hover .dc-q-actions{opacity:1}
  .dc-q-textarea{flex:1;width:100%;padding:8px 10px;border:1px solid #0066ff;border-radius:8px;font-size:14px;color:#070708;font-family:'Inter',sans-serif;outline:none;resize:vertical;line-height:1.5}
  .dc-add-q-btn{display:flex;align-items:center;gap:6px;margin-top:8px;padding:7px 12px;border:1px dashed rgba(0,0,0,.15);border-radius:8px;background:transparent;color:var(--gray-4);font-size:13px;font-weight:600;cursor:pointer;font-family:'Inter',sans-serif;transition:all .15s;width:100%}
  .dc-add-q-btn:hover{border-color:#0066ff;color:#0066ff;background:rgba(0,102,255,.03)}
  .dc-add-cat-btn{display:flex;align-items:center;gap:8px;padding:12px 20px;width:100%;border:2px dashed rgba(0,0,0,.1);border-radius:14px;background:transparent;color:var(--gray-4);font-size:14px;font-weight:700;cursor:pointer;font-family:'Inter',sans-serif;transition:all .15s}
  .dc-add-cat-btn:hover{border-color:#0066ff;color:#0066ff;background:rgba(0,102,255,.02)}
`
const diagRespCss = `
  .dr-row-header{display:flex;align-items:center;gap:14px;padding:16px 20px;cursor:pointer;transition:background .15s;border-radius:14px}
  .dr-row-header:hover{background:rgba(0,0,0,.015)}
  .dr-avatar{width:38px;height:38px;border-radius:10px;flex-shrink:0;background:linear-gradient(135deg,#0066ff,#7c3aed);display:flex;align-items:center;justify-content:center;font-family:'Plus Jakarta Sans',sans-serif;font-size:15px;font-weight:800;color:white}
`

// ─── DISTRIBUIDORES PANEL ───
function DistribuidoresPanel() {
  const [applications, setApplications] = useState([])
  const [approving, setApproving] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [revoking, setRevoking] = useState(null)
  const [filterStatus, setFilterStatus] = useState('pending')
  const [detail, setDetail] = useState(null)

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'distributorApplications'), orderBy('createdAt', 'desc')),
      snap => setApplications(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
    return unsub
  }, [])

  const filtered = applications.filter(a => filterStatus === 'all' ? true : a.status === filterStatus)

  const pending = applications.filter(a => a.status === 'pending').length
  const verified = applications.filter(a => a.status === 'verified').length
  const rejected = applications.filter(a => a.status === 'rejected').length

  const approveDistributor = async (application) => {
    setApproving(application.id)
    try {
      // 1. Buscar usuario por email
      const usersSnap = await getDocs(query(collection(db, 'users'), where('email', '==', application.email)))
      if (usersSnap.empty) {
        toast.error('Este email no tiene cuenta activa de Flow Hub CRM. El distribuidor debe contratar un plan primero.')
        return
      }
      const userDoc = usersSnap.docs[0]
      const userData = userDoc.data()
      const orgId = userData.orgId
      if (!orgId) {
        toast.error('El usuario no tiene organización activa en Flow Hub')
        return
      }

      // 2. Cargar config global de niveles
      const configSnap = await getDoc(doc(db, 'flowhub_config', 'distribuidor_niveles'))
      const config = configSnap.exists() ? configSnap.data() : {}
      const nivelInicial = config.niveles?.[0] || {
        nombre: 'Asociado', bonoRaiz: 8000, bonoDist: 3000,
        metaSemanal: 1, puntosTrimestrales: 8, bonoTrimestral: 15000,
      }

      // 3. Actualizar status de la solicitud
      await updateDoc(doc(db, 'distributorApplications', application.id), {
        status: 'verified', verifiedAt: serverTimestamp(),
      })

      // 4. Marcar usuario como distribuidor
      await updateDoc(doc(db, 'users', userDoc.id), {
        isDistributor: true, distributorLevel: 'Asociado',
        distributorVerifiedAt: serverTimestamp(),
        distributorApplicationId: application.id,
      })

      // 4b. Marcar la organización como distribuidora
      await updateDoc(doc(db, 'organizations', orgId), {
        isDistribuidor: true,
        distribuidorSince: serverTimestamp(),
      })

      // 5. Crear Pipeline de Flow Hub en su org
      const pipelineRef = await addDoc(collection(db, 'organizations', orgId, 'pipelines'), {
        name: 'Clientes Flow Hub CRM',
        isFlowHubPipeline: true, locked: true,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })

      // 6. Leer etapas desde la config global (Scoring-Pipeline del Superadmin)
      const defaultPipelineStages = [
        { name: 'Prospecto identificado', color: '#8e8e93', scoreMin: 0,  scoreMax: 30 },
        { name: 'Primer contacto',        color: '#0066ff', scoreMin: 31, scoreMax: 50 },
        { name: 'Reunión agendada',        color: '#7c3aed', scoreMin: 51, scoreMax: 65 },
        { name: 'Presentación hecha',      color: '#ff9500', scoreMin: 66, scoreMax: 75 },
        { name: 'Enlace enviado',          color: '#00b8d9', scoreMin: 76, scoreMax: 85 },
        { name: 'Formulario completado',   color: '#6366f1', scoreMin: 86, scoreMax: 92 },
        { name: 'En verificación',         color: '#ff9500', scoreMin: 93, scoreMax: 97 },
      ]
      const configPipelineStages = config.pipelineStages || defaultPipelineStages
      const FIXED_STAGE = { name: 'Verificado — Activo', color: '#00c853', scoreMin: 98, scoreMax: 100, locked: true }
      const allStagesToCreate = [...configPipelineStages, FIXED_STAGE]
      for (const [idx, stage] of allStagesToCreate.entries()) {
        await addDoc(collection(db, 'organizations', orgId, 'pipeline_stages'), {
          name: stage.name, color: stage.color,
          scoreMin: stage.scoreMin, scoreMax: stage.scoreMax,
          order: idx + 1,
          locked: stage.locked ?? false,
          pipelineId: pipelineRef.id, isFlowHubStage: true,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        })
      }

      // 8. Crear objetivos de Flow Hub para trimestre actual
      const now = new Date()
      const month = now.getMonth()
      const year = now.getFullYear()
      const quarter = month <= 2 ? 'Q1' : month <= 5 ? 'Q2' : month <= 8 ? 'Q3' : 'Q4'
      await setDoc(doc(db, 'organizations', orgId, 'flowhub_goals', `${year}-${quarter}`), {
        quarter, year, nivel: 'Asociado',
        metaPuntosTrimestrales: nivelInicial.puntosTrimestrales,
        bonoTrimestral: nivelInicial.bonoTrimestral,
        bonoRaiz: nivelInicial.bonoRaiz,
        bonoDist: nivelInicial.bonoDist,
        metaSemanal: nivelInicial.metaSemanal,
        puntosAcumulados: 0, implementacionesAcumuladas: 0,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })

      // 8. Crear productos en el catálogo del distribuidor
      // Leer planes e implementaciones activos
      const plansSnap = await getDocs(collection(db, 'plans'))
      const implsSnap = await getDocs(collection(db, 'flowhub_implementations'))

      const activePlans = plansSnap.docs.filter(d => d.data().status === 'active').map(d => ({ id: d.id, ...d.data() }))
      const activeImpls = implsSnap.docs.filter(d => d.data().status === 'active').map(d => ({ id: d.id, ...d.data() }))

      for (const plan of activePlans) {
        await addDoc(collection(db, 'organizations', orgId, 'products'), {
          name: `Flow Hub CRM — ${plan.name}`,
          description: `Plan ${plan.name} · ${plan.maxUsers === 999 ? '∞' : plan.maxUsers} usuarios · ${plan.maxLeads === 999999 ? '∞' : plan.maxLeads?.toLocaleString()} leads`,
          price: plan.monthlyUSD,
          currency: 'USD',
          type: 'subscription_monthly',
          category: 'Flow Hub CRM',
          sku: `FH-PLAN-${plan.id?.toUpperCase()}`,
          status: 'active',
          isFlowHubProduct: true,
          planId: plan.id,
          createdAt: serverTimestamp(),
        })
      }

      for (const impl of activeImpls) {
        await addDoc(collection(db, 'organizations', orgId, 'products'), {
          name: impl.name,
          description: impl.description || `Implementación Flow Hub CRM — ${impl.type === 'raiz' ? 'Cliente raíz' : 'Distribuidor'}`,
          price: impl.priceUSD,
          currency: 'USD',
          type: 'service',
          category: 'Flow Hub CRM',
          sku: `FH-IMPL-${impl.type?.toUpperCase()}`,
          status: 'active',
          isFlowHubProduct: true,
          implId: impl.id,
          createdAt: serverTimestamp(),
        })
      }

      // Enviar correo de aprobación al distribuidor
      try {
        await fetch('/.netlify/functions/send-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'distributor_approved',
            to: application.email,
            data: { nombre: application.nombre, apellido: application.apellido_paterno },
          }),
        })
      } catch (emailErr) {
        console.warn('[email] Error enviando correo de aprobación:', emailErr)
      }

      toast.success(`✓ ${application.nombre} ${application.apellido_paterno} aprobado como distribuidor`)
    } catch (err) {
      console.error(err)
      toast.error('Error al aprobar: ' + err.message)
    } finally {
      setApproving(null)
    }
  }

  const rejectDistributor = async (applicationId) => {
    setRejecting(applicationId)
    try {
      await updateDoc(doc(db, 'distributorApplications', applicationId), {
        status: 'rejected', rejectedAt: serverTimestamp(),
      })

      // Enviar correo de rechazo al solicitante
      const application = applications.find(a => a.id === applicationId)
      if (application?.email) {
        try {
          await fetch('/.netlify/functions/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'distributor_rejected',
              to: application.email,
              data: { nombre: application.nombre, apellido: application.apellido_paterno },
            }),
          })
        } catch (emailErr) {
          console.warn('[email] Error enviando correo de rechazo:', emailErr)
        }
      }

      toast.success('Solicitud rechazada')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setRejecting(null)
    }
  }

  const revokeDistributor = async (application) => {
    if (!window.confirm(`¿Revocar distribuidor a ${application.nombre} ${application.apellido_paterno}? Se eliminarán los permisos del portal y el pipeline de Flow Hub.`)) return
    setRevoking(application.id)
    try {
      // 1. Revertir status de la solicitud
      await updateDoc(doc(db, 'distributorApplications', application.id), {
        status: 'rejected', revokedAt: serverTimestamp(),
      })

      // 2. Quitar flags del usuario y de la org
      const usersSnap = await getDocs(query(collection(db, 'users'), where('email', '==', application.email)))
      if (!usersSnap.empty) {
        const userDoc = usersSnap.docs[0]
        const orgId = userDoc.data().orgId
        await updateDoc(doc(db, 'users', userDoc.id), {
          isDistributor: false, distributorLevel: null,
        })
        if (orgId) {
          await updateDoc(doc(db, 'organizations', orgId), {
            isDistribuidor: false,
          })

          // 3. Eliminar pipeline de Flow Hub y sus stages
          const pipesSnap = await getDocs(
            query(collection(db, 'organizations', orgId, 'pipelines'), where('isFlowHubPipeline', '==', true))
          )
          for (const pipeDoc of pipesSnap.docs) {
            // Eliminar stages del pipeline
            const stagesSnap = await getDocs(
              query(collection(db, 'organizations', orgId, 'pipeline_stages'), where('pipelineId', '==', pipeDoc.id))
            )
            for (const stageDoc of stagesSnap.docs) {
              await deleteDoc(doc(db, 'organizations', orgId, 'pipeline_stages', stageDoc.id))
            }
            // Eliminar el pipeline
            await deleteDoc(doc(db, 'organizations', orgId, 'pipelines', pipeDoc.id))
          }
        }
      }

      toast.success('Distribuidor revocado y pipeline de Flow Hub eliminado')
    } catch (err) {
      console.error(err)
      toast.error('Error al revocar: ' + err.message)
    } finally {
      setRevoking(null)
    }
  }

  const deleteApplication = async (application) => {
    if (!window.confirm(`¿Eliminar permanentemente la solicitud de ${application.nombre} ${application.apellido_paterno}? Esta acción no se puede deshacer.`)) return
    try {
      await deleteDoc(doc(db, 'distributorApplications', application.id))
      toast.success('Solicitud eliminada')
    } catch (err) {
      toast.error('Error al eliminar: ' + err.message)
    }
  }

  const statusColor = (s) => s === 'verified' ? 'green' : s === 'rejected' ? 'red' : s === 'pending' ? 'amber' : 'gray'
  const statusLabel = (s) => s === 'verified' ? 'Verificado' : s === 'rejected' ? 'Rechazado' : 'Pendiente'

  const fmt = (ts) => ts?.toDate?.()?.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) || '—'

  return (
    <div className="sa-content">
      {/* Stats */}
      <div className="sa-stats" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 20 }}>
        <div className="sa-stat">
          <div className="sa-stat-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AlertCircle size={13} /> Pendientes</div>
          <div className="sa-stat-value" style={{ color: '#ff9500' }}>{pending}</div>
          <div className="sa-stat-sub">Esperando verificación</div>
        </div>
        <div className="sa-stat">
          <div className="sa-stat-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><ShieldCheck size={13} /> Verificados</div>
          <div className="sa-stat-value" style={{ color: '#00c853' }}>{verified}</div>
          <div className="sa-stat-sub">Distribuidores activos</div>
        </div>
        <div className="sa-stat">
          <div className="sa-stat-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><X size={13} /> Rechazados</div>
          <div className="sa-stat-value" style={{ color: '#ff3b30' }}>{rejected}</div>
          <div className="sa-stat-sub">Solicitudes rechazadas</div>
        </div>
      </div>

      <div className="sa-card">
        <div className="sa-card-header">
          <div className="sa-card-title">Solicitudes de distribuidores</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {['pending','verified','rejected','all'].map(s => (
              <button key={s} onClick={() => setFilterStatus(s)}
                className={clsx('sa-btn sa-btn-sm', filterStatus === s ? 'sa-btn-white' : 'sa-btn-ghost')}
                style={{ fontSize: 12 }}>
                {s === 'pending' ? 'Pendientes' : s === 'verified' ? 'Verificados' : s === 'rejected' ? 'Rechazados' : 'Todos'}
              </button>
            ))}
          </div>
        </div>

        <table className="sa-table">
          <thead>
            <tr>
              <th>Solicitante</th>
              <th>RFC</th>
              <th>Teléfono</th>
              <th>Referido por</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th>Cuenta Flow Hub</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(app => {
              const isApproving = approving === app.id
              const isRejecting = rejecting === app.id
              return (
                <tr key={app.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{app.nombre} {app.apellido_paterno} {app.apellido_materno || ''}</div>
                    <div style={{ fontSize: 13, color: 'var(--gray-4)' }}>{app.email}</div>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: 13 }}>{app.rfc || '—'}</td>
                  <td style={{ fontSize: 13 }}>{app.telefono || '—'}</td>
                  <td>
                    {app.refCode
                      ? <Badge color="blue">{app.refCode}</Badge>
                      : <span style={{ color: 'var(--gray-5)', fontSize: 13 }}>Directo</span>
                    }
                  </td>
                  <td style={{ fontSize: 13, color: 'var(--gray-4)' }}>{fmt(app.createdAt)}</td>
                  <td><Badge color={statusColor(app.status)}>{statusLabel(app.status)}</Badge></td>
                  <td>
                    {app.status === 'pending'
                      ? <AccountCheck email={app.email} />
                      : app.status === 'verified'
                        ? <Badge color="green"><ShieldCheck size={11} /> Verificado</Badge>
                        : <span style={{ color: 'var(--gray-5)', fontSize: 13 }}>—</span>
                    }
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <Btn sm variant="ghost" onClick={() => setDetail(app)}>Ver</Btn>
                      {app.status === 'pending' && (
                        <>
                          <Btn sm variant="white" onClick={() => approveDistributor(app)} disabled={isApproving}>
                            {isApproving ? <RefreshCw size={12} style={{ animation: 'spin 1s linear infinite' }} /> : <><ShieldCheck size={12} /> Aprobar</>}
                          </Btn>
                          <Btn sm variant="danger" onClick={() => rejectDistributor(app.id)} disabled={isRejecting}>
                            {isRejecting ? '...' : 'Rechazar'}
                          </Btn>
                        </>
                      )}
                      {app.status === 'verified' && (
                        <Btn sm variant="danger" onClick={() => revokeDistributor(app)} disabled={revoking === app.id}>
                          {revoking === app.id ? <RefreshCw size={12} style={{ animation: 'spin 1s linear infinite' }} /> : 'Revocar'}
                        </Btn>
                      )}
                      {app.status === 'rejected' && (
                        <Btn sm variant="danger" onClick={() => deleteApplication(app)} title="Eliminar solicitud">
                          <Trash2 size={12} />
                        </Btn>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={8}>
                <div className="sa-empty">
                  <div className="sa-empty-icon" style={{ display: 'flex', justifyContent: 'center' }}><Users size={32} strokeWidth={1.5} /></div>
                  <div className="sa-empty-text">Sin solicitudes {filterStatus !== 'all' ? statusLabel(filterStatus).toLowerCase() + 's' : ''}</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Detail modal */}
      {detail && (
        <Modal title={`Solicitud — ${detail.nombre} ${detail.apellido_paterno}`} onClose={() => setDetail(null)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              ['Nombre completo', `${detail.nombre} ${detail.apellido_paterno} ${detail.apellido_materno || ''}`],
              ['Email', detail.email],
              ['Teléfono', detail.telefono],
              ['WhatsApp', detail.whatsapp || detail.telefono],
              ['RFC', detail.rfc || '—'],
              ['Régimen fiscal', detail.regimen_fiscal || '—'],
              ['CLABE', detail.clabe || '—'],
              ['Banco', detail.banco || '—'],
              ['Titular cuenta', detail.titular_cuenta || '—'],
              ['Ciudad', `${detail.ciudad || ''}, ${detail.estado || ''}`],
              ['Nacionalidad', detail.nacionalidad || '—'],
              ['Referido por', detail.refCode || 'Directo'],
            ].map(([label, value]) => (
              <div key={label}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-4)', letterSpacing: '0.5px', marginBottom: 3 }}>{label}</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'white' }}>{value}</div>
              </div>
            ))}
          </div>
          {(detail.instagram || detail.facebook || detail.tiktok || detail.linkedin) && (
            <>
              <div className="sa-divider" />
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-4)', letterSpacing: '0.5px', marginBottom: 8 }}>Redes sociales</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {detail.instagram && <Badge color="purple">IG: @{detail.instagram}</Badge>}
                {detail.facebook && <Badge color="blue">FB: {detail.facebook}</Badge>}
                {detail.tiktok && <Badge color="gray">TT: @{detail.tiktok}</Badge>}
                {detail.linkedin && <Badge color="blue">LI: {detail.linkedin}</Badge>}
              </div>
            </>
          )}
          <div className="sa-divider" />
          <div style={{ fontSize: 12, color: 'var(--gray-4)' }}>
            Firma digital: <strong style={{ color: 'var(--gray-3)' }}>{detail.firma_nombre || '—'}</strong> · {detail.firmaFecha || '—'}
          </div>
        </Modal>
      )}
    </div>
  )
}

// Account checker component
function AccountCheck({ email }) {
  const [status, setStatus] = useState('checking')
  useEffect(() => {
    getDocs(query(collection(db, 'users'), where('email', '==', email)))
      .then(snap => setStatus(snap.empty ? 'no_account' : 'has_account'))
      .catch(() => setStatus('error'))
  }, [email])
  if (status === 'checking') return <span style={{ fontSize: 12, color: 'var(--gray-4)' }}>Verificando...</span>
  if (status === 'has_account') return <Badge color="green"><Check size={11} /> Tiene cuenta</Badge>
  return <Badge color="red"><AlertCircle size={11} /> Sin cuenta Flow Hub</Badge>
}

// ─── DISTRIBUIDOR CONFIG ───
// ─── DISTRIBUIDOR SCORING EDITOR ─────────────────────────────────
function DistribuidorScoringEditor({ signals, onChange }) {
  const DEFAULT_SCORING = [
    { id: 'cat_perfil', label: 'Perfil emprendedor', color: '#0066ff', desc: '¿Tiene la mentalidad correcta?', tope: 30, subcategories: [
      { id: 'sub_mentalidad', label: 'Mentalidad', tope: 15, signals: [
        { id: 's1', text: 'Ya vende en multinivel o tiene experiencia en ventas directas', type: 'up', weight: 8 },
        { id: 's2', text: 'Habla de ingresos adicionales o independencia económica', type: 'up', weight: 6 },
        { id: 's3', text: 'Busca solo ingreso fijo — no le interesa el modelo variable', type: 'down', weight: -10 },
      ]},
      { id: 'sub_red', label: 'Red de contactos', tope: 15, signals: [
        { id: 's4', text: 'Tiene una red activa de contactos — genealogía propia', type: 'up', weight: 10 },
        { id: 's5', text: 'Mostró iniciativa — preguntó sin que le preguntaran', type: 'up', weight: 6 },
        { id: 's6', text: 'Nunca ha vendido ni tiene experiencia comercial', type: 'down', weight: -8 },
      ]},
    ]},
    { id: 'cat_capacidad', label: 'Capacidad económica', color: '#00875a', desc: '¿Puede pagar la implementación?', tope: 25, subcategories: [
      { id: 'sub_presupuesto', label: 'Presupuesto', tope: 15, signals: [
        { id: 's7', text: 'Tiene ingresos activos por su negocio actual', type: 'up', weight: 10 },
        { id: 's8', text: 'Está dispuesto a invertir para mejorar su negocio', type: 'up', weight: 8 },
        { id: 's9', text: 'Evadió preguntas sobre presupuesto', type: 'down', weight: -8 },
      ]},
      { id: 'sub_decision', label: 'Autoridad de decisión', tope: 10, signals: [
        { id: 's10', text: 'Puede decidir solo sin consultar a nadie', type: 'up', weight: 8 },
        { id: 's11', text: 'Depende de que otra persona apruebe el gasto', type: 'down', weight: -6 },
      ]},
    ]},
    { id: 'cat_dolores', label: 'Dolores del negocio', color: '#7c3aed', desc: '¿Tiene los problemas que Flow Hub resuelve?', tope: 25, subcategories: [
      { id: 'sub_seguimiento', label: 'Seguimiento', tope: 15, signals: [
        { id: 's12', text: 'No tiene sistema de seguimiento de prospectos', type: 'up', weight: 10 },
        { id: 's13', text: 'Pierde leads por falta de respuesta oportuna', type: 'up', weight: 8 },
        { id: 's14', text: 'Ya usa un CRM y está satisfecho con él', type: 'down', weight: -10 },
      ]},
      { id: 'sub_visibilidad', label: 'Visibilidad', tope: 10, signals: [
        { id: 's15', text: 'No tiene visibilidad de su equipo o genealogía', type: 'up', weight: 8 },
        { id: 's16', text: 'Tiene menos de 5 prospectos al mes — negocio muy pequeño', type: 'down', weight: -6 },
      ]},
    ]},
    { id: 'cat_intencion', label: 'Intención de avanzar', color: '#b45309', desc: '¿Quiere ver la demo y decidir?', tope: 20, subcategories: [
      { id: 'sub_compromiso', label: 'Compromiso', tope: 20, signals: [
        { id: 's17', text: 'Preguntó cuándo puede ver el sistema en vivo', type: 'up', weight: 12 },
        { id: 's18', text: 'Volvió a escribir por iniciativa propia tras silencio', type: 'up', weight: 8 },
        { id: 's19', text: 'Solo pide info escrita sin comprometerse a reunión', type: 'down', weight: -6 },
        { id: 's20', text: 'Responde con monosílabos o sin profundidad', type: 'down', weight: -8 },
      ]},
    ]},
  ]

  const data = signals && signals.length > 0 ? signals : DEFAULT_SCORING
  const [openCats, setOpenCats] = useState({})
  const [openSubs, setOpenSubs] = useState({})
  const [newSigText, setNewSigText] = useState({})
  const [newSigType, setNewSigType] = useState({})
  const [newSubName, setNewSubName] = useState({})
  const [addingCat, setAddingCat] = useState(false)
  const [newCatForm, setNewCatForm] = useState({ label: '', color: '#0066ff', desc: '', tope: 20 })

  const totalTope = data.reduce((s, c) => s + (c.tope || 0), 0)

  const updateCat = (ci, field, val) =>
    onChange(data.map((c, i) => i === ci ? { ...c, [field]: field === 'tope' ? Number(val) : val } : c))
  const removeCat = (ci) => onChange(data.filter((_, i) => i !== ci))
  const addCat = () => {
    if (!newCatForm.label.trim()) return
    onChange([...data, { id: `cat_${Date.now()}`, ...newCatForm, tope: Number(newCatForm.tope) || 20, subcategories: [] }])
    setNewCatForm({ label: '', color: '#0066ff', desc: '', tope: 20 })
    setAddingCat(false)
  }

  const updateSub = (ci, si, field, val) =>
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: c.subcategories.map((s, j) => j !== si ? s : { ...s, [field]: field === 'tope' ? Number(val) : val }) }))
  const removeSub = (ci, si) =>
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: c.subcategories.filter((_, j) => j !== si) }))
  const addSub = (ci) => {
    const name = (newSubName[ci] || '').trim()
    if (!name) return
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: [...(c.subcategories || []), { id: `sub_${Date.now()}`, label: name, tope: 10, signals: [] }] }))
    setNewSubName(s => ({ ...s, [ci]: '' }))
  }

  const updateSignalField = (ci, si, sgi, field, val) =>
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: c.subcategories.map((s, j) => j !== si ? s : { ...s, signals: s.signals.map((sg, k) => k !== sgi ? sg : { ...sg, [field]: field === 'weight' ? Number(val) : val }) }) }))
  const removeSignal = (ci, si, sgi) =>
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: c.subcategories.map((s, j) => j !== si ? s : { ...s, signals: s.signals.filter((_, k) => k !== sgi) }) }))
  const addSignal = (ci, si) => {
    const key = `${ci}_${si}`
    const text = (newSigText[key] || '').trim()
    if (!text) return
    const type = newSigType[key] || 'up'
    onChange(data.map((c, i) => i !== ci ? c : { ...c, subcategories: c.subcategories.map((s, j) => j !== si ? s : { ...s, signals: [...(s.signals || []), { id: `sig_${Date.now()}`, text, type, weight: type === 'up' ? 5 : -5 }] }) }))
    setNewSigText(s => ({ ...s, [key]: '' }))
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800 }}>Señales de Scoring del Agente IA</div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: totalTope === 100 ? 'rgba(0,200,83,0.1)' : 'rgba(255,59,48,0.1)', color: totalTope === 100 ? '#00875a' : '#ff3b30', border: `1px solid ${totalTope === 100 ? 'rgba(0,200,83,0.3)' : 'rgba(255,59,48,0.3)'}` }}>
          {totalTope} / 100 pts {totalTope === 100 ? '✓' : '⚠'}
        </span>
      </div>
      <div style={{ fontSize: 13, color: 'var(--gray-4)', marginBottom: 20 }}>
        Organiza categorías y subcategorías. La suma de topes debe ser exactamente 100.
      </div>

      {data.map((cat, ci) => {
        const subTopeSum = (cat.subcategories || []).reduce((s, sub) => s + (sub.tope || 0), 0)
        const subExceed = subTopeSum > cat.tope
        return (
          <div key={cat.id || ci} style={{ marginBottom: 14, border: '1px solid rgba(0,0,0,0.07)', borderRadius: 12, overflow: 'hidden', background: 'white' }}>
            {/* Category header */}
            <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(0,0,0,0.015)', cursor: 'pointer', borderBottom: openCats[ci] ? '1px solid rgba(0,0,0,0.06)' : 'none' }}
              onClick={() => setOpenCats(s => ({ ...s, [ci]: !s[ci] }))}>
              <input type="color" value={cat.color}
                onClick={e => e.stopPropagation()}
                onChange={e => updateCat(ci, 'color', e.target.value)}
                style={{ width: 22, height: 22, borderRadius: '50%', border: 'none', padding: 0, cursor: 'pointer', flexShrink: 0 }}
              />
              <input value={cat.label} placeholder="Nombre categoría"
                onClick={e => e.stopPropagation()}
                onChange={e => updateCat(ci, 'label', e.target.value)}
                style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 14, fontWeight: 800, background: 'transparent', border: 'none', outline: 'none', color: '#070708', flex: 1, minWidth: 0 }}
              />
              <input value={cat.desc || ''} placeholder="Descripción corta"
                onClick={e => e.stopPropagation()}
                onChange={e => updateCat(ci, 'desc', e.target.value)}
                style={{ fontSize: 12, background: 'transparent', border: 'none', outline: 'none', color: 'var(--gray-4)', width: 160 }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
                <span style={{ fontSize: 11, color: 'var(--gray-4)', fontWeight: 700 }}>Tope</span>
                <input type="number" min="1" max="100" value={cat.tope}
                  onChange={e => updateCat(ci, 'tope', e.target.value)}
                  style={{ width: 52, padding: '3px 6px', border: '1px solid rgba(0,0,0,0.15)', borderRadius: 6, fontSize: 13, fontWeight: 700, textAlign: 'center', outline: 'none', fontFamily: "'Inter',sans-serif" }}
                />
                <span style={{ fontSize: 11, color: 'var(--gray-4)' }}>pts</span>
              </div>
              <button onClick={e => { e.stopPropagation(); removeCat(ci) }}
                style={{ background: 'rgba(255,59,48,0.08)', border: 'none', borderRadius: 6, width: 26, height: 26, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ff3b30', flexShrink: 0 }}>
                <Trash2 size={11} />
              </button>
              {openCats[ci] ? <ChevronDown size={14} style={{ transform: 'rotate(180deg)', flexShrink: 0 }} /> : <ChevronDown size={14} style={{ flexShrink: 0 }} />}
            </div>

            {/* Subcategories */}
            {openCats[ci] && (
              <div style={{ padding: '10px 14px 14px' }}>
                {subExceed && (
                  <div style={{ padding: '8px 12px', background: 'rgba(255,149,0,0.08)', border: '1px solid rgba(255,149,0,0.25)', borderRadius: 8, fontSize: 12, color: '#ff9500', marginBottom: 10 }}>
                    ⚠️ Suma de topes de subcategorías ({subTopeSum}) supera el tope de categoría ({cat.tope})
                  </div>
                )}
                {(cat.subcategories || []).map((sub, si) => (
                  <div key={sub.id || si} style={{ marginBottom: 10, border: '1px solid rgba(0,0,0,0.05)', borderRadius: 9, overflow: 'hidden' }}>
                    {/* Sub header */}
                    <div style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(0,0,0,0.02)', cursor: 'pointer' }}
                      onClick={() => setOpenSubs(s => ({ ...s, [`${ci}_${si}`]: !s[`${ci}_${si}`] }))}>
                      <input value={sub.label} placeholder="Nombre subcategoría"
                        onClick={e => e.stopPropagation()}
                        onChange={e => updateSub(ci, si, 'label', e.target.value)}
                        style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 13, fontWeight: 700, flex: 1, background: 'transparent', border: 'none', outline: 'none' }}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
                        <span style={{ fontSize: 10, color: 'var(--gray-4)' }}>Tope</span>
                        <input type="number" min="1" value={sub.tope}
                          onChange={e => updateSub(ci, si, 'tope', e.target.value)}
                          style={{ width: 44, padding: '2px 5px', border: '1px solid rgba(0,0,0,0.12)', borderRadius: 5, fontSize: 12, fontWeight: 700, textAlign: 'center', outline: 'none' }}
                        />
                        <span style={{ fontSize: 10, color: 'var(--gray-4)' }}>pts</span>
                      </div>
                      <button onClick={e => { e.stopPropagation(); removeSub(ci, si) }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ff3b30', padding: 3, display: 'flex', alignItems: 'center' }}>
                        <X size={12} />
                      </button>
                      {openSubs[`${ci}_${si}`] ? <ChevronDown size={12} style={{ transform: 'rotate(180deg)', flexShrink: 0 }} /> : <ChevronDown size={12} style={{ flexShrink: 0 }} />}
                    </div>

                    {/* Signals */}
                    {openSubs[`${ci}_${si}`] && (
                      <div style={{ padding: '8px 12px 12px', paddingLeft: 20 }}>
                        {(sub.signals || []).map((sig, sgi) => (
                          <div key={sig.id || sgi} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 7, marginBottom: 5, background: sig.type === 'up' ? 'rgba(0,200,83,0.04)' : 'rgba(255,59,48,0.04)', border: `1px solid ${sig.type === 'up' ? 'rgba(0,200,83,0.15)' : 'rgba(255,59,48,0.12)'}` }}>
                            <div style={{ width: 20, height: 20, borderRadius: 5, background: sig.type === 'up' ? 'rgba(0,200,83,0.12)' : 'rgba(255,59,48,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {sig.type === 'up' ? <TrendingUp size={11} color="#00c853" /> : <TrendingDown size={11} color="#ff3b30" />}
                            </div>
                            <select value={sig.type}
                              onChange={e => updateSignalField(ci, si, sgi, 'type', e.target.value)}
                              style={{ fontSize: 11, border: '1px solid rgba(0,0,0,0.12)', borderRadius: 5, padding: '2px 4px', background: 'white', flexShrink: 0 }}>
                              <option value="up">▲ Sube</option>
                              <option value="down">▼ Baja</option>
                            </select>
                            <input value={sig.text}
                              onChange={e => updateSignalField(ci, si, sgi, 'text', e.target.value)}
                              style={{ flex: 1, fontSize: 12, background: 'transparent', border: 'none', outline: 'none', color: '#3a3a3c', minWidth: 0 }}
                            />
                            <input type="number" value={sig.weight}
                              onChange={e => updateSignalField(ci, si, sgi, 'weight', e.target.value)}
                              style={{ width: 50, padding: '2px 5px', border: `1px solid ${sig.type === 'up' ? 'rgba(0,200,83,0.3)' : 'rgba(255,59,48,0.3)'}`, borderRadius: 5, fontSize: 12, fontWeight: 700, textAlign: 'center', outline: 'none', color: sig.type === 'up' ? '#00875a' : '#ff3b30', flexShrink: 0 }}
                            />
                            <button onClick={() => removeSignal(ci, si, sgi)}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#8e8e93', padding: 2, flexShrink: 0 }}>
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                        {/* Add signal row */}
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <select value={newSigType[`${ci}_${si}`] || 'up'}
                            onChange={e => setNewSigType(s => ({ ...s, [`${ci}_${si}`]: e.target.value }))}
                            style={{ fontSize: 11, border: '1px solid rgba(0,0,0,0.12)', borderRadius: 6, padding: '4px 5px', background: 'white', flexShrink: 0 }}>
                            <option value="up">▲ Sube</option>
                            <option value="down">▼ Baja</option>
                          </select>
                          <input value={newSigText[`${ci}_${si}`] || ''} placeholder="Nueva señal..."
                            onChange={e => setNewSigText(s => ({ ...s, [`${ci}_${si}`]: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Enter') addSignal(ci, si) }}
                            style={{ flex: 1, fontSize: 12, border: '1px solid rgba(0,0,0,0.12)', borderRadius: 6, padding: '5px 9px', outline: 'none' }}
                          />
                          <button onClick={() => addSignal(ci, si)}
                            style={{ background: '#0066ff', border: 'none', borderRadius: 6, padding: '5px 12px', fontSize: 12, fontWeight: 700, color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                            <Plus size={11} /> Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {/* Add subcategory row */}
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <input value={newSubName[ci] || ''} placeholder="Nueva subcategoría..."
                    onChange={e => setNewSubName(s => ({ ...s, [ci]: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter') addSub(ci) }}
                    style={{ flex: 1, fontSize: 12, border: '1px dashed rgba(0,0,0,0.15)', borderRadius: 7, padding: '6px 10px', outline: 'none' }}
                  />
                  <button onClick={() => addSub(ci)}
                    style={{ background: 'white', border: '1px solid rgba(0,0,0,0.12)', borderRadius: 7, padding: '6px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Plus size={12} /> Subcategoría
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}

      {/* Add category */}
      {addingCat ? (
        <div style={{ border: '1px solid rgba(0,102,255,0.25)', borderRadius: 12, padding: 16, background: 'rgba(0,102,255,0.03)', marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--gray-4)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10 }}>Nueva categoría</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <input type="color" value={newCatForm.color} onChange={e => setNewCatForm(f => ({ ...f, color: e.target.value }))}
              style={{ width: 34, height: 34, borderRadius: 8, border: 'none', padding: 0, cursor: 'pointer' }} />
            <input value={newCatForm.label} placeholder="Nombre *" onChange={e => setNewCatForm(f => ({ ...f, label: e.target.value }))}
              style={{ flex: 1, minWidth: 140, border: '1px solid rgba(0,0,0,0.15)', borderRadius: 7, padding: '6px 10px', fontSize: 13, outline: 'none' }} />
            <input value={newCatForm.desc} placeholder="Descripción" onChange={e => setNewCatForm(f => ({ ...f, desc: e.target.value }))}
              style={{ flex: 1, minWidth: 140, border: '1px solid rgba(0,0,0,0.15)', borderRadius: 7, padding: '6px 10px', fontSize: 13, outline: 'none' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <input type="number" value={newCatForm.tope} min="1" max="100" onChange={e => setNewCatForm(f => ({ ...f, tope: e.target.value }))}
                style={{ width: 54, border: '1px solid rgba(0,0,0,0.15)', borderRadius: 7, padding: '6px 8px', fontSize: 13, fontWeight: 700, textAlign: 'center', outline: 'none' }} />
              <span style={{ fontSize: 12, color: 'var(--gray-4)' }}>pts tope</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setAddingCat(false)} style={{ flex: 1, padding: '7px 0', border: '1px solid rgba(0,0,0,0.12)', borderRadius: 8, background: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
            <button onClick={addCat} style={{ flex: 1, padding: '7px 0', border: 'none', borderRadius: 8, background: '#0066ff', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Agregar categoría</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAddingCat(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 18px', width: '100%', border: '2px dashed rgba(0,0,0,.1)', borderRadius: 12, background: 'transparent', color: 'var(--gray-4)', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginBottom: 12 }}
          onMouseOver={e => { e.currentTarget.style.borderColor = '#0066ff'; e.currentTarget.style.color = '#0066ff' }}
          onMouseOut={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,.1)'; e.currentTarget.style.color = 'var(--gray-4)' }}>
          <Plus size={15} /> Agregar categoría
        </button>
      )}

      <div style={{ padding: '11px 14px', background: 'rgba(0,102,255,0.05)', border: '1px solid rgba(0,102,255,0.15)', borderRadius: 10, fontSize: 13, color: '#4d9fff', marginTop: 4 }}>
        ℹ️ Los pesos se incluyen en el system prompt automáticamente al guardar. El agente suma los puntos de cada señal detectada (0–100).
      </div>
    </>
  )
}

function DistribuidorConfig() {
  const DEFAULT_CONFIG = {
    puntosRaiz: 3,
    puntosDist: 1,
    pctViernes: 100,
    pctDia10: 75,
    precioRaizUSD: 1400,
    precioDistUSD: 550,
    agentPrompt: 'Eres un agente de ventas de Flow Hub CRM especializado en el sector multinivel. Tu objetivo es calificar prospectos, entender su negocio actual, identificar sus problemas de seguimiento y organización, y guiarlos hacia una demostración del sistema. Siempre habla desde la experiencia del distribuidor que ya usa Flow Hub. Scoring: 0-30 prospecto nuevo, 31-50 primer contacto hecho, 51-65 reunión agendada, 66-75 presentación hecha, 76-85 enlace enviado, 86-92 formulario completado, 93-97 en verificación, 98-100 verificado activo.',
    niveles: [
      { nombre: 'Asociado', implementacionesMin: 0, implementacionesMax: 4, bonoRaiz: 8000, bonoDist: 3000, metaSemanal: 1, puntosTrimestrales: 8, bonoTrimestral: 15000 },
      { nombre: 'Senior', implementacionesMin: 5, implementacionesMax: 14, bonoRaiz: 10000, bonoDist: 4000, metaSemanal: 2, puntosTrimestrales: 18, bonoTrimestral: 35000 },
      { nombre: 'Elite', implementacionesMin: 15, implementacionesMax: 999, bonoRaiz: 12000, bonoDist: 5000, metaSemanal: 3, puntosTrimestrales: 30, bonoTrimestral: 70000 },
    ]
  }

  const [config, setConfig] = useState(DEFAULT_CONFIG)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState('niveles')
  const [uploadedKnowledgeFile, setUploadedKnowledgeFile] = useState(null)
  const knowledgeFileRef = useRef()

  useEffect(() => {
    getDoc(doc(db, 'flowhub_config', 'distribuidor_niveles'))
      .then(snap => { if (snap.exists()) setConfig({ ...DEFAULT_CONFIG, ...snap.data() }) })
      .finally(() => setLoading(false))
  }, [])

  const save = async () => {
    setSaving(true)
    try {
      // 1. Guardar config en Firestore
      await setDoc(doc(db, 'flowhub_config', 'distribuidor_niveles'), {
        ...config, updatedAt: serverTimestamp()
      })

      // 2. Propagar etapas a todos los orgs distribuidores vía backend (Admin SDK bypasea security rules)
      const stagesToSync = config.pipelineStages || [
        { name: 'Prospecto identificado', color: '#8e8e93', scoreMin: 0,  scoreMax: 30 },
        { name: 'Primer contacto',        color: '#0066ff', scoreMin: 31, scoreMax: 50 },
        { name: 'Reunión agendada',       color: '#7c3aed', scoreMin: 51, scoreMax: 65 },
        { name: 'Presentación hecha',     color: '#ff9500', scoreMin: 66, scoreMax: 75 },
        { name: 'Enlace enviado',         color: '#00b8d9', scoreMin: 76, scoreMax: 85 },
        { name: 'Formulario completado',  color: '#6366f1', scoreMin: 86, scoreMax: 92 },
        { name: 'En verificación',        color: '#ff9500', scoreMin: 93, scoreMax: 97 },
      ]

      const res = await fetch('/.netlify/functions/sync-distributor-pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stages: stagesToSync }),
      })
      const result = await res.json()

      if (!res.ok) throw new Error(result.error || 'Error en sync')

      if (result.errors?.length > 0) {
        toast.error(`Error al sincronizar: ${result.errors[0].error}`)
      }

      if (result.total === 0) {
        toast.success('Configuración guardada')
      } else {
        toast.success(`Configuración guardada — pipeline actualizado en ${result.updated}/${result.total} distribuidor${result.total !== 1 ? 'es' : ''}`)
      }
    } catch (err) {
      console.error('[save config]', err)
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const updateNivel = (idx, key, val) => {
    setConfig(c => {
      const niveles = [...c.niveles]
      niveles[idx] = { ...niveles[idx], [key]: val }
      return { ...c, niveles }
    })
  }

  const addNivel = () => {
    setConfig(c => ({
      ...c,
      niveles: [...c.niveles, { nombre: 'Nuevo nivel', implementacionesMin: 0, implementacionesMax: 99, bonoRaiz: 0, bonoDist: 0, metaSemanal: 1, puntosTrimestrales: 10, bonoTrimestral: 0 }]
    }))
  }

  const removeNivel = (idx) => {
    setConfig(c => ({ ...c, niveles: c.niveles.filter((_, i) => i !== idx) }))
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--gray-4)' }}>Cargando configuración...</div>

  const levelColors = ['#8e8e93', '#0066ff', '#ff9500']

  return (
    <div className="sa-content">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800 }}>Configuración global de distribuidores</div>
          <div style={{ fontSize: 13, color: 'var(--gray-4)', marginTop: 3 }}>Cualquier cambio se aplica automáticamente a todos los distribuidores</div>
        </div>
        <Btn variant="white" onClick={save} disabled={saving}>
          {saving ? 'Guardando...' : <><Save size={14} style={{ marginRight: 4 }} /> Guardar todo</>}
        </Btn>
      </div>

      <div className="sa-tabs">
        {['niveles', 'puntos', 'pagos', 'precios', 'pipeline_scoring', 'agente'].map(t => (
          <button key={t} className={clsx('sa-tab', activeTab === t && 'active')} onClick={() => setActiveTab(t)}>
            {t === 'niveles' ? 'Niveles y bonos'
              : t === 'puntos' ? 'Sistema de puntos'
              : t === 'pagos' ? 'Velocidad de pago'
              : t === 'precios' ? 'Implementación'
              : t === 'pipeline_scoring' ? 'Scoring — Pipeline'
              : 'Agente IA'}
          </button>
        ))}
      </div>

      {/* NIVELES */}
      {activeTab === 'niveles' && (
        <div>
          {config.niveles.map((nivel, idx) => (
            <div key={idx} className="sa-card" style={{ marginBottom: 16 }}>
              <div className="sa-card-header">
                <div className="sa-dot" style={{ background: levelColors[idx] || '#8e8e93', width: 10, height: 10 }} />
                <div className="sa-card-title">
                  <input
                    value={nivel.nombre}
                    onChange={e => updateNivel(idx, 'nombre', e.target.value)}
                    style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800, background: 'transparent', border: 'none', outline: 'none', color: '#070708', width: 180 }}
                  />
                </div>
                {config.niveles.length > 1 && (
                  <Btn sm variant="danger" onClick={() => removeNivel(idx)}>
                    <Trash2 size={12} />
                  </Btn>
                )}
              </div>
              <div style={{ padding: '16px 20px' }}>
                <div className="sa-form-row" style={{ marginBottom: 12 }}>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Implementaciones mínimas</label>
                    <input className="sa-form-input" type="number" min="0" value={nivel.implementacionesMin} onChange={e => updateNivel(idx, 'implementacionesMin', parseInt(e.target.value))} />
                  </div>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Implementaciones máximas</label>
                    <input className="sa-form-input" type="number" min="0" value={nivel.implementacionesMax} onChange={e => updateNivel(idx, 'implementacionesMax', parseInt(e.target.value))} />
                  </div>
                </div>
                <div className="sa-form-row" style={{ marginBottom: 12 }}>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Bono venta raíz (MXN)</label>
                    <input className="sa-form-input" type="number" min="0" value={nivel.bonoRaiz} onChange={e => updateNivel(idx, 'bonoRaiz', parseInt(e.target.value))} />
                  </div>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Bono venta distribuidor (MXN)</label>
                    <input className="sa-form-input" type="number" min="0" value={nivel.bonoDist} onChange={e => updateNivel(idx, 'bonoDist', parseInt(e.target.value))} />
                  </div>
                </div>
                <div className="sa-form-row">
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Meta semanal (ventas)</label>
                    <input className="sa-form-input" type="number" min="1" value={nivel.metaSemanal} onChange={e => updateNivel(idx, 'metaSemanal', parseInt(e.target.value))} />
                  </div>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Puntos para bono trimestral</label>
                    <input className="sa-form-input" type="number" min="1" value={nivel.puntosTrimestrales} onChange={e => updateNivel(idx, 'puntosTrimestrales', parseInt(e.target.value))} />
                  </div>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Bono trimestral (MXN)</label>
                    <input className="sa-form-input" type="number" min="0" value={nivel.bonoTrimestral} onChange={e => updateNivel(idx, 'bonoTrimestral', parseInt(e.target.value))} />
                  </div>
                </div>
              </div>
            </div>
          ))}
          <button onClick={addNivel} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', width: '100%', border: '2px dashed rgba(0,0,0,.1)', borderRadius: 14, background: 'transparent', color: 'var(--gray-4)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: "'Inter',sans-serif", transition: 'all .15s' }}
            onMouseOver={e => { e.currentTarget.style.borderColor = '#0066ff'; e.currentTarget.style.color = '#0066ff' }}
            onMouseOut={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,.1)'; e.currentTarget.style.color = 'var(--gray-4)' }}>
            <Plus size={16} /> Agregar nivel
          </button>
        </div>
      )}

      {/* PUNTOS */}
      {activeTab === 'puntos' && (
        <div className="sa-card" style={{ padding: 24 }}>
          <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800, marginBottom: 6 }}>Sistema de puntos — Bono trimestral</div>
          <div style={{ fontSize: 14, color: 'var(--gray-4)', marginBottom: 20 }}>Cada tipo de venta vale puntos que se acumulan hacia el bono trimestral del nivel correspondiente.</div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Puntos por venta a cliente raíz</label>
              <input className="sa-form-input" type="number" min="1" value={config.puntosRaiz} onChange={e => setConfig(c => ({ ...c, puntosRaiz: parseInt(e.target.value) }))} />
              <div style={{ fontSize: 12, color: 'var(--gray-4)', marginTop: 4 }}>Implementación de ${config.precioRaizUSD || 1400} USD</div>
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Puntos por venta a distribuidor</label>
              <input className="sa-form-input" type="number" min="1" value={config.puntosDist} onChange={e => setConfig(c => ({ ...c, puntosDist: parseInt(e.target.value) }))} />
              <div style={{ fontSize: 12, color: 'var(--gray-4)', marginTop: 4 }}>Implementación de ${config.precioDistUSD || 550} USD</div>
            </div>
          </div>
          <div style={{ background: 'rgba(0,102,255,0.05)', border: '1px solid rgba(0,102,255,0.15)', borderRadius: 10, padding: '14px 16px', marginTop: 8 }}>
            <div style={{ fontSize: 13, color: '#4d9fff', fontWeight: 600 }}>
              Ejemplo: Un vendedor que cierra 2 raíces + 3 distribuidores acumula {(2 * (config.puntosRaiz || 3)) + (3 * (config.puntosDist || 1))} puntos en el trimestre.
            </div>
          </div>
        </div>
      )}

      {/* PAGOS */}
      {activeTab === 'pagos' && (
        <div>
          <div style={{ fontSize: 14, color: 'var(--gray-4)', marginBottom: 16 }}>
            Define los tiers de velocidad de pago. Cada tier especifica qué porcentaje de meta semanal se necesita y cuántos días después de la venta se procesa el pago. Se evalúan en orden de arriba hacia abajo.
          </div>
          {(config.paymentTiers || [
            { pct: 100, dias: 2, label: 'Pago inmediato' },
            { pct: 75, dias: 10, label: 'Pago estándar' },
            { pct: 0, dias: 30, label: 'Pago diferido' },
          ]).map((tier, idx) => (
            <div key={idx} className="sa-card" style={{ marginBottom: 12 }}>
              <div className="sa-card-header">
                <div className="sa-dot" style={{ background: idx === 0 ? '#00c853' : idx === 1 ? '#ff9500' : '#8e8e93', width: 10, height: 10 }} />
                <div className="sa-card-title">
                  <input
                    value={tier.label || `Tier ${idx + 1}`}
                    onChange={e => {
                      const tiers = [...(config.paymentTiers || [])]
                      tiers[idx] = { ...tiers[idx], label: e.target.value }
                      setConfig(c => ({ ...c, paymentTiers: tiers }))
                    }}
                    style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800, background: 'transparent', border: 'none', outline: 'none', color: '#070708', width: 200 }}
                  />
                </div>
                {(config.paymentTiers || []).length > 1 && (
                  <Btn sm variant="danger" onClick={() => {
                    const tiers = (config.paymentTiers || []).filter((_, i) => i !== idx)
                    setConfig(c => ({ ...c, paymentTiers: tiers }))
                  }}>
                    <Trash2 size={12} />
                  </Btn>
                )}
              </div>
              <div style={{ padding: '16px 20px' }}>
                <div className="sa-form-row">
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">% mínimo de meta semanal</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input className="sa-form-input" type="number" min="0" max="100" value={tier.pct}
                        onChange={e => {
                          const tiers = [...(config.paymentTiers || [])]
                          tiers[idx] = { ...tiers[idx], pct: parseInt(e.target.value) }
                          setConfig(c => ({ ...c, paymentTiers: tiers }))
                        }}
                      />
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-4)', flexShrink: 0 }}>%</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--gray-4)', marginTop: 4 }}>
                      {idx === 0 ? 'Necesita alcanzar este % o más' : `Entre ${(config.paymentTiers || [])[idx - 1]?.pct - 1 || 99}% y ${tier.pct}%`}
                    </div>
                  </div>
                  <div className="sa-form-group" style={{ margin: 0 }}>
                    <label className="sa-form-label">Días después de la venta para cobrar</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input className="sa-form-input" type="number" min="0" value={tier.dias}
                        onChange={e => {
                          const tiers = [...(config.paymentTiers || [])]
                          tiers[idx] = { ...tiers[idx], dias: parseInt(e.target.value) }
                          setConfig(c => ({ ...c, paymentTiers: tiers }))
                        }}
                      />
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-4)', flexShrink: 0 }}>días</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--gray-4)', marginTop: 4 }}>
                      {tier.dias === 0 ? 'Mismo día de la venta' : tier.dias === 1 ? 'Al día siguiente' : `A los ${tier.dias} días de cerrar la venta`}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
          <button onClick={() => {
            const tiers = [...(config.paymentTiers || [{ pct: 100, dias: 2, label: 'Pago inmediato' }, { pct: 75, dias: 10, label: 'Pago estándar' }, { pct: 0, dias: 30, label: 'Pago diferido' }])]
            tiers.push({ pct: 50, dias: 15, label: 'Nuevo tier' })
            setConfig(c => ({ ...c, paymentTiers: tiers }))
          }} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', width: '100%', border: '2px dashed rgba(0,0,0,.1)', borderRadius: 14, background: 'transparent', color: 'var(--gray-4)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: "'Inter',sans-serif" }}
            onMouseOver={e => { e.currentTarget.style.borderColor = '#0066ff'; e.currentTarget.style.color = '#0066ff' }}
            onMouseOut={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,.1)'; e.currentTarget.style.color = 'var(--gray-4)' }}>
            <Plus size={16} /> Agregar tier de pago
          </button>
        </div>
      )}

      {/* PRECIOS */}
      {activeTab === 'precios' && (
        <div className="sa-card" style={{ padding: 24 }}>
          <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800, marginBottom: 6 }}>Precios de implementación</div>
          <div style={{ fontSize: 14, color: 'var(--gray-4)', marginBottom: 20 }}>Estos precios se usan como referencia en el portal del distribuidor y para calcular puntos.</div>
          <div className="sa-form-row">
            <div className="sa-form-group">
              <label className="sa-form-label">Implementación cliente raíz (USD)</label>
              <input className="sa-form-input" type="number" min="0" value={config.precioRaizUSD} onChange={e => setConfig(c => ({ ...c, precioRaizUSD: parseFloat(e.target.value) }))} />
              <div style={{ fontSize: 12, color: 'var(--gray-4)', marginTop: 4 }}>~${Math.round((config.precioRaizUSD || 1400) * 17).toLocaleString()} MXN aproximado</div>
            </div>
            <div className="sa-form-group">
              <label className="sa-form-label">Implementación distribuidor (USD)</label>
              <input className="sa-form-input" type="number" min="0" value={config.precioDistUSD} onChange={e => setConfig(c => ({ ...c, precioDistUSD: parseFloat(e.target.value) }))} />
              <div style={{ fontSize: 12, color: 'var(--gray-4)', marginTop: 4 }}>~${Math.round((config.precioDistUSD || 550) * 17).toLocaleString()} MXN aproximado</div>
            </div>
          </div>
        </div>
      )}

      {/* PIPELINE SCORING */}
      {activeTab === 'pipeline_scoring' && (() => {
        const FIXED_STAGE = { id: '_fixed_verified', name: 'Verificado — Activo', color: '#00c853', scoreMin: 98, scoreMax: 100 }
        const stages = config.pipelineStages || [
          { id: 'ps_1', name: 'Prospecto identificado', color: '#8e8e93', scoreMin: 0, scoreMax: 30 },
          { id: 'ps_2', name: 'Primer contacto', color: '#0066ff', scoreMin: 31, scoreMax: 50 },
          { id: 'ps_3', name: 'Reunión agendada', color: '#7c3aed', scoreMin: 51, scoreMax: 65 },
          { id: 'ps_4', name: 'Presentación hecha', color: '#ff9500', scoreMin: 66, scoreMax: 75 },
          { id: 'ps_5', name: 'Enlace enviado', color: '#00b8d9', scoreMin: 76, scoreMax: 85 },
          { id: 'ps_6', name: 'Formulario completado', color: '#6366f1', scoreMin: 86, scoreMax: 92 },
          { id: 'ps_7', name: 'En verificación', color: '#ff9500', scoreMin: 93, scoreMax: 97 },
        ]
        const updateStage = (idx, field, val) => {
          const next = stages.map((s, i) => i === idx ? { ...s, [field]: val } : s)
          setConfig(c => ({ ...c, pipelineStages: next }))
        }
        const moveStage = (idx, dir) => {
          const next = [...stages]
          const target = idx + dir
          if (target < 0 || target >= next.length) return
          ;[next[idx], next[target]] = [next[target], next[idx]]
          setConfig(c => ({ ...c, pipelineStages: next }))
        }
        const addStage = () => {
          const next = [...stages, { id: `ps_${Date.now()}`, name: 'Nueva etapa', color: '#8e8e93', scoreMin: 0, scoreMax: 30 }]
          setConfig(c => ({ ...c, pipelineStages: next }))
        }
        const removeStage = (idx) => {
          if (stages.length <= 1) return
          const next = stages.filter((_, i) => i !== idx)
          setConfig(c => ({ ...c, pipelineStages: next }))
        }
        const handoffMin = stages.length > 0 ? stages[stages.length - 1].scoreMin : 93
        return (
          <div>
            <div style={{ fontSize: 14, color: 'var(--gray-4)', marginBottom: 12 }}>
              Define las etapas del Pipeline de distribuidores. El agente mueve prospectos según su score. La etapa <strong>Verificado — Activo</strong> es fija (score 98–100).
            </div>
            <div style={{ padding: '10px 14px', background: 'rgba(124,58,237,0.06)', border: '1px solid rgba(124,58,237,0.2)', borderRadius: 10, fontSize: 13, color: '#7c3aed', marginBottom: 16 }}>
              🤝 <strong>Handoff:</strong> Se activa cuando el prospecto alcanza score ≥ {handoffMin} (inicio de la última etapa editable).
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {stages.map((stage, idx) => (
                <div key={stage.id} className="sa-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  {/* Color picker */}
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <input type="color" value={stage.color}
                      onChange={e => updateStage(idx, 'color', e.target.value)}
                      style={{ width: 28, height: 28, borderRadius: '50%', border: 'none', cursor: 'pointer', padding: 0, background: 'none' }} />
                  </div>
                  {/* Name */}
                  <input
                    value={stage.name}
                    onChange={e => updateStage(idx, 'name', e.target.value)}
                    style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 14, fontWeight: 800, background: 'transparent', border: 'none', outline: 'none', color: '#070708', flex: 1, minWidth: 0 }}
                  />
                  {/* Score range */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--gray-4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 2 }}>Mín</div>
                      <input type="number" min="0" max="100" value={stage.scoreMin}
                        onChange={e => updateStage(idx, 'scoreMin', parseInt(e.target.value) || 0)}
                        style={{ width: 60, border: '1px solid rgba(0,0,0,0.15)', borderRadius: 7, padding: '5px 8px', fontSize: 13, fontWeight: 700, textAlign: 'center', outline: 'none', fontFamily: "'Inter',sans-serif" }}
                      />
                    </div>
                    <span style={{ color: 'var(--gray-4)', marginTop: 14 }}>–</span>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--gray-4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 2 }}>Máx</div>
                      <input type="number" min="0" max="100" value={stage.scoreMax}
                        onChange={e => updateStage(idx, 'scoreMax', parseInt(e.target.value) || 0)}
                        style={{ width: 60, border: '1px solid rgba(0,0,0,0.15)', borderRadius: 7, padding: '5px 8px', fontSize: 13, fontWeight: 700, textAlign: 'center', outline: 'none', fontFamily: "'Inter',sans-serif" }}
                      />
                    </div>
                  </div>
                  {/* Reorder buttons */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
                    <button onClick={() => moveStage(idx, -1)} disabled={idx === 0}
                      style={{ background: 'none', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 5, width: 24, height: 22, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: idx === 0 ? 0.3 : 1 }}>
                      <ChevronDown size={12} style={{ transform: 'rotate(180deg)' }} />
                    </button>
                    <button onClick={() => moveStage(idx, 1)} disabled={idx === stages.length - 1}
                      style={{ background: 'none', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 5, width: 24, height: 22, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: idx === stages.length - 1 ? 0.3 : 1 }}>
                      <ChevronDown size={12} />
                    </button>
                  </div>
                  {/* Delete */}
                  {stages.length > 1 && (
                    <button onClick={() => removeStage(idx)}
                      style={{ background: 'rgba(255,59,48,0.07)', border: 'none', borderRadius: 7, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ff3b30', flexShrink: 0 }}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
              {/* Fixed stage */}
              <div className="sa-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(0,200,83,0.04)', border: '1.5px solid rgba(0,200,83,0.25)' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#00c853', flexShrink: 0 }} />
                <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 14, fontWeight: 800, flex: 1 }}>
                  {FIXED_STAGE.name}
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, background: 'rgba(0,200,83,0.12)', color: '#00875a', padding: '3px 9px', borderRadius: 6 }}>
                  <Lock size={10} /> Fija · 98–100
                </span>
              </div>
            </div>
            <button onClick={addStage} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', width: '100%', border: '2px dashed rgba(0,0,0,.1)', borderRadius: 14, background: 'transparent', color: 'var(--gray-4)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: "'Inter',sans-serif", marginTop: 10 }}
              onMouseOver={e => { e.currentTarget.style.borderColor = '#0066ff'; e.currentTarget.style.color = '#0066ff' }}
              onMouseOut={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,.1)'; e.currentTarget.style.color = 'var(--gray-4)' }}>
              <Plus size={16} /> Agregar etapa
            </button>
          </div>
        )
      })()}
      {activeTab === 'agente' && (
        <div>
          <div className="sa-card" style={{ padding: 24, marginBottom: 16 }}>
            <div style={{ fontFamily: "'Plus Jakarta Sans',sans-serif", fontSize: 15, fontWeight: 800, marginBottom: 6 }}>System prompt — Agente Pipeline Flow Hub</div>
            <div style={{ fontSize: 14, color: 'var(--gray-4)', marginBottom: 16 }}>Se aplica a todos los distribuidores. Los cambios aplican a nuevas conversaciones.</div>
            <textarea
              className="sa-form-input"
              rows={10}
              style={{ resize: 'vertical', fontFamily: "'Inter',sans-serif", fontSize: 13, lineHeight: 1.6 }}
              value={config.agentPrompt}
              onChange={e => setConfig(c => ({ ...c, agentPrompt: e.target.value }))}
            />

            {/* Dropzone de conocimiento */}
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-4)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>Material de conocimiento adicional</div>
              {uploadedKnowledgeFile ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'rgba(0,102,255,0.05)', border: '1px solid rgba(0,102,255,0.2)', borderRadius: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(0,102,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    📄
                  </div>
                  <span style={{ fontSize: 13, color: '#3a3a3c', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{uploadedKnowledgeFile}</span>
                  <button onClick={() => setUploadedKnowledgeFile(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ff3b30', padding: 4 }}>
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => knowledgeFileRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); e.currentTarget.style.borderColor = '#0066ff' }}
                  onDragLeave={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,0.12)' }}
                  onDrop={e => {
                    e.preventDefault()
                    e.currentTarget.style.borderColor = 'rgba(0,0,0,0.12)'
                    const file = e.dataTransfer.files[0]
                    if (!file) return
                    const reader = new FileReader()
                    reader.onload = ev => {
                      const text = ev.target.result
                      setConfig(c => ({ ...c, agentPrompt: c.agentPrompt + '\n\n--- MATERIAL DE CONOCIMIENTO ---\n\n' + text }))
                      setUploadedKnowledgeFile(file.name)
                    }
                    reader.readAsText(file)
                  }}
                  style={{ border: '2px dashed rgba(0,0,0,0.12)', borderRadius: 10, padding: '20px 16px', textAlign: 'center', cursor: 'pointer', transition: 'border-color .15s' }}
                >
                  <div style={{ fontSize: 22, marginBottom: 6 }}>📎</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#3a3a3c', marginBottom: 2 }}>Arrastra un archivo o haz clic para seleccionar</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-4)' }}>.txt · .pdf · .md · .docx — Su contenido se append al prompt</div>
                </div>
              )}
              <input ref={knowledgeFileRef} type="file" accept=".txt,.pdf,.md,.docx" className="hidden" style={{ display: 'none' }}
                onChange={e => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = ev => {
                    const text = ev.target.result
                    setConfig(c => ({ ...c, agentPrompt: c.agentPrompt + '\n\n--- MATERIAL DE CONOCIMIENTO ---\n\n' + text }))
                    setUploadedKnowledgeFile(file.name)
                  }
                  reader.readAsText(file)
                  e.target.value = ''
                }}
              />
            </div>

            <div style={{ background: 'rgba(255,149,0,0.05)', border: '1px solid rgba(255,149,0,0.2)', borderRadius: 10, padding: '12px 16px', fontSize: 13, color: '#ff9500', marginTop: 12 }}>
              ⚠️ Este prompt reemplaza el prompt de todos los distribuidores en su pipeline de Flow Hub.
            </div>
          </div>

          <div className="sa-card" style={{ padding: 24 }}>
            <DistribuidorScoringEditor
              signals={config.scoringSignals}
              onChange={next => setConfig(c => ({ ...c, scoringSignals: next }))}
            />
          </div>
        </div>
      )}
    </div>
  )
}

// ─── CHANNELS PANEL ───
const RAILWAY = 'https://flowcrm-production-6d63.up.railway.app'

const PLATFORM_META = {
  facebook:  { label: 'Facebook Messenger', color: '#0084ff', bg: 'rgba(0,132,255,0.1)', icon: '/icons/Facebook Icon.png' },
  instagram: { label: 'Instagram',          color: '#e1306c', bg: 'rgba(225,48,108,0.1)', icon: '/icons/Instagram Icon.png' },
}

function ChannelsPanel({ orgs }) {
  const [secret, setSecret]         = useState('')
  const [orgId, setOrgId]           = useState('')
  const [zAccounts, setZAccounts]   = useState([])
  const [loadingZ, setLoadingZ]     = useState(false)
  const [selectedAcc, setSelectedAcc] = useState(null)
  const [assigning, setAssigning]   = useState(false)

  // Pending connections
  const [pendingConns, setPendingConns] = useState([])
  const [pendingOrgMap, setPendingOrgMap] = useState({}) // accountId → orgId
  const [mappingPending, setMappingPending] = useState(null)

  useEffect(() => {
    const unsub = onSnapshot(collection(db, '_zernio_pending_connections'), snap => {
      setPendingConns(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    })
    return unsub
  }, [])

  const handleMapPending = async (conn) => {
    const targetOrgId = pendingOrgMap[conn.id]
    if (!targetOrgId) return toast.error('Selecciona una org primero')
    setMappingPending(conn.id)
    try {
      // 1. Escribir en _zernio_account_map
      await setDoc(doc(db, '_zernio_account_map', conn.id), {
        orgId: targetOrgId,
        platform: conn.platform || 'whatsapp',
        updatedAt: serverTimestamp(),
      }, { merge: true })
      // 2. Marcar como conectado en la org
      await setDoc(
        doc(db, 'organizations', targetOrgId, 'settings', 'integrations'),
        {
          [conn.platform || 'whatsapp']: {
            accountId: conn.id,
            connected: true,
            username: conn.username || null,
            connectedAt: conn.connectedAt || serverTimestamp(),
          }
        },
        { merge: true }
      )
      // 3. Borrar de pending
      await deleteDoc(doc(db, '_zernio_pending_connections', conn.id))
      toast.success('✅ Conexión mapeada correctamente')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setMappingPending(null)
    }
  }
  const [done, setDone]             = useState(null)

  // Facebook/Instagram map-account state
  const [mapPlatform, setMapPlatform] = useState('facebook')
  const [mapAccountId, setMapAccountId] = useState('')
  const [mapAccounts, setMapAccounts] = useState([])
  const [loadingMap, setLoadingMap] = useState(false)
  const [mapping, setMapping] = useState(false)
  const [mapDone, setMapDone] = useState(null)

  const selectedOrg = orgs.find(o => o.id === orgId)

  const loadZernioAccounts = async () => {
    if (!secret) return toast.error('Ingresa el Admin Secret primero')
    setLoadingZ(true)
    setZAccounts([])
    setSelectedAcc(null)
    setDone(null)
    try {
      const res = await fetch(`${RAILWAY}/admin/zernio-accounts?secret=${encodeURIComponent(secret)}&platform=whatsapp`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error')
      setZAccounts(data.accounts || [])
      if (!data.accounts?.length) toast('No hay números disponibles en Zernio')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoadingZ(false)
    }
  }

  const handleAssign = async () => {
    if (!secret || !orgId || !selectedAcc) return toast.error('Completa todos los campos')
    setAssigning(true)
    setDone(null)
    try {
      const res = await fetch(`${RAILWAY}/admin/assign-number`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret,
          orgId,
          phoneNumber: selectedAcc.label,
          metaPreverifiedId: selectedAcc.id,
          metaPhoneNumberId: selectedAcc.metaPhoneNumberId || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error')
      const connectedMsg = data.connected
        ? `✅ Número ${selectedAcc.label} asignado y conectado automáticamente a ${selectedOrg?.name || orgId}.`
        : `⚠️ Número ${selectedAcc.label} asignado a ${selectedOrg?.name || orgId} pero NO conectado. ${data.warning || ''}`
      setDone({ ok: true, msg: connectedMsg, connected: data.connected, accountId: data.accountId })
      toast.success(data.connected ? 'Número asignado y conectado ✅' : 'Número asignado (sin conectar)')
      setSelectedAcc(null)
      setZAccounts([])
    } catch (err) {
      setDone({ ok: false, msg: err.message })
      toast.error(err.message)
    } finally {
      setAssigning(false)
    }
  }

  const [reconnecting, setReconnecting] = useState(false)
  const [markingConnected, setMarkingConnected] = useState(false)

  const handleMarkConnected = async () => {
    if (!orgId) return toast.error('Selecciona una org primero')
    setMarkingConnected(true)
    setDone(null)
    try {
      await setDoc(
        doc(db, 'organizations', orgId, 'settings', 'integrations'),
        { whatsapp: { connected: true, connectedAt: serverTimestamp() } },
        { merge: true }
      )
      const org = orgs.find(o => o.id === orgId)
      setDone({ ok: true, msg: `✅ WhatsApp marcado como conectado para ${org?.name || orgId}` })
      toast.success('WhatsApp marcado como conectado ✅')
    } catch (err) {
      setDone({ ok: false, msg: err.message })
      toast.error(err.message)
    } finally {
      setMarkingConnected(false)
    }
  }

  const handleReconnect = async () => {
    if (!secret || !orgId) return toast.error('Ingresa Secret y Org')
    setReconnecting(true)
    setDone(null)
    try {
      const res = await fetch(`${RAILWAY}/admin/connect-whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret, orgId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error')
      const selectedOrg = orgs.find(o => o.id === orgId)
      setDone({ ok: true, msg: `✅ WhatsApp conectado para ${selectedOrg?.name || orgId}. accountId: ${data.accountId}`, connected: true })
      toast.success('WhatsApp conectado ✅')
    } catch (err) {
      setDone({ ok: false, msg: err.message })
      toast.error(err.message)
    } finally {
      setReconnecting(false)
    }
  }

  const loadMapAccounts = async () => {
    if (!secret) return toast.error('Ingresa el Admin Secret primero')
    setLoadingMap(true)
    setMapAccounts([])
    setMapAccountId('')
    try {
      const res = await fetch(`${RAILWAY}/admin/zernio-accounts?secret=${encodeURIComponent(secret)}&platform=${mapPlatform}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error')
      setMapAccounts(data.accounts || [])
      if (!data.accounts?.length) toast('No hay cuentas disponibles para este canal')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoadingMap(false)
    }
  }

  const handleMapAccount = async () => {
    if (!secret || !orgId || !mapAccountId) return toast.error('Completa todos los campos')
    setMapping(true)
    setMapDone(null)
    try {
      const res = await fetch(`${RAILWAY}/admin/map-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret, orgId, accountId: mapAccountId, platform: mapPlatform }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error')
      const selectedOrg = orgs.find(o => o.id === orgId)
      setMapDone({ ok: true, msg: `${PLATFORM_META[mapPlatform].label} activado para ${selectedOrg?.name || orgId}` })
      toast.success('Canal registrado correctamente')
      setMapAccountId('')
      setMapAccounts([])
    } catch (err) {
      setMapDone({ ok: false, msg: err.message })
      toast.error(err.message)
    } finally {
      setMapping(false)
    }
  }

  return (
    <div className="sa-content">

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start', maxWidth: 960 }}>

        {/* ── Formulario principal ── */}
        <div className="sa-card">
          <div className="sa-card-header">
            <div className="sa-card-title">📱 Asignar número WhatsApp</div>
          </div>
          <div style={{ padding: '20px 20px 20px' }}>

            {/* Paso 1 — Secret */}
            <div className="sa-form-group">
              <label className="sa-form-label">① Admin Secret</label>
              <input
                className="sa-form-input" type="password"
                placeholder="ADMIN_SECRET de Railway"
                value={secret} onChange={e => { setSecret(e.target.value); setZAccounts([]); setSelectedAcc(null) }}
              />
            </div>

            {/* Paso 2 — Org */}
            <div className="sa-form-group">
              <label className="sa-form-label">② Organización destino</label>
              <select className="sa-form-input sa-form-select" value={orgId} onChange={e => setOrgId(e.target.value)}>
                <option value="">— Selecciona una org —</option>
                {orgs.map(o => <option key={o.id} value={o.id}>{o.name || o.id}</option>)}
              </select>
              {selectedOrg && (
                <span style={{ fontSize: 11, color: '#888', marginTop: 3, display: 'block' }}>ID: {orgId}</span>
              )}
            </div>

            {/* Paso 3 — Cargar números */}
            <div className="sa-form-group">
              <label className="sa-form-label">③ Números disponibles en Zernio</label>
              <button
                className="sa-btn sa-btn-ghost sa-btn-sm"
                onClick={loadZernioAccounts}
                disabled={loadingZ || !secret}
                style={{ marginBottom: 10, width: 'fit-content' }}
              >
                <RefreshCw size={13} style={{ marginRight: 6 }} />
                {loadingZ ? 'Cargando...' : 'Cargar números disponibles'}
              </button>

              {zAccounts.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {zAccounts.map(acc => {
                    const isSelected = selectedAcc?.id === acc.id
                    return (
                      <button key={acc.id} onClick={() => setSelectedAcc(isSelected ? null : acc)} style={{
                        padding: '12px 14px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
                        border: `2px solid ${isSelected ? '#25d366' : 'rgba(0,0,0,0.1)'}`,
                        background: isSelected ? 'rgba(37,211,102,0.07)' : 'white',
                        transition: 'all 0.15s', fontFamily: 'Inter, sans-serif',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      }}>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#070708' }}>{acc.label}</div>
                          <div style={{ fontSize: 11, color: '#888', marginTop: 2, fontFamily: 'monospace' }}>ID: {acc.id}</div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                          {acc.status && (
                            <span style={{
                              fontSize: 10, fontWeight: 700,
                              color: acc.status === 'verified' ? '#1a7f37' : '#666',
                              background: acc.status === 'verified' ? 'rgba(52,199,89,0.1)' : 'rgba(0,0,0,0.05)',
                              padding: '2px 8px', borderRadius: 20,
                            }}>{acc.status}</span>
                          )}
                          {isSelected && <Check size={14} color="#25d366" />}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Paso 4 — Asignar */}
            <button
              className="sa-btn sa-btn-blue"
              onClick={handleAssign}
              disabled={assigning || !secret || !orgId || !selectedAcc}
              style={{ width: '100%', marginTop: 4 }}
            >
              {assigning ? 'Asignando...' : selectedAcc ? `Asignar ${selectedAcc.label} a ${selectedOrg?.name || 'org'}` : 'Asignar número a org'}
            </button>

            <button
              className="sa-btn"
              onClick={handleReconnect}
              disabled={reconnecting || !secret || !orgId}
              style={{ width: '100%', marginTop: 8, background: '#25d366', color: 'white', border: 'none' }}
            >
              {reconnecting ? 'Conectando...' : '🔌 Reconectar WhatsApp (ya asignado)'}
            </button>

            <button
              className="sa-btn"
              onClick={handleMarkConnected}
              disabled={markingConnected || !orgId}
              style={{ width: '100%', marginTop: 8, background: '#6c757d', color: 'white', border: 'none' }}
            >
              {markingConnected ? 'Guardando...' : '✔️ Marcar WhatsApp como Conectado (manual)'}
            </button>

            {done && (
              <div style={{
                marginTop: 14, padding: '12px 14px', borderRadius: 10,
                background: done.ok ? 'rgba(52,199,89,0.08)' : 'rgba(255,59,48,0.08)',
                border: `1px solid ${done.ok ? 'rgba(52,199,89,0.25)' : 'rgba(255,59,48,0.2)'}`,
                fontSize: 13, fontWeight: 600,
                color: done.ok ? '#1a7f37' : '#c0392b',
                display: 'flex', gap: 8, alignItems: 'flex-start',
              }}>
                {done.ok ? <Check size={15} style={{ flexShrink: 0, marginTop: 1 }} /> : <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />}
                {done.msg}
              </div>
            )}
          </div>
        </div>

        {/* ── Panel informativo ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="sa-card">
            <div className="sa-card-header">
              <div className="sa-card-title">¿Cómo funciona?</div>
            </div>
            <div style={{ padding: '20px 20px 8px' }}>
              {[
                { num: '1', text: 'Ingresa el Admin Secret y selecciona la organización del cliente' },
                { num: '2', text: 'Carga los números disponibles del pool de Zernio' },
                { num: '3', text: 'Selecciona el número que quieres asignarle' },
                { num: '4', text: 'Pulsa "Asignar" — el número se asigna y conecta automáticamente vía Zernio' },
                { num: '5', text: 'El cliente ve en Settings el número conectado, listo para usar' },
              ].map(s => (
                <div key={s.num} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 12 }}>
                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: '#0066ff', color: 'white', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{s.num}</div>
                  <div style={{ fontSize: 13, color: '#3a3a3c', lineHeight: 1.5, paddingTop: 3 }}>{s.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="sa-card">
            <div className="sa-card-header">
              <div className="sa-card-title">¿Qué pasa después?</div>
            </div>
            <div style={{ padding: '20px 20px 10px' }}>
              {[
                { icon: '👤', text: 'El cliente ve en Settings: "Número listo: +1xxx · Conectar en 1 clic"' },
                { icon: '✅', text: 'Al conectar, se activa el canal y los webhooks se routean a su Inbox' },
                { icon: '🤖', text: 'Claude puede responder automáticamente desde ese número' },
                { icon: '📵', text: 'Mientras no conecte, el número no está activo en su cuenta' },
              ].map(s => (
                <div key={s.icon} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 10 }}>
                  <span style={{ fontSize: 16, flexShrink: 0 }}>{s.icon}</span>
                  <div style={{ fontSize: 13, color: '#3a3a3c', lineHeight: 1.5 }}>{s.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Facebook / Instagram — map-account después de que el cliente conecta ── */}
        <div className="sa-card" style={{ gridColumn: '1 / -1', maxWidth: 960 }}>
          <div className="sa-card-header">
            <div className="sa-card-title">🔗 Activar Facebook / Instagram (post-conexión)</div>
          </div>
          <div style={{ padding: '20px 20px 20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div>
              <div style={{ fontSize: 12, color: '#8e8e93', marginBottom: 16, lineHeight: 1.5 }}>
                Después de que el cliente conecta Facebook o Instagram desde Settings, usa esto para registrar el canal en Railway y activar el routing de webhooks.
              </div>

              {/* Selector plataforma */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                {Object.entries(PLATFORM_META).map(([key, m]) => (
                  <button key={key} onClick={() => { setMapPlatform(key); setMapAccounts([]); setMapAccountId('') }} style={{
                    flex: 1, padding: '10px 0', borderRadius: 10,
                    border: `2px solid ${mapPlatform === key ? m.color : 'rgba(0,0,0,0.1)'}`,
                    background: mapPlatform === key ? m.bg : 'white',
                    cursor: 'pointer', display: 'flex', flexDirection: 'column',
                    alignItems: 'center', gap: 5, fontFamily: 'Inter, sans-serif',
                  }}>
                    <img src={m.icon} alt={m.label} style={{ width: 24, height: 24, objectFit: 'contain' }} />
                    <span style={{ fontSize: 11, fontWeight: 700, color: mapPlatform === key ? m.color : '#666' }}>{m.label.split(' ')[0]}</span>
                  </button>
                ))}
              </div>

              <div className="sa-form-group">
                <label className="sa-form-label">Cuenta conectada</label>
                <button className="sa-btn sa-btn-ghost sa-btn-sm" onClick={loadMapAccounts} disabled={loadingMap || !secret} style={{ marginBottom: 8, width: 'fit-content' }}>
                  <RefreshCw size={13} style={{ marginRight: 6 }} />
                  {loadingMap ? 'Cargando...' : 'Cargar cuentas desde Zernio'}
                </button>
                {mapAccounts.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
                    {mapAccounts.map(acc => {
                      const m = PLATFORM_META[mapPlatform]
                      const isSel = mapAccountId === acc.id
                      return (
                        <button key={acc.id} onClick={() => setMapAccountId(isSel ? '' : acc.id)} style={{
                          padding: '10px 14px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
                          border: `2px solid ${isSel ? m.color : 'rgba(0,0,0,0.1)'}`,
                          background: isSel ? m.bg : 'white',
                          fontFamily: 'Inter, sans-serif',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700 }}>{acc.label}</div>
                            <div style={{ fontSize: 11, color: '#888', fontFamily: 'monospace' }}>{acc.id}</div>
                          </div>
                          {isSel && <Check size={14} color={m.color} />}
                        </button>
                      )
                    })}
                  </div>
                )}
                <input className="sa-form-input" placeholder="O pega el Account ID manualmente" value={mapAccountId} onChange={e => setMapAccountId(e.target.value)} style={{ fontFamily: 'monospace', fontSize: 12 }} />
              </div>

              <button
                className="sa-btn sa-btn-blue"
                onClick={handleMapAccount}
                disabled={mapping || !secret || !orgId || !mapAccountId}
                style={{ width: '100%' }}
              >
                {mapping ? 'Activando...' : `Activar ${PLATFORM_META[mapPlatform].label}`}
              </button>

              {mapDone && (
                <div style={{
                  marginTop: 12, padding: '11px 14px', borderRadius: 10,
                  background: mapDone.ok ? 'rgba(52,199,89,0.08)' : 'rgba(255,59,48,0.08)',
                  border: `1px solid ${mapDone.ok ? 'rgba(52,199,89,0.25)' : 'rgba(255,59,48,0.2)'}`,
                  fontSize: 13, fontWeight: 600,
                  color: mapDone.ok ? '#1a7f37' : '#c0392b',
                  display: 'flex', gap: 8, alignItems: 'center',
                }}>
                  {mapDone.ok ? <Check size={15} /> : <AlertCircle size={15} />}
                  {mapDone.msg}
                </div>
              )}
            </div>

            <div style={{ fontSize: 13, color: '#3a3a3c', lineHeight: 1.8 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>Flujo correcto:</div>
              {[
                '① El cliente conecta Facebook/Instagram desde Settings (OAuth)',
                '② Vuelves aquí, seleccionas la org y plataforma',
                '③ Cargas las cuentas y seleccionas la que acaba de conectar',
                '④ Pulsas "Activar" — Railway mapea el accountId a la org',
                '⑤ Los webhooks ya se routean al Inbox del cliente',
              ].map((t, i) => <div key={i} style={{ marginBottom: 6 }}>{t}</div>)}
            </div>
          </div>
        </div>

        {/* ── Conexiones pendientes (account.connected sin org mapeada) ── */}
        {pendingConns.length > 0 && (
          <div className="sa-card" style={{ gridColumn: '1 / -1', maxWidth: 960 }}>
            <div className="sa-card-header">
              <div className="sa-card-title">⚠️ Conexiones pendientes de Zernio ({pendingConns.length})</div>
            </div>
            <div style={{ padding: '12px 20px 20px' }}>
              <div style={{ fontSize: 12, color: '#8e8e93', marginBottom: 14, lineHeight: 1.5 }}>
                Estos accounts se conectaron en Zernio pero no se pudo identificar la org automáticamente.
                Asígnales una org para activar el routing de mensajes.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {pendingConns.map(conn => (
                  <div key={conn.id} style={{
                    padding: '14px 16px', borderRadius: 12,
                    border: '1.5px solid rgba(255,149,0,0.3)',
                    background: 'rgba(255,149,0,0.04)',
                    display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                  }}>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#070708' }}>
                        {conn.displayName || conn.username || conn.id}
                      </div>
                      <div style={{ fontSize: 11, color: '#8e8e93', fontFamily: 'monospace', marginTop: 2 }}>
                        ID: {conn.id}
                      </div>
                      <div style={{ fontSize: 11, color: '#8e8e93', marginTop: 1 }}>
                        Plataforma: {conn.platform || 'whatsapp'} · profileId: {conn.profileId || '—'}
                      </div>
                    </div>
                    <select
                      className="sa-form-input"
                      style={{ minWidth: 200, maxWidth: 260, fontSize: 12 }}
                      value={pendingOrgMap[conn.id] || ''}
                      onChange={e => setPendingOrgMap(prev => ({ ...prev, [conn.id]: e.target.value }))}
                    >
                      <option value="">— Seleccionar org —</option>
                      {orgs.map(o => (
                        <option key={o.id} value={o.id}>{o.name || o.id}</option>
                      ))}
                    </select>
                    <button
                      className="sa-btn sa-btn-blue"
                      onClick={() => handleMapPending(conn)}
                      disabled={mappingPending === conn.id || !pendingOrgMap[conn.id]}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      {mappingPending === conn.id ? 'Mapeando...' : '✅ Mapear y activar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

// ─── FEATURE FLAGS ───
function FeatureFlags() {
  const FLAGS = [
    { id: 'landing', label: 'Páginas de aterrizaje', description: 'Sección "Páginas" en el sidebar (Landing Pages)', icon: <Globe size={16} /> },
    { id: 'referrals', label: 'Referidos', description: 'Sección "Referidos" en el sidebar', icon: <Gift size={16} /> },
    { id: 'import', label: 'Importar', description: 'Sección "Importar" en el sidebar', icon: <Download size={16} /> },
    { id: 'followup', label: 'Follow-up automático', description: 'Sección de follow-up en la configuración del Agente IA (módulo de pago)', icon: <Zap size={16} /> },
    { id: 'clear_leads', label: 'Limpiar leads', description: 'Botón "Limpiar leads" en Contactos — borra TODOS los leads de la org. Mantén desactivado en producción.', icon: <Trash2 size={16} /> },
  ]

  const [flags, setFlags] = useState({})
  const [saving, setSaving] = useState(null)

  useEffect(() => {
    const unsub = onSnapshot(doc(db, '_global_config', 'feature_flags'), snap => {
      if (snap.exists()) setFlags(snap.data())
      else setFlags({})
    })
    return unsub
  }, [])

  const toggle = async (id) => {
    const newVal = flags[id] === false ? true : false
    setSaving(id)
    try {
      await setDoc(doc(db, '_global_config', 'feature_flags'), { [id]: newVal }, { merge: true })
      toast.success(newVal ? `"${id}" activado` : `"${id}" desactivado`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(null)
    }
  }

  const isOn = (id) => flags[id] !== false

  return (
    <div style={{ maxWidth: 600 }}>
      <div className="sa-card">
        <div className="sa-card-header">
          <div className="sa-card-title">🚩 Feature Flags — Visibilidad del sidebar</div>
        </div>
        <div style={{ padding: '8px 20px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13, color: '#8e8e93', marginBottom: 8 }}>
            Activa o desactiva secciones del sidebar para <strong>todos los usuarios</strong> en tiempo real.
            Si está desactivado, el ítem no aparece en la navegación.
          </div>
          {FLAGS.map(f => {
            const on = isOn(f.id)
            return (
              <div key={f.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '14px 16px', borderRadius: 12,
                border: `1.5px solid ${on ? 'rgba(52,199,89,0.3)' : 'rgba(0,0,0,0.1)'}`,
                background: on ? 'rgba(52,199,89,0.04)' : 'rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: 10,
                    background: on ? 'rgba(52,199,89,0.12)' : 'rgba(0,0,0,0.06)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: on ? '#1a7f37' : '#8e8e93',
                  }}>{f.icon}</div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#070708' }}>{f.label}</div>
                    <div style={{ fontSize: 12, color: '#8e8e93', marginTop: 1 }}>{f.description}</div>
                  </div>
                </div>
                <button
                  onClick={() => toggle(f.id)}
                  disabled={saving === f.id}
                  style={{
                    width: 50, height: 28, borderRadius: 14, border: 'none', cursor: 'pointer',
                    background: on ? '#34c759' : '#d1d1d6',
                    position: 'relative', transition: 'background 0.2s',
                    flexShrink: 0,
                  }}
                >
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%', background: 'white',
                    position: 'absolute', top: 3,
                    left: on ? 25 : 3,
                    transition: 'left 0.2s',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
                  }} />
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── BILLING PANEL ───
const BILLING_STATUS_CFG = {
  paid:       { label: 'Al corriente',    color: '#34d399', bg: 'rgba(52,211,153,0.12)',  border: 'rgba(52,211,153,0.25)' },
  active:     { label: 'Activo',          color: '#34d399', bg: 'rgba(52,211,153,0.12)',  border: 'rgba(52,211,153,0.25)' },
  past_due:   { label: 'Vencido',         color: '#fb923c', bg: 'rgba(251,146,60,0.12)',  border: 'rgba(251,146,60,0.25)' },
  cancelled:  { label: 'Cancelado',       color: '#f87171', bg: 'rgba(248,113,113,0.12)', border: 'rgba(248,113,113,0.25)' },
  trialing:   { label: 'Trial',           color: '#60a5fa', bg: 'rgba(96,165,250,0.12)',  border: 'rgba(96,165,250,0.25)' },
  incomplete: { label: 'Incompleto',      color: '#fb923c', bg: 'rgba(251,146,60,0.12)',  border: 'rgba(251,146,60,0.25)' },
  none:       { label: 'Sin suscripción', color: '#94a3b8', bg: 'rgba(148,163,184,0.1)',  border: 'rgba(148,163,184,0.2)' },
}

function BillingPanel({ orgs }) {
  const [plans, setPlans] = useState([])
  const [selected, setSelected] = useState(null)
  const [receipts, setReceipts] = useState([])
  const [loadingReceipts, setLoadingReceipts] = useState(false)
  const [showSetupModal, setShowSetupModal] = useState(false)
  const [showManualModal, setShowManualModal] = useState(false)
  const [setupForm, setSetupForm] = useState({ stripePriceId: '', billingCycle: 'monthly', ownerEmail: '', currency: 'MXN' })
  const [manualForm, setManualForm] = useState({ amount: '', currency: 'USD', note: '' })
  const [saving, setSaving] = useState(false)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  // Leads del mes — cache por orgId
  const [leadsCounts, setLeadsCounts] = useState({})   // { [orgId]: { leadsCount, totalMessages, lastUpdated } | 'loading' | 'error' }
  // Mercado Pago
  const [setupProvider, setSetupProvider] = useState('stripe')  // 'stripe' | 'mercadopago'
  const [mpMode, setMpMode] = useState('test')                  // 'test' | 'prod'
  const [mpPlanId, setMpPlanId] = useState('')
  const [mpLoading, setMpLoading] = useState(false)

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'plans'), snap => {
      setPlans(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.status === 'active'))
    })
    return unsub
  }, [])

  const fetchLeadsCount = async (orgId, force = false) => {
    if (!force && leadsCounts[orgId] && leadsCounts[orgId] !== 'error') return  // ya cacheado
    setLeadsCounts(prev => ({ ...prev, [orgId]: 'loading' }))
    try {
      const res = await fetch('/.netlify/functions/get-monthly-leads-count', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setLeadsCounts(prev => ({ ...prev, [orgId]: data }))
    } catch {
      setLeadsCounts(prev => ({ ...prev, [orgId]: 'error' }))
    }
  }

  // Auto-fetch cuando se selecciona una org
  useEffect(() => {
    if (selected?.id) fetchLeadsCount(selected.id)
  }, [selected?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadReceipts = async (org) => {
    setReceipts([])
    setLoadingReceipts(true)
    try {
      // Leer org fresca de Firestore para tener datos actualizados
      const { getDoc, doc: fsDoc } = await import('firebase/firestore')
      const freshSnap = await getDoc(fsDoc(db, 'organizations', org.id))
      if (freshSnap.exists()) setSelected({ id: freshSnap.id, ...freshSnap.data() })
      else setSelected(org)

      const res = await fetch('/.netlify/functions/stripe-billing-action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_receipts', orgId: org.id }),
      })
      const data = await res.json()
      setReceipts(data.receipts || [])
    } catch { toast.error('Error cargando recibos') }
    setLoadingReceipts(false)
  }

  const syncStatus = async (org) => {
    try {
      const res = await fetch('/.netlify/functions/stripe-billing-action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync', orgId: org.id }),
      })
      const data = await res.json()
      toast.success(`Estado sincronizado: ${data.status}`)
      // Recargar org seleccionada y recibos para reflejar cambios
      await loadReceipts(org)
    } catch { toast.error('Error al sincronizar') }
  }

  const cancelSub = async (org) => {
    if (!confirm(`¿Cancelar la suscripción de ${org.name}?`)) return
    setSaving(true)
    try {
      await fetch('/.netlify/functions/stripe-billing-action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', orgId: org.id }),
      })
      toast.success('Suscripción cancelada')
    } catch { toast.error('Error al cancelar') }
    setSaving(false)
  }

  const createSubscription = async () => {
    if (!setupForm.ownerEmail) return toast.error('Email requerido')
    setSaving(true)
    try {
      const res = await fetch('/.netlify/functions/stripe-create-customer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: selected.id, orgName: selected.name, ownerEmail: setupForm.ownerEmail, stripePriceId: setupForm.stripePriceId, billingCycle: setupForm.billingCycle, currency: setupForm.currency }),
      })
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      toast.success('Suscripción creada ✓')
      setShowSetupModal(false)
    } catch (err) { toast.error(err.message) }
    setSaving(false)
  }

  const generateCheckoutLink = async () => {
    if (!selected) return
    if (!setupForm.ownerEmail) return toast.error('Email requerido')
    setCheckoutLoading(true)
    try {
      // El Price ID va vacío a propósito cuando se usa el del plan; la moneda
      // y el ciclo son los que deciden cuál de los cuatro toca.
      const res = await fetch('/.netlify/functions/stripe-create-checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: selected.id, orgName: selected.name, ownerEmail: setupForm.ownerEmail,
          stripePriceId: setupForm.stripePriceId, currency: setupForm.currency, billingCycle: setupForm.billingCycle,
        }),
      })
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      // Se copia igual por comodidad, pero ya no es la única copia: queda
      // guardado y visible en la ficha de la organización.
      await navigator.clipboard.writeText(data.url).catch(() => {})
      toast.success('Enlace listo y copiado — también queda guardado en la ficha')
      setShowSetupModal(false)
      await loadReceipts(selected)
    } catch (err) { toast.error(err.message) }
    setCheckoutLoading(false)
  }

  const createMpSubscription = async () => {
    if (!mpPlanId) return toast.error('Selecciona un plan con precio MXN')
    if (!setupForm.ownerEmail) return toast.error('Email del cliente requerido')
    setMpLoading(true)
    try {
      const res = await fetch('/.netlify/functions/mercadopago-create-subscription', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: selected.id,
          orgName: selected.name,
          ownerEmail: setupForm.ownerEmail,
          planId: mpPlanId,
          mode: mpMode,
        }),
      })
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      await navigator.clipboard.writeText(data.initPoint)
      toast.success('¡Link de Mercado Pago copiado! Envíaselo al cliente.')
      setShowSetupModal(false)
    } catch (err) { toast.error(err.message) }
    setMpLoading(false)
  }

  const saveManualPayment = async () => {    if (!manualForm.amount || isNaN(parseFloat(manualForm.amount))) return toast.error('Ingresa un monto válido')
    setSaving(true)
    try {
      await fetch('/.netlify/functions/stripe-billing-action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'manual_payment', orgId: selected.id, amount: parseFloat(manualForm.amount), currency: manualForm.currency, note: manualForm.note }),
      })
      toast.success('Pago registrado ✓')
      setShowManualModal(false)
      await loadReceipts(selected)
    } catch { toast.error('Error al registrar pago') }
    setSaving(false)
  }

  const filteredOrgs = orgs.filter(o => {
    const matchSearch = !search || o.name?.toLowerCase().includes(search.toLowerCase()) || o.ownerEmail?.toLowerCase().includes(search.toLowerCase())
    const status = o.billingStatus || o.stripeSubscriptionStatus || 'none'
    const matchStatus = filterStatus === 'all' || status === filterStatus
    return matchSearch && matchStatus
  })

  const totalActive = orgs.filter(o => ['paid', 'active'].includes(o.billingStatus || o.stripeSubscriptionStatus)).length
  const totalPastDue = orgs.filter(o => o.billingStatus === 'past_due' || o.stripeSubscriptionStatus === 'past_due').length
  const totalNoSub = orgs.filter(o => !o.stripeSubscriptionId && !o.billingStatus).length
  const mrrApprox = orgs.reduce((acc, o) => {
    const plan = plans.find(p => p.id === o.planId)
    if (['paid', 'active'].includes(o.billingStatus || o.stripeSubscriptionStatus) && plan?.monthlyUSD) return acc + plan.monthlyUSD
    return acc
  }, 0)

  const fmt = (d) => {
    if (!d) return '—'
    try { return new Date(d).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) }
    catch { return d }
  }

  const StatusBadge = ({ status }) => {
    const cfg = BILLING_STATUS_CFG[status] || BILLING_STATUS_CFG.none
    return (
      <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999,
        background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}`, letterSpacing: '.01em', whiteSpace: 'nowrap' }}>
        {cfg.label}
      </span>
    )
  }

  const BtnAction = ({ onClick, disabled, icon, children, variant = 'ghost' }) => {
    const styles = {
      ghost:   { background: 'rgba(255,255,255,0.05)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.1)' },
      primary: { background: 'linear-gradient(135deg,#1aab99,#3533cd)', color: '#fff', border: 'none' },
      danger:  { background: 'rgba(248,113,113,0.1)', color: '#f87171', border: '1px solid rgba(248,113,113,0.25)' },
    }
    return (
      <button onClick={onClick} disabled={disabled}
        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 13px', borderRadius: 8,
          fontSize: 12, fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
          transition: 'all .15s', ...styles[variant] }}>
        {icon}{children}
      </button>
    )
  }

  const selectedStatus = selected ? (selected.billingStatus || selected.stripeSubscriptionStatus || 'none') : 'none'
  const selectedCfg = BILLING_STATUS_CFG[selectedStatus] || BILLING_STATUS_CFG.none
  const selectedPlan = selected ? plans.find(p => p.id === selected.planId) : null

  // ── Leads del mes ──────────────────────────────────────────────────────────
  const leadsData    = selected ? leadsCounts[selected.id] : undefined
  const leadsLoading = leadsData === 'loading'
  const leadsError   = leadsData === 'error'
  const leadsObj     = (leadsData && leadsData !== 'loading' && leadsData !== 'error') ? leadsData : null
  const pct          = leadsObj?.pct ?? null      // null si el plan no tiene leadsIncluidos
  const overLimit    = pct !== null && pct >= 100
  const nearLimit    = pct !== null && pct >= 80 && pct < 100

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', background: '#0d0d10' }}>

      {/* ── LEFT COLUMN ── */}
      <div style={{ width: 320, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* MRR Summary */}
        <div style={{ padding: '18px 16px 14px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 12 }}>Vista general</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { label: 'MRR estimado', value: `$${mrrApprox.toLocaleString()}`, sub: 'USD / mes', accent: '#1aab99' },
              { label: 'Activos',       value: totalActive,    sub: 'organizaciones', accent: '#34d399' },
              { label: 'Vencidos',      value: totalPastDue,   sub: 'requieren atención', accent: '#fb923c' },
              { label: 'Sin plan',      value: totalNoSub,     sub: 'sin suscripción', accent: '#64748b' },
            ].map(s => (
              <div key={s.label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 10, padding: '11px 13px' }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: s.accent, fontFamily: "'Plus Jakarta Sans',sans-serif", lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: 10, color: '#64748b', marginTop: 4, fontWeight: 500 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Search + filter */}
        <div style={{ padding: '10px 12px 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ position: 'relative' }}>
            <Search size={12} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#475569' }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar organización…"
              style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 8,
                color: '#e2e8f0', fontSize: 12, padding: '7px 10px 7px 28px', outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'Todos' },
              { id: 'paid', label: 'Al corriente' },
              { id: 'past_due', label: 'Vencidos' },
              { id: 'cancelled', label: 'Cancelados' },
              { id: 'none', label: 'Sin plan' },
            ].map(s => (
              <button key={s.id} onClick={() => setFilterStatus(s.id)}
                style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, cursor: 'pointer', transition: 'all .15s',
                  background: filterStatus === s.id ? 'linear-gradient(135deg,#1aab99,#3533cd)' : 'rgba(255,255,255,0.05)',
                  color: filterStatus === s.id ? '#fff' : '#94a3b8',
                  border: filterStatus === s.id ? 'none' : '1px solid rgba(255,255,255,0.08)' }}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Org list */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filteredOrgs.length === 0 && (
            <div style={{ padding: 32, textAlign: 'center', color: '#475569', fontSize: 13 }}>Sin resultados</div>
          )}
          {filteredOrgs.map(org => {
            const status = org.billingStatus || org.stripeSubscriptionStatus || 'none'
            const cfg = BILLING_STATUS_CFG[status] || BILLING_STATUS_CFG.none
            const plan = plans.find(p => p.id === org.planId)
            const isActive = selected?.id === org.id
            return (
              <div key={org.id} onClick={() => loadReceipts(org)}
                style={{ padding: '12px 14px', borderBottom: '1px solid rgba(255,255,255,0.05)', cursor: 'pointer',
                  background: isActive ? 'rgba(26,171,153,0.07)' : 'transparent',
                  borderLeft: `3px solid ${isActive ? '#1aab99' : 'transparent'}`,
                  transition: 'background .15s' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#f1f5f9', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {org.name}
                  </div>
                  <StatusBadge status={status} />
                </div>
                <div style={{ fontSize: 11, color: '#64748b', display: 'flex', gap: 10 }}>
                  <span style={{ color: '#94a3b8' }}>{plan?.name || 'Sin plan'} · ${plan?.monthlyUSD || '?'}/mo</span>
                  {org.nextBillingDate && <span>📅 {fmt(org.nextBillingDate)}</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── RIGHT DETAIL ── */}
      <div style={{ flex: 1, overflow: 'auto', background: '#0a0a0d' }}>
        {!selected ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: '#334155' }}>
            <CreditCard size={48} strokeWidth={1} />
            <div style={{ fontSize: 15, fontWeight: 700, color: '#475569' }}>Selecciona una organización</div>
            <div style={{ fontSize: 13, color: '#334155' }}>para gestionar su suscripción e historial de pagos</div>
          </div>
        ) : (
          <div style={{ padding: '28px 32px', maxWidth: 860 }}>

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 28 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 22, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", color: '#f8fafc' }}>{selected.name}</div>
                  <StatusBadge status={selectedStatus} />
                </div>
                <div style={{ fontSize: 13, color: '#64748b' }}>{selected.ownerEmail}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
                <BtnAction onClick={() => syncStatus(selected)} icon={<RefreshCw size={13} />}>Sincronizar</BtnAction>
                <BtnAction onClick={() => { setManualForm({ amount: '', currency: 'USD', note: '' }); setShowManualModal(true) }} icon={<Plus size={13} />}>Pago manual</BtnAction>
                <BtnAction variant="primary" onClick={() => { setSetupForm({ stripePriceId: '', billingCycle: 'monthly', ownerEmail: selected.ownerEmail || '', currency: selected.currency || 'MXN' }); setSetupProvider('stripe'); setMpPlanId(''); setShowSetupModal(true) }} icon={<CreditCard size={13} />}>
                  {selected.stripeSubscriptionId ? 'Cambiar plan' : 'Crear suscripción'}
                </BtnAction>
                {selected.stripeSubscriptionId && (
                  <BtnAction variant="danger" onClick={() => cancelSub(selected)} disabled={saving} icon={<X size={13} />}>Cancelar</BtnAction>
                )}
              </div>
            </div>

            {/* Info cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 32 }}>
              {[
                {
                  label: 'Estado de pago',
                  value: selectedCfg.label,
                  valueColor: selectedCfg.color,
                  icon: <CreditCard size={16} style={{ color: selectedCfg.color }} />,
                },
                {
                  label: 'Plan activo',
                  value: selectedPlan?.name || '—',
                  // En la moneda en que paga este cliente, no siempre en dólares.
                  sub: selectedPlan
                    ? ((selected.currency || '').toUpperCase() === 'MXN' && selectedPlan.monthlyMXN > 0
                        ? `$${selectedPlan.monthlyMXN.toLocaleString('es-MX')} MXN / mes`
                        : `$${selectedPlan.monthlyUSD} USD / mes`)
                    : null,
                  valueColor: '#60a5fa',
                  icon: <Package size={16} style={{ color: '#60a5fa' }} />,
                },
                {
                  label: 'Ciclo de cobro',
                  value: selected.billingCycle === 'annual' ? 'Anual' : selected.billingCycle === 'monthly' ? 'Mensual' : '—',
                  valueColor: '#e2e8f0',
                  icon: <Calendar size={16} style={{ color: '#94a3b8' }} />,
                },
                {
                  label: 'Próximo cobro',
                  value: fmt(selected.nextBillingDate),
                  valueColor: selected.nextBillingDate ? '#fb923c' : '#475569',
                  icon: <Hourglass size={16} style={{ color: '#fb923c' }} />,
                },
                {
                  label: 'Último pago',
                  value: fmt(selected.lastPaymentDate),
                  valueColor: '#e2e8f0',
                  icon: <Check size={16} style={{ color: '#34d399' }} />,
                },
                {
                  label: 'Customer ID',
                  value: selected.stripeCustomerId ? selected.stripeCustomerId.slice(0, 20) + '…' : 'Sin vincular',
                  valueColor: selected.stripeCustomerId ? '#1aab99' : '#475569',
                  icon: <Key size={16} style={{ color: '#1aab99' }} />,
                  link: selected.stripeCustomerId ? `https://dashboard.stripe.com/customers/${selected.stripeCustomerId}` : null,
                },
              ].map(c => (
                <div key={c.label} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
                    {c.icon}
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '.06em' }}>{c.label}</span>
                  </div>
                  {c.link ? (
                    <a href={c.link} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 700, color: c.valueColor, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
                      {c.value} <ExternalLink size={11} />
                    </a>
                  ) : (
                    <div style={{ fontSize: 14, fontWeight: 700, color: c.valueColor }}>{c.value}</div>
                  )}
                  {c.sub && <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{c.sub}</div>}
                </div>
              ))}

                {/* ── Tarjeta: enlace de pago pendiente ──
                    Antes el enlace solo se copiaba al portapapeles y la
                    ventana se cerraba: copiabas cualquier otra cosa y lo
                    perdías sin forma de recuperarlo. Ahora queda aquí. */}
                {selected.stripeCheckoutUrl && !selected.stripeSubscriptionId && (
                  <div style={{ gridColumn: '1 / -1', background: 'rgba(26,171,153,0.07)', border: '1px solid rgba(26,171,153,0.3)', borderRadius: 12, padding: '14px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
                      <Link size={16} style={{ color: '#1aab99' }} />
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                        Enlace de pago · mándaselo al cliente
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input readOnly value={selected.stripeCheckoutUrl}
                        onFocus={e => e.target.select()}
                        style={{ flex: 1, background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#cbd5e1', fontSize: 12, padding: '8px 10px', fontFamily: 'monospace' }} />
                      <button onClick={() => { navigator.clipboard.writeText(selected.stripeCheckoutUrl); toast.success('Copiado') }}
                        style={{ background: 'linear-gradient(135deg,#1aab99,#3533cd)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 12, fontWeight: 700, padding: '9px 14px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        Copiar
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: '#475569', marginTop: 6 }}>
                      {(() => {
                        // Stripe les pone 24 horas. Mejor decirlo que mandar
                        // un enlace muerto y que el cliente vea un error.
                        const horas = selected.stripeCheckoutCreatedAt
                          ? Math.floor((Date.now() - new Date(selected.stripeCheckoutCreatedAt)) / 3600000)
                          : null
                        if (horas === null) return 'Caduca a las 24 horas de generado.'
                        if (horas >= 24) return '⚠️ Caducado — genera uno nuevo.'
                        return `Generado hace ${horas === 0 ? 'menos de una hora' : `${horas} h`} · caduca a las 24 h.`
                      })()}
                    </div>
                  </div>
                )}

                {/* ── Tarjeta: Leads del mes ── */}
                <div style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${overLimit ? 'rgba(239,68,68,0.4)' : nearLimit ? 'rgba(249,115,22,0.4)' : 'rgba(255,255,255,0.08)'}`, borderRadius: 12, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Users size={16} style={{ color: overLimit ? '#ef4444' : nearLimit ? '#f97316' : '#a78bfa' }} />
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                        {leadsObj?.periodo?.porCiclo ? 'Leads del ciclo' : 'Leads del mes'}
                      </span>
                    </div>
                    <button onClick={() => fetchLeadsCount(selected.id, true)} disabled={leadsLoading} title="Refrescar"
                      style={{ background: 'none', border: 'none', cursor: leadsLoading ? 'not-allowed' : 'pointer', color: '#475569', padding: 2, display: 'flex', opacity: leadsLoading ? 0.4 : 1 }}>
                      <RefreshCw size={11} />
                    </button>
                  </div>

                  {leadsLoading && <div style={{ fontSize: 13, color: '#475569' }}>Cargando…</div>}
                  {leadsError   && <div style={{ fontSize: 14, fontWeight: 700, color: '#475569' }}>—</div>}
                  {leadsObj && (
                    <>
                      <div style={{ fontSize: 22, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", color: overLimit ? '#ef4444' : nearLimit ? '#f97316' : '#a78bfa', lineHeight: 1 }}>
                        {leadsObj.leadsIncluidos !== null
                          ? `${leadsObj.leadsCount.toLocaleString()} / ${leadsObj.leadsIncluidos.toLocaleString()}`
                          : leadsObj.leadsCount.toLocaleString()}
                      </div>
                      {pct !== null && (
                        <div style={{ fontSize: 11, color: overLimit ? '#ef4444' : nearLimit ? '#f97316' : '#64748b', marginTop: 4, fontWeight: overLimit || nearLimit ? 700 : 400 }}>
                          {overLimit ? '⚠️ Límite alcanzado' : nearLimit ? `⚠️ ${pct}% del límite` : `${pct}% del límite`}
                        </div>
                      )}
                      {/* El periodo contado, para comparar con la factura sin
                          adivinar de cuándo es el número. */}
                      {leadsObj.periodo?.desde && (
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
                          {fmt(leadsObj.periodo.desde)} → {fmt(leadsObj.periodo.hasta)}
                        </div>
                      )}
                      {typeof leadsObj.prevLeadsCount === 'number' && (
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ color: '#475569' }}>{leadsObj.periodo?.porCiclo ? 'Ciclo anterior:' : 'Mes anterior:'}</span>
                          <span style={{ fontWeight: 600, color: '#94a3b8' }}>{leadsObj.prevLeadsCount.toLocaleString()}</span>
                        </div>
                      )}
                      {(() => {
                        // El último excedente cobrado, tal como quedó en la factura.
                        const cobros = Object.entries(selected.excedenteCobrado || {}).sort(([a], [b]) => b.localeCompare(a))
                        const ultimo = cobros[0]?.[1]
                        if (!ultimo) return null
                        return (
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                            Último excedente cobrado:{' '}
                            <span style={{ fontWeight: 600, color: '#94a3b8' }}>
                              {ultimo.leads} leads · ${(ultimo.leads * ultimo.porLead).toLocaleString('es-MX')} {ultimo.moneda}
                            </span>
                          </div>
                        )
                      })()}
                    </>
                  )}
                </div>
            </div>

            {/* Receipts */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ fontSize: 14, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", color: '#f1f5f9' }}>
                Historial de pagos
              </div>
              {receipts.length > 0 && <span style={{ fontSize: 12, color: '#64748b' }}>{receipts.length} registros</span>}
            </div>

            {loadingReceipts ? (
              <div style={{ padding: '24px 0', textAlign: 'center', color: '#475569', fontSize: 13 }}>Cargando recibos…</div>
            ) : receipts.length === 0 ? (
              <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: '40px 24px', textAlign: 'center' }}>
                <FileText size={32} style={{ color: '#1e293b', marginBottom: 10 }} />
                <div style={{ fontSize: 14, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Sin pagos registrados</div>
                <div style={{ fontSize: 12, color: '#334155' }}>Los pagos procesados por Stripe aparecerán aquí automáticamente</div>
              </div>
            ) : (
              <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                      {['Fecha', 'Monto', 'Descripción', 'Tipo', ''].map(h => (
                        <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '.06em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((r, i) => (
                      <tr key={r.id} style={{ borderBottom: i < receipts.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}>
                        <td style={{ padding: '12px 16px', fontSize: 12, color: '#94a3b8', whiteSpace: 'nowrap' }}>{fmt(r.createdAt)}</td>
                        <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: 14, color: '#34d399', fontFamily: "'Plus Jakarta Sans',sans-serif", whiteSpace: 'nowrap' }}>
                          ${r.amountPaid?.toLocaleString()} <span style={{ fontSize: 11, fontWeight: 500, color: '#64748b' }}>{r.currency}</span>
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 12, color: '#64748b', maxWidth: 220 }}>
                          {r.periodStart ? `${fmt(r.periodStart)} → ${fmt(r.periodEnd)}` : r.note || '—'}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999,
                            background: r.manual ? 'rgba(251,146,60,0.12)' : 'rgba(96,165,250,0.12)',
                            color: r.manual ? '#fb923c' : '#60a5fa',
                            border: `1px solid ${r.manual ? 'rgba(251,146,60,0.25)' : 'rgba(96,165,250,0.25)'}` }}>
                            {r.manual ? 'Manual' : 'Stripe'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {r.pdfUrl && (
                            <a href={r.pdfUrl} target="_blank" rel="noreferrer"
                              style={{ fontSize: 12, color: '#1aab99', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                              <Download size={12} /> PDF
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── MODAL: Crear suscripción ── */}
      {showSetupModal && selected && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ width: '100%', maxWidth: 460, background: '#13131a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16, padding: 28, position: 'relative', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <button onClick={() => setShowSetupModal(false)} style={{ position: 'absolute', top: 14, right: 14, background: 'rgba(255,255,255,0.06)', border: 'none', borderRadius: 8, cursor: 'pointer', color: '#94a3b8', padding: 6, display: 'flex' }}><X size={16} /></button>
            <div style={{ fontSize: 17, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", color: '#f8fafc', marginBottom: 4 }}>
              {selected.stripeSubscriptionId ? 'Cambiar suscripción' : 'Crear suscripción'}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>{selected.name}</div>

            {/* Selector de proveedor */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 20, background: 'rgba(255,255,255,0.04)', borderRadius: 10, padding: 4 }}>
              {[{ id: 'stripe', label: 'Stripe (USD)' }, { id: 'mercadopago', label: 'Mercado Pago (MXN)' }].map(p => (
                <button key={p.id} onClick={() => setSetupProvider(p.id)}
                  style={{ flex: 1, padding: '7px 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer', transition: 'all .15s',
                    background: setupProvider === p.id ? 'linear-gradient(135deg,#1aab99,#3533cd)' : 'transparent',
                    color: setupProvider === p.id ? '#fff' : '#64748b' }}>
                  {p.label}
                </button>
              ))}
            </div>

            {/* ── STRIPE ── */}
            {setupProvider === 'stripe' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Stripe amarra al cliente a una moneda en cuanto tiene
                    suscripción activa: cambiarla después obliga a cancelar y
                    volver a suscribir. Por eso se elige aquí, una vez. */}
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Moneda del cliente *</label>
                  <div style={{ display: 'flex', gap: 6, background: 'rgba(255,255,255,0.04)', borderRadius: 10, padding: 4 }}>
                    {['MXN', 'USD'].map(m => (
                      <button key={m} type="button" onClick={() => setSetupForm(f => ({ ...f, currency: m }))}
                        style={{ flex: 1, padding: '7px 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer',
                          background: setupForm.currency === m ? 'linear-gradient(135deg,#1aab99,#3533cd)' : 'transparent',
                          color: setupForm.currency === m ? '#fff' : '#64748b' }}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 5 }}>No se puede cambiar después sin cancelar la suscripción.</div>
                </div>
                {[
                  { label: 'Email del cliente *', key: 'ownerEmail', placeholder: 'cliente@empresa.com', type: 'text' },
                  { label: 'Stripe Price ID', key: 'stripePriceId', placeholder: 'Vacío = el del plan', type: 'text', hint: 'Déjalo vacío y toma el del plan en la moneda elegida. Llénalo solo para un caso suelto.' },
                ].map(field => (
                  <div key={field.key}>
                    <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>{field.label}</label>
                    <input type={field.type} value={setupForm[field.key]} onChange={e => setSetupForm(f => ({ ...f, [field.key]: e.target.value }))}
                      placeholder={field.placeholder}
                      style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }} />
                    {field.hint && <div style={{ fontSize: 11, color: '#475569', marginTop: 5 }}>{field.hint}</div>}
                  </div>
                ))}
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Ciclo de facturación</label>
                  <select value={setupForm.billingCycle} onChange={e => setSetupForm(f => ({ ...f, billingCycle: e.target.value }))}
                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }}>
                    <option value="monthly">Mensual</option>
                    <option value="annual">Anual</option>
                  </select>
                </div>
                <div style={{ background: 'rgba(26,171,153,0.07)', border: '1px solid rgba(26,171,153,0.18)', borderRadius: 10, padding: '10px 14px', fontSize: 12, color: '#94a3b8', lineHeight: 1.6 }}>
                  ℹ️ El Price ID lo obtienes en Stripe Dashboard → Products → tu plan → sección Pricing.
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                  <button onClick={() => setShowSetupModal(false)}
                    style={{ padding: '8px 16px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    Cancelar
                  </button>
                  <button onClick={generateCheckoutLink} disabled={checkoutLoading}
                    style={{ padding: '8px 18px', borderRadius: 8, background: 'linear-gradient(135deg,#1aab99,#3533cd)', border: 'none', color: '#fff', fontSize: 13, fontWeight: 700, cursor: checkoutLoading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 7, opacity: checkoutLoading ? 0.7 : 1 }}>
                    <Link size={14} /> {checkoutLoading ? 'Generando…' : 'Generar link de pago'}
                  </button>
                </div>
              </div>
            )}

            {/* ── MERCADO PAGO ── */}
            {setupProvider === 'mercadopago' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Email del cliente *</label>
                  <input type="text" value={setupForm.ownerEmail} onChange={e => setSetupForm(f => ({ ...f, ownerEmail: e.target.value }))}
                    placeholder="cliente@empresa.com"
                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Plan (con precio MXN) *</label>
                  <select value={mpPlanId} onChange={e => setMpPlanId(e.target.value)}
                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }}>
                    <option value="">Selecciona un plan…</option>
                    {plans.filter(p => p.status === 'active' && p.monthlyMXN > 0).map(p => (
                      <option key={p.id} value={p.id}>{p.name} — ${p.monthlyMXN?.toLocaleString()} MXN/mes</option>
                    ))}
                  </select>
                  {plans.filter(p => p.status === 'active' && p.monthlyMXN > 0).length === 0 && (
                    <div style={{ fontSize: 11, color: '#fb923c', marginTop: 5 }}>Ningún plan tiene precio MXN configurado. Agrégalo en la sección Planes.</div>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Ambiente</label>
                  <select value={mpMode} onChange={e => setMpMode(e.target.value)}
                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }}>
                    <option value="test">Test (sandbox)</option>
                    <option value="prod">Producción</option>
                  </select>
                </div>
                <div style={{ background: 'rgba(0,180,216,0.07)', border: '1px solid rgba(0,180,216,0.2)', borderRadius: 10, padding: '10px 14px', fontSize: 12, color: '#94a3b8', lineHeight: 1.6 }}>
                  ℹ️ Se crea un preapproval mensual en MXN. El link se copia al portapapeles para enviarlo al cliente.
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                  <button onClick={() => setShowSetupModal(false)}
                    style={{ padding: '8px 16px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    Cancelar
                  </button>
                  <button onClick={createMpSubscription} disabled={mpLoading}
                    style={{ padding: '8px 18px', borderRadius: 8, background: 'linear-gradient(135deg,#00b4d8,#0077b6)', border: 'none', color: '#fff', fontSize: 13, fontWeight: 700, cursor: mpLoading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 7, opacity: mpLoading ? 0.7 : 1 }}>
                    <Link size={14} /> {mpLoading ? 'Creando…' : 'Generar link MP'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: Pago manual ── */}
      {showManualModal && selected && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ width: '100%', maxWidth: 400, background: '#13131a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16, padding: 28, position: 'relative', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <button onClick={() => setShowManualModal(false)} style={{ position: 'absolute', top: 14, right: 14, background: 'rgba(255,255,255,0.06)', border: 'none', borderRadius: 8, cursor: 'pointer', color: '#94a3b8', padding: 6, display: 'flex' }}><X size={16} /></button>
            <div style={{ fontSize: 17, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", color: '#f8fafc', marginBottom: 4 }}>Registrar pago manual</div>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 24 }}>{selected.name}</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Monto *</label>
                  <input type="number" value={manualForm.amount} onChange={e => setManualForm(f => ({ ...f, amount: e.target.value }))}
                    placeholder="149.00"
                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Moneda</label>
                  <select value={manualForm.currency} onChange={e => setManualForm(f => ({ ...f, currency: e.target.value }))}
                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }}>
                    <option value="USD">USD</option>
                    <option value="MXN">MXN</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Nota</label>
                <input type="text" value={manualForm.note} onChange={e => setManualForm(f => ({ ...f, note: e.target.value }))}
                  placeholder="Ej: Transferencia SPEI, OXXO, efectivo…"
                  style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 9, color: '#f1f5f9', fontSize: 13, padding: '9px 12px', outline: 'none', boxSizing: 'border-box' }} />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
              <button onClick={() => setShowManualModal(false)}
                style={{ padding: '8px 16px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Cancelar
              </button>
              <button onClick={saveManualPayment} disabled={saving}
                style={{ padding: '8px 18px', borderRadius: 8, background: 'linear-gradient(135deg,#1aab99,#3533cd)', border: 'none', color: '#fff', fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
                {saving ? 'Guardando…' : 'Registrar pago'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}



// ─── DOCUMENTS LIBRARY ───
const DOC_CATEGORIES = [
  { id: 'manual', label: 'Manuales de usuario', icon: <BookOpen size={14} /> },
  { id: 'legal', label: 'Documentos legales', icon: <Shield size={14} /> },
  { id: 'onboarding', label: 'Onboarding / Capacitación', icon: <FileCheck size={14} /> },
  { id: 'soporte', label: 'Base de conocimiento (Soporte)', icon: <MessageSquare size={14} /> },
  { id: 'interno', label: 'Documentos internos', icon: <FolderOpen size={14} /> },
  { id: 'otro', label: 'Otros', icon: <FileText size={14} /> },
]

function DocumentsLibrary() {
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editDoc, setEditDoc] = useState(null)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'manual',
    url: '',
    version: '1.0',
    visible_to: 'interno', // interno | equipo | usuarios
    tags: '',
  })

  useEffect(() => {
    const q = query(collection(db, 'flowhub_documents'), orderBy('createdAt', 'desc'))
    const unsub = onSnapshot(q, snap => {
      setDocs(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    return unsub
  }, [])

  const openNew = () => {
    setEditDoc(null)
    setForm({ title: '', description: '', category: 'manual', url: '', version: '1.0', visible_to: 'interno', tags: '' })
    setShowForm(true)
  }

  const openEdit = (doc) => {
    setEditDoc(doc)
    setForm({
      title: doc.title || '',
      description: doc.description || '',
      category: doc.category || 'manual',
      url: doc.url || '',
      version: doc.version || '1.0',
      visible_to: doc.visible_to || 'interno',
      tags: (doc.tags || []).join(', '),
    })
    setShowForm(true)
  }

  const save = async () => {
    if (!form.title.trim()) return toast.error('El título es requerido')
    setSaving(true)
    try {
      const payload = {
        ...form,
        tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
        updatedAt: serverTimestamp(),
      }
      if (editDoc) {
        await updateDoc(doc(db, 'flowhub_documents', editDoc.id), payload)
        toast.success('Documento actualizado')
      } else {
        await addDoc(collection(db, 'flowhub_documents'), { ...payload, createdAt: serverTimestamp() })
        toast.success('Documento agregado')
      }
      setShowForm(false)
    } catch (err) {
      toast.error('Error al guardar: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id) => {
    if (!confirm('¿Eliminar este documento?')) return
    await deleteDoc(doc(db, 'flowhub_documents', id))
    toast.success('Eliminado')
  }

  const filtered = docs.filter(d => {
    const matchCat = filter === 'all' || d.category === filter
    const matchSearch = !search || d.title?.toLowerCase().includes(search.toLowerCase()) || d.description?.toLowerCase().includes(search.toLowerCase()) || (d.tags || []).some(t => t.toLowerCase().includes(search.toLowerCase()))
    return matchCat && matchSearch
  })

  const VISIBLE_LABELS = { interno: 'Solo interno', equipo: 'Equipo', usuarios: 'Usuarios' }
  const VISIBLE_COLORS = { interno: '#6b7280', equipo: '#2563eb', usuarios: '#16a34a' }
  const catMap = Object.fromEntries(DOC_CATEGORIES.map(c => [c.id, c]))

  return (
    <div style={{ padding: '24px', maxWidth: 960 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", color: 'var(--gray-1)' }}>Biblioteca de documentos</div>
          <div style={{ fontSize: 13, color: 'var(--gray-4)', marginTop: 3 }}>Manuales, legales, capacitación y base de conocimiento del equipo de soporte</div>
        </div>
        <button className="sa-btn-primary" onClick={openNew} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Plus size={15} /> Agregar documento
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 280 }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-4)' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar documentos…"
            className="sa-input"
            style={{ paddingLeft: 30, margin: 0 }}
          />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[{ id: 'all', label: 'Todos' }, ...DOC_CATEGORIES].map(c => (
            <button
              key={c.id}
              onClick={() => setFilter(c.id)}
              style={{
                padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', transition: 'all .15s',
                background: filter === c.id ? 'linear-gradient(135deg, #1aab99, #3533cd)' : 'var(--surface-2)',
                color: filter === c.id ? 'white' : 'var(--gray-3)',
              }}
            >{c.label || 'Todos'}</button>
          ))}
        </div>
      </div>

      {/* Empty state */}
      {!loading && filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--gray-4)' }}>
          <FileText size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>
            {docs.length === 0 ? 'Aún no hay documentos' : 'Sin resultados'}
          </div>
          <div style={{ fontSize: 13 }}>
            {docs.length === 0 ? 'Agrega el primer manual, aviso de privacidad o documento interno.' : 'Prueba con otro filtro o búsqueda.'}
          </div>
        </div>
      )}

      {/* Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
        {filtered.map(d => {
          const cat = catMap[d.category] || catMap.otro
          return (
            <div key={d.id} className="sa-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: 'linear-gradient(135deg, rgba(26,171,153,0.12), rgba(53,51,205,0.12))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: '#1aab99' }}>
                    {cat.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-1)', lineHeight: 1.3 }}>{d.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 1 }}>{cat.label}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  {d.url && (
                    <a href={d.url} target="_blank" rel="noreferrer"
                      style={{ width: 26, height: 26, borderRadius: 6, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-3)', textDecoration: 'none' }}
                      title="Abrir documento">
                      <ExternalLink size={12} />
                    </a>
                  )}
                  <button onClick={() => openEdit(d)} style={{ width: 26, height: 26, borderRadius: 6, background: 'var(--surface-2)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-3)' }} title="Editar">
                    <Edit2 size={12} />
                  </button>
                  <button onClick={() => remove(d.id)} style={{ width: 26, height: 26, borderRadius: 6, background: 'var(--surface-2)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }} title="Eliminar">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              {d.description && (
                <p style={{ fontSize: 12, color: 'var(--gray-3)', lineHeight: 1.5, margin: 0 }}>{d.description}</p>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 'auto' }}>
                <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 999, border: '1px solid', borderColor: VISIBLE_COLORS[d.visible_to] + '44', color: VISIBLE_COLORS[d.visible_to], background: VISIBLE_COLORS[d.visible_to] + '12' }}>
                  {VISIBLE_LABELS[d.visible_to] || d.visible_to}
                </span>
                {d.version && (
                  <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: 'var(--surface-2)', color: 'var(--gray-4)' }}>v{d.version}</span>
                )}
                {(d.tags || []).map(tag => (
                  <span key={tag} style={{ fontSize: 10, padding: '2px 8px', borderRadius: 999, background: 'rgba(26,171,153,0.1)', color: '#1aab99' }}>#{tag}</span>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* Modal */}
      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div className="sa-card" style={{ width: '100%', maxWidth: 520, padding: 28, position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
            <button onClick={() => setShowForm(false)} style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-4)' }}>
              <X size={18} />
            </button>
            <div style={{ fontSize: 16, fontWeight: 800, fontFamily: "'Plus Jakarta Sans',sans-serif", marginBottom: 20 }}>
              {editDoc ? 'Editar documento' : 'Agregar documento'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>Título *</label>
                <input className="sa-input" style={{ margin: 0 }} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ej: Manual de usuario — Pipeline" />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>Descripción</label>
                <textarea className="sa-input" style={{ margin: 0, resize: 'vertical', minHeight: 72 }} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Breve descripción del contenido…" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>Categoría</label>
                  <select className="sa-input" style={{ margin: 0 }} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                    {DOC_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>Visible para</label>
                  <select className="sa-input" style={{ margin: 0 }} value={form.visible_to} onChange={e => setForm(f => ({ ...f, visible_to: e.target.value }))}>
                    <option value="interno">Solo interno (Superadmin)</option>
                    <option value="equipo">Equipo de la org</option>
                    <option value="usuarios">Todos los usuarios</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>URL del documento</label>
                <input className="sa-input" style={{ margin: 0 }} value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder="https://drive.google.com/… o cualquier enlace" />
                <div style={{ fontSize: 11, color: 'var(--gray-4)', marginTop: 4 }}>Pega el link de Google Drive, Notion, PDF, etc.</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>Versión</label>
                  <input className="sa-input" style={{ margin: 0 }} value={form.version} onChange={e => setForm(f => ({ ...f, version: e.target.value }))} placeholder="1.0" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-3)', display: 'block', marginBottom: 5 }}>Tags (separados por coma)</label>
                  <input className="sa-input" style={{ margin: 0 }} value={form.tags} onChange={e => setForm(f => ({ ...f, tags: e.target.value }))} placeholder="whatsapp, pipeline, admin" />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
              <button className="sa-btn" onClick={() => setShowForm(false)}>Cancelar</button>
              <button className="sa-btn-primary" onClick={save} disabled={saving} style={{ background: 'linear-gradient(135deg, #1aab99, #3533cd)', border: 'none' }}>
                {saving ? 'Guardando…' : editDoc ? 'Guardar cambios' : 'Agregar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── MAIN SUPERADMIN ───
export default function Superadmin() {
  const [authed, setAuthed] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [logging, setLogging] = useState(false)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [orgs, setOrgs] = useState([])
  const [resellers, setResellers] = useState([])

  const login = async () => {
    setLogging(true)
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password)
      const userSnap = await getDoc(doc(db, 'users', cred.user.uid))
      if (!userSnap.exists() || userSnap.data()?.role !== 'superadmin') {
        await auth.signOut()
        toast.error('Acceso denegado: no tienes permisos de superadmin')
        return
      }
      await syncAuthClaims(cred.user, userSnap.data())
      setAuthed(true)
      toast.success('Bienvenido')
    } catch (err) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        toast.error('Credenciales incorrectas')
      } else {
        toast.error(err.message)
      }
    } finally {
      setLogging(false)
    }
  }

  useEffect(() => {
    if (!authed) return
    const q1 = query(collection(db, 'organizations'), orderBy('createdAt', 'desc'))
    const unsub1 = onSnapshot(q1, snap => setOrgs(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
    const q2 = query(collection(db, 'resellers'), orderBy('createdAt', 'desc'))
    const unsub2 = onSnapshot(q2, snap => setResellers(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
    return () => { unsub1(); unsub2() }
  }, [authed])

  const NAV = [
    { id: 'dashboard', icon: <Zap size={16} />, label: 'Dashboard' },
    { id: 'orgs', icon: <Building2 size={16} />, label: 'Organizaciones' },
    { id: 'resellers', icon: <Handshake size={16} />, label: 'Resellers' },
    { id: 'plans', icon: <Package size={16} />, label: 'Planes' },
    { id: 'apis', icon: <Key size={16} />, label: 'APIs por cliente' },
    { id: 'quoter', icon: <ClipboardList size={16} />, label: 'Cotizador' },
    { id: 'implementations', icon: <Calendar size={16} />, label: 'Implementaciones' },
    { id: 'support', icon: <Ticket size={16} />, label: 'Soporte' },
    { id: 'onboarding', icon: <ClipboardList size={16} />, label: 'Formularios' },
    { id: 'diag_config', icon: <ClipboardList size={16} />, label: 'Diagnóstico' },
    { id: 'diag_resp', icon: <BarChart size={16} />, label: 'Respuestas Diag.' },
    { id: 'company_profiles', icon: <Building2 size={16} />, label: 'Perfiles de empresa' },
    { id: 'pipelines', icon: <Target size={16} />, label: 'Pipeline Builder' },
    { id: 'distribuidores', icon: <Users size={16} />, label: 'Distribuidores' },
    { id: 'distribuidor_config', icon: <Settings size={16} />, label: 'Config. Distribuidores' },
    { id: 'billing', icon: <CreditCard size={16} />, label: 'Cobranza' },
    { id: 'facturacion', icon: <FileText size={16} />, label: 'Facturación' },
    { id: 'sa_analytics', icon: <BarChart size={16} />, label: 'Analíticas' },
    { id: 'channels', icon: <Smartphone size={16} />, label: 'Canales' },
    { id: 'feature_flags', icon: <Zap size={16} />, label: 'Feature Flags' },
    { id: 'documents', icon: <BookOpen size={16} />, label: 'Documentos' },
  ]

  const TITLES = { dashboard: 'Dashboard', orgs: 'Organizaciones', resellers: 'Resellers', plans: 'Diseño de planes', apis: 'Configuración de APIs', quoter: 'Cotizador', implementations: 'Implementaciones', support: 'Soporte técnico', onboarding: 'Formularios de bienvenida', diag_config: 'Diagnóstico — Configuración', diag_resp: 'Diagnóstico — Respuestas', company_profiles: 'Perfiles de empresa', pipelines: 'Pipeline Builder', distribuidores: 'Solicitudes de Distribuidores', distribuidor_config: 'Configuración Global de Distribuidores', channels: 'Canales — Conexiones', feature_flags: 'Feature Flags', documents: 'Biblioteca de Documentos', billing: 'Cobranza y Suscripciones', facturacion: 'Facturación manual', sa_analytics: 'Analíticas de Orgs' }

  if (!authed) {
    return (
      <div className="sa-root">
        <style>{css}</style>
        <div className="sa-login">
          <div className="sa-login-card">
            <div className="sa-login-logo" style={{ flexDirection: "column" }}><img src="/flowhub-logo2.png" alt="Logo" style={{ height: 72, objectFit: "contain" }} /><span className="sa-logo-badge" style={{ marginTop: 8, background: 'linear-gradient(90deg, #1aab99, #3533cd)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>Superadmin</span></div><div className="sa-login-title">Acceso restringido</div>
            <div className="sa-login-sub">Solo para administradores.</div>
            <input className="sa-input" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === 'Enter' && login()} />
            <input className="sa-input" type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && login()} />
            <button className="sa-btn-primary" onClick={login} disabled={logging}>{logging ? 'Verificando...' : 'Entrar'}</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="sa-root">
      <style>{css}</style>
      <div className="sa-layout">
        {/* Sidebar */}
        <div className="sa-sidebar">
          <div className="sa-sidebar-header">
            <div className="sa-login-logo" style={{ justifyContent: "flex-start", margin: 0, marginBottom: 4 }}><img src="/flowhub-logo2.png" alt="Logo" style={{ height: 36, objectFit: "contain" }} /></div><div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', background: 'linear-gradient(90deg, #1aab99, #3533cd)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>Superadmin</div>
          </div>

          <div className="sa-nav">
            <div className="sa-nav-section">General</div>
            {NAV.map(n => (
              <button key={n.id} className={clsx('sa-nav-item', activeTab === n.id && 'active')} onClick={() => setActiveTab(n.id)}>
                <span className="sa-nav-icon">{n.icon}</span>
                {n.label}
              </button>
            ))}
          </div>

          <div className="sa-sidebar-footer">
            <button className="sa-logout" onClick={() => setAuthed(false)}>
              <LogOut size={14} /> Cerrar sesión
            </button>
          </div>
        </div>

        {/* Main */}
        <div className="sa-main">
          <div className="sa-topbar">
            <div className="sa-topbar-title">{TITLES[activeTab]}</div>
            <div className="sa-topbar-sub">{orgs.length} orgs · {resellers.length} resellers</div>
          </div>

          {activeTab === 'dashboard' && <Dashboard orgs={orgs} resellers={resellers} />}
          {activeTab === 'orgs' && <Organizations orgs={orgs} resellers={resellers} onRefresh={() => { }} />}
          {activeTab === 'resellers' && <Resellers resellers={resellers} orgs={orgs} onRefresh={() => { }} />}
          {activeTab === 'plans' && <Plans />}
          {activeTab === 'apis' && <ApiConfig orgs={orgs} />}
          {activeTab === 'quoter' && <Quoter />}
          {activeTab === 'implementations' && <ImplementationPortal />}
          {activeTab === 'support' && <SupportTickets />}
          {activeTab === 'onboarding' && <OnboardingResponses />}
          {activeTab === 'diag_config' && <DiagnosticoConfig orgs={orgs} />}
          {activeTab === 'diag_resp' && <DiagnosticoResponses orgs={orgs} />}
          {activeTab === 'company_profiles' && <CompanyProfilesPanel />}
          {activeTab === 'pipelines' && <PipelineBuilder orgs={orgs} />}
          {activeTab === 'distribuidores' && <DistribuidoresPanel />}
          {activeTab === 'distribuidor_config' && <DistribuidorConfig />}
          {activeTab === 'channels' && <ChannelsPanel orgs={orgs} />}
          {activeTab === 'billing' && <BillingPanel orgs={orgs} />}
          {activeTab === 'facturacion' && <PortalFacturacion />}
          {activeTab === 'sa_analytics' && <AnalyticsPanel orgs={orgs} />}
          {activeTab === 'feature_flags' && <FeatureFlags />}
          {activeTab === 'documents' && <DocumentsLibrary />}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// ANALYTICS PANEL — Solo visible para superadmin
// ─────────────────────────────────────────────────────────────────────────────
function AnalyticsPanel({ orgs }) {
  const PERIOD_OPTIONS = [
    { id: 'current', label: 'Mes actual' },
    { id: 'previous', label: 'Mes anterior' },
    { id: 'custom', label: 'Personalizado' },
  ]

  // ── State ──────────────────────────────────────────────────────────────────
  const [periodMode, setPeriodMode]     = useState('current')
  const [customStart, setCustomStart]   = useState('')
  const [customEnd, setCustomEnd]       = useState('')
  const [loading, setLoading]           = useState(false)
  const [data, setData]                 = useState(null)   // respuesta de la function
  const [sortKey, setSortKey]           = useState('leadsCount')
  const [sortDir, setSortDir]           = useState('desc')
  const [detailOrg, setDetailOrg]       = useState(null)   // org seleccionada para modal

  // ── Calcular rango según modo ──────────────────────────────────────────────
  function getPeriodRange() {
    const now   = new Date()
    const mxNow = new Date(now.getTime() - 6 * 60 * 60 * 1000)
    const y = mxNow.getUTCFullYear()
    const m = mxNow.getUTCMonth()

    if (periodMode === 'current') {
      return {
        periodStart: new Date(Date.UTC(y, m, 1)).toISOString(),
        periodEnd:   new Date(Date.UTC(y, m + 1, 1)).toISOString(),
      }
    }
    if (periodMode === 'previous') {
      return {
        periodStart: new Date(Date.UTC(y, m - 1, 1)).toISOString(),
        periodEnd:   new Date(Date.UTC(y, m, 1)).toISOString(),
      }
    }
    // custom
    if (!customStart || !customEnd) return null
    return {
      periodStart: new Date(customStart).toISOString(),
      periodEnd:   new Date(customEnd + 'T23:59:59Z').toISOString(),
    }
  }

  // ── Fetch ──────────────────────────────────────────────────────────────────
  async function fetchAnalytics() {
    const range = getPeriodRange()
    if (!range) return toast.error('Selecciona un rango válido')
    setLoading(true)
    setData(null)
    try {
      const res  = await fetch('/.netlify/functions/get-org-analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(range),
      })
      let json
      try { json = await res.json() } catch (_) { json = {} }
      if (!res.ok) throw new Error(json.error || `Error ${res.status} del servidor`)
      if (json.error) throw new Error(json.error)
      if (!Array.isArray(json.orgs)) throw new Error('Respuesta inesperada — sin campo orgs')
      setData(json)
    } catch (err) {
      toast.error('Error cargando analíticas: ' + err.message)
    }
    setLoading(false)
  }

  // ── Totales globales ───────────────────────────────────────────────────────
  const globals = data ? data.orgs.reduce((acc, org) => {
    const t = org.totals || {}
    acc.leads    += t.leadsCount    || 0
    acc.withAppt += t.leadsWithAppointment || 0
    acc.meetings  += t.meetingsScheduled || 0
    acc.mrr       += (org.plan?.monthlyUSD || 0)
    return acc
  }, { leads: 0, withAppt: 0, meetings: 0, mrr: 0 }) : null

  // ── Ordenamiento ──────────────────────────────────────────────────────────
  const sortedOrgs = data ? [...data.orgs].sort((a, b) => {
    const aVal = a.totals?.[sortKey] ?? -1
    const bVal = b.totals?.[sortKey] ?? -1
    return sortDir === 'desc' ? bVal - aVal : aVal - bVal
  }) : []

  function toggleSort(key) {
    if (sortKey === key) setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    else { setSortKey(key); setSortDir('desc') }
  }

  // ── Exportar CSV ──────────────────────────────────────────────────────────
  function exportCSV() {
    if (!data) return
    const headers = ['Org','Plan','Leads','Mensajes','Avg Msgs/Lead','Con cita','Cita%','Reuniones','Reuniones%','Avg Score','Top Score','Cold','Warm','Qualified','Hot']
    const rows = data.orgs.map(o => {
      const t = o.totals || {}
      return [
        o.orgName, o.plan?.name || '—',
        t.leadsCount || 0, t.messagesIncoming || 0,
        t.avgMessagesPerLead || 0,
        t.leadsWithAppointment || 0,
        t.leadsCount ? ((t.leadsWithAppointmentRate || 0) * 100).toFixed(1) + '%' : '—',
        t.meetingsScheduled || 0,
        t.leadsCount ? ((t.meetingsRate || 0) * 100).toFixed(1) + '%' : '—',
        t.avgScore || 0, t.topScore || 0,
        t.leadsCold || 0, t.leadsWarm || 0, t.leadsQualified || 0, t.leadsHot || 0,
      ].join(',')
    })
    const csv  = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `flowhub-analytics-${new Date().toISOString().slice(0,10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ── Helpers de render ──────────────────────────────────────────────────────
  function apptColor(rate) {
    if (rate >= 0.20) return '#22c55e'
    if (rate >= 0.08) return '#f59e0b'
    return '#ef4444'
  }

  function delta(current, prev) {
    if (!prev || prev === 0) return null
    const pct = ((current - prev) / prev) * 100
    return { pct: Math.abs(pct).toFixed(1), up: pct >= 0 }
  }

  // ── Skeleton ───────────────────────────────────────────────────────────────
  function Skeleton() {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16, marginTop: 24 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="sa-card" style={{ height: 200, background: 'rgba(255,255,255,0.04)', animation: 'pulse 1.5s infinite' }} />
        ))}
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div>
      {/* ── Controles de periodo ── */}
      <div className="sa-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {PERIOD_OPTIONS.map(opt => (
              <button key={opt.id}
                className={clsx('sa-btn-sm', periodMode === opt.id ? 'sa-btn-primary' : 'sa-btn-ghost')}
                onClick={() => setPeriodMode(opt.id)}
                style={{ padding: '6px 14px', fontSize: 13, borderRadius: 8,
                  background: periodMode === opt.id ? 'linear-gradient(90deg,#1aab99,#3533cd)' : 'rgba(255,255,255,0.06)',
                  color: '#fff', border: 'none', cursor: 'pointer', fontWeight: periodMode === opt.id ? 600 : 400 }}>
                {opt.label}
              </button>
            ))}
          </div>

          {periodMode === 'custom' && (
            <>
              <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)}
                className="sa-input" style={{ width: 150, padding: '6px 10px', fontSize: 13 }} />
              <span style={{ color: '#888' }}>→</span>
              <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)}
                className="sa-input" style={{ width: 150, padding: '6px 10px', fontSize: 13 }} />
            </>
          )}

          <button onClick={fetchAnalytics} disabled={loading}
            style={{ marginLeft: 'auto', padding: '7px 20px', borderRadius: 8, fontSize: 13, fontWeight: 600,
              background: 'linear-gradient(90deg,#1aab99,#3533cd)', color: '#fff', border: 'none', cursor: 'pointer',
              opacity: loading ? 0.6 : 1, display: 'flex', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            {loading ? 'Calculando...' : 'Calcular'}
          </button>

          {data && (
            <button onClick={exportCSV}
              style={{ padding: '7px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                background: 'rgba(255,255,255,0.06)', color: '#aaa', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6 }}>
              <Download size={13} /> Exportar CSV
            </button>
          )}
        </div>
      </div>

      {/* ── Totales globales ── */}
      {globals && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
          {[
            { label: 'Leads totales', value: globals.leads, icon: <Users size={18} /> },
            { label: 'Con cita', value: `${globals.withAppt} (${globals.leads ? ((globals.withAppt/globals.leads)*100).toFixed(1) : 0}%)`, icon: <TrendingUp size={18} /> },
            { label: 'Reuniones', value: globals.meetings, icon: <Calendar size={18} /> },
            { label: 'MRR (USD)', value: `$${globals.mrr.toLocaleString()}`, icon: <CreditCard size={18} /> },
          ].map(g => (
            <div key={g.label} className="sa-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ color: '#1aab99', opacity: 0.8 }}>{g.icon}</div>
              <div>
                <div style={{ fontSize: 11, color: '#888', marginBottom: 2 }}>{g.label}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{g.value}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Loading ── */}
      {loading && <Skeleton />}

      {/* ── Estado inicial (sin datos) ── */}
      {!loading && !data && (
        <div className="sa-card" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <BarChart size={40} strokeWidth={1.2} style={{ color: '#444', margin: '0 auto 12px' }} />
          <div style={{ color: '#888', fontSize: 14 }}>Selecciona un periodo y presiona Calcular</div>
        </div>
      )}

      {/* ── Tarjetas por org ── */}
      {!loading && data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16, marginBottom: 32 }}>
            {sortedOrgs.map(org => {
              const t   = org.totals
              const p   = org.previousPeriod
              const lim = org.plan?.leadsIncluidos
              const pct = lim && t?.leadsCount ? Math.min((t.leadsCount / lim) * 100, 100) : null

              if (!t) {
                return (
                  <div key={org.orgId} className="sa-card" style={{ opacity: 0.5 }}>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{org.orgName}</div>
                    <div style={{ color: '#ef4444', fontSize: 13 }}>Error al cargar métricas</div>
                  </div>
                )
              }

              if (t.leadsCount === 0) {
                return (
                  <div key={org.orgId} className="sa-card">
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{org.orgName}</div>
                    <div style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>{org.plan?.name || '—'}</div>
                    <div style={{ color: '#555', fontSize: 13 }}>Sin leads en el periodo</div>
                  </div>
                )
              }

              const apptRate = t.leadsWithAppointmentRate || 0
              const dLeads   = p ? delta(t.leadsCount, p.leadsCount) : null
              const dAppt    = p ? delta(apptRate, p.leadsWithAppointmentRate) : null

              // Datos para mini gráfico
              const barData = [
                { name: 'Cold',  value: t.leadsCold,      fill: '#64748b' },
                { name: 'Warm',  value: t.leadsWarm,      fill: '#f59e0b' },
                { name: 'Qual',  value: t.leadsQualified, fill: '#3b82f6' },
                { name: 'Hot',   value: t.leadsHot,       fill: '#ef4444' },
              ]

              return (
                <div key={org.orgId} className="sa-card" style={{ position: 'relative' }}>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{org.orgName}</div>
                      <div style={{ fontSize: 11, color: '#666' }}>{org.plan?.name || '—'} {org.plan?.monthlyUSD ? `· $${org.plan.monthlyUSD}/mo` : ''}</div>
                    </div>
                    <button onClick={() => setDetailOrg(org)}
                      style={{ fontSize: 11, color: '#1aab99', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 8px', borderRadius: 6, background: 'rgba(26,171,153,0.1)' }}>
                      Ver detalle
                    </button>
                  </div>

                  {/* Leads / límite */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, color: '#aaa' }}>Leads</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>
                      {t.leadsCount}{lim ? ` / ${lim}` : ''}
                      {dLeads && (
                        <span style={{ marginLeft: 6, fontSize: 11, color: dLeads.up ? '#22c55e' : '#ef4444' }}>
                          {dLeads.up ? '↑' : '↓'}{dLeads.pct}%
                        </span>
                      )}
                    </span>
                  </div>
                  {pct !== null && (
                    <div style={{ height: 4, borderRadius: 4, background: '#2a2a2a', marginBottom: 10 }}>
                      <div style={{ height: '100%', borderRadius: 4, width: `${pct}%`,
                        background: pct >= 100 ? '#ef4444' : pct >= 80 ? '#f59e0b' : '#1aab99' }} />
                    </div>
                  )}

                  {/* Métricas fila */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
                    {[
                      { label: 'Con cita', value: `${(apptRate*100).toFixed(0)}%`, color: apptColor(apptRate) },
                      { label: 'Reuniones', value: `${(t.meetingsRate*100).toFixed(0)}%`, color: '#60a5fa' },
                      { label: 'Avg Score', value: t.avgScore, color: '#a78bfa' },
                    ].map(m => (
                      <div key={m.label} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>
                        <div style={{ fontSize: 11, color: '#666', marginBottom: 2 }}>{m.label}</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: m.color }}>{m.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Mini gráfico cold/warm/qualified/hot */}
                  <div style={{ height: 60 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ReBarChart data={barData} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="name" width={36} tick={{ fontSize: 10, fill: '#666' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{ background: '#1a1a1a', border: '1px solid #333', borderRadius: 6, fontSize: 12 }}
                          cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                        />
                        <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                          {barData.map((entry, idx) => <Cell key={idx} fill={entry.fill} />)}
                        </Bar>
                      </ReBarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )
            })}
          </div>

          {/* ── Tabla comparativa ── */}
          <div className="sa-card" style={{ marginBottom: 24, overflowX: 'auto' }}>
            <div className="sa-card-title" style={{ marginBottom: 12 }}>Tabla comparativa</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #2a2a2a' }}>
                  {[
                    ['Org', 'orgName'],
                    ['Plan', 'plan'],
                    ['Leads', 'leadsCount'],
                    ['Msgs', 'messagesIncoming'],
                    ['Avg Msgs', 'avgMessagesPerLead'],
                    ['Cita%', 'leadsWithAppointmentRate'],
                    ['Reuniones', 'meetingsScheduled'],
                    ['Avg Score', 'avgScore'],
                    ['Top Score', 'topScore'],
                  ].map(([label, key]) => (
                    <th key={key}
                      onClick={() => key !== 'orgName' && key !== 'plan' && toggleSort(key)}
                      style={{ padding: '8px 12px', textAlign: 'left', color: '#888', fontWeight: 500,
                        cursor: key !== 'orgName' && key !== 'plan' ? 'pointer' : 'default',
                        color: sortKey === key ? '#1aab99' : '#888',
                        whiteSpace: 'nowrap' }}>
                      {label} {sortKey === key ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedOrgs.map(org => {
                  const t = org.totals
                  return (
                    <tr key={org.orgId} style={{ borderBottom: '1px solid #1a1a1a' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ padding: '8px 12px', fontWeight: 600, color: '#ddd' }}>{org.orgName}</td>
                      <td style={{ padding: '8px 12px', color: '#888' }}>{org.plan?.name || '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#fff' }}>{t?.leadsCount ?? '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#aaa' }}>{t?.messagesIncoming ?? '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#aaa' }}>{t?.avgMessagesPerLead ?? '—'}</td>
                      <td style={{ padding: '8px 12px', color: t ? apptColor(t.leadsWithAppointmentRate) : '#888' }}>
                        {t ? `${(t.leadsWithAppointmentRate * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td style={{ padding: '8px 12px', color: '#60a5fa' }}>{t?.meetingsScheduled ?? '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#a78bfa' }}>{t?.avgScore ?? '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#fbbf24' }}>{t?.topScore ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── Modal detalle ── */}
      {detailOrg && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div className="sa-card" style={{ maxWidth: 600, width: '100%', maxHeight: '80vh', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setDetailOrg(null)}
              style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', color: '#888', cursor: 'pointer', padding: 4 }}>
              <X size={18} />
            </button>

            <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 4 }}>{detailOrg.orgName}</div>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 20 }}>{detailOrg.plan?.name || '—'}</div>

            {/* Por Stage */}
            {detailOrg.totals?.byStage && Object.keys(detailOrg.totals.byStage).length > 0 && (
              <>
                <div style={{ fontWeight: 600, fontSize: 13, color: '#aaa', marginBottom: 10 }}>Distribución por etapa</div>
                <div style={{ height: 160, marginBottom: 20 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ReBarChart data={Object.entries(detailOrg.totals.byStage).map(([name, value]) => ({ name, value }))} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#666' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#666' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: '#1a1a1a', border: '1px solid #333', borderRadius: 6, fontSize: 12 }} />
                      <Bar dataKey="value" fill="#1aab99" radius={[4, 4, 0, 0]} />
                    </ReBarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}

            {/* Métricas detalladas */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {detailOrg.totals && [
                ['Leads totales', detailOrg.totals.leadsCount],
                ['Mensajes entrantes', detailOrg.totals.messagesIncoming],
                ['Avg msgs/lead', detailOrg.totals.avgMessagesPerLead],
                ['Leads con cita', detailOrg.totals.leadsWithAppointment],
                ['Tasa con cita', `${((detailOrg.totals.leadsWithAppointmentRate || 0) * 100).toFixed(1)}%`],
                ['Reuniones agendadas', detailOrg.totals.meetingsScheduled],
                ['Reuniones completadas', detailOrg.totals.meetingsCompleted],
                ['Reuniones convertidas', detailOrg.totals.meetingsConverted],
                ['Score promedio', detailOrg.totals.avgScore],
                ['Score máximo', detailOrg.totals.topScore],
                ['Cold (1-3 msgs)', detailOrg.totals.leadsCold],
                ['Warm (4-7 msgs)', detailOrg.totals.leadsWarm],
                ['Qualified (8-15)', detailOrg.totals.leadsQualified],
                ['Hot (16+)', detailOrg.totals.leadsHot],
              ].map(([label, value]) => (
                <div key={label} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ fontSize: 11, color: '#666', marginBottom: 2 }}>{label}</div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: '#fff' }}>{value ?? '—'}</div>
                </div>
              ))}
            </div>

            {/* Comparativa vs mes anterior */}
            {detailOrg.previousPeriod && (
              <div style={{ marginTop: 20, padding: '12px 16px', background: 'rgba(255,255,255,0.03)', borderRadius: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: '#aaa', marginBottom: 10 }}>vs. periodo anterior</div>
                <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                  {[
                    ['Leads', detailOrg.totals.leadsCount, detailOrg.previousPeriod.leadsCount],
                    ['Con cita%', ((detailOrg.totals.leadsWithAppointmentRate || 0) * 100).toFixed(1), ((detailOrg.previousPeriod.leadsWithAppointment || 0) / Math.max(detailOrg.previousPeriod.leadsCount, 1) * 100).toFixed(1)],
                    ['Avg msgs', detailOrg.totals.avgMessagesPerLead, detailOrg.previousPeriod.avgMessagesPerLead],
                  ].map(([label, curr, prev]) => {
                    const pct  = prev && prev > 0 ? (((curr - prev) / prev) * 100) : null
                    const up   = pct >= 0
                    return (
                      <div key={label} style={{ minWidth: 80 }}>
                        <div style={{ fontSize: 11, color: '#666', marginBottom: 2 }}>{label}</div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#fff' }}>{curr}</div>
                        {pct !== null && (
                          <div style={{ fontSize: 11, color: up ? '#22c55e' : '#ef4444' }}>
                            {up ? '↑' : '↓'}{Math.abs(pct).toFixed(1)}% vs ant.
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
