import { useEffect, useState } from 'react'
import { useTeam } from '@/hooks/useTeam'
import { usePermissions, PERMISSIONS, PERMISSION_GROUPS, DEFAULT_PERMISSIONS } from '@/hooks/usePermissions'
import { useAuthStore } from '@/store/authStore'
import { subirFotoPersona } from '@/lib/fotoPersona'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import clsx from 'clsx'
import {
  Users, GitBranch, Plus, X, Pencil, Trash2, Search,
  Copy, Check, Link2, Shield, ChevronDown, ChevronUp,
  ZoomIn, ZoomOut, Maximize2, AlertTriangle, Star,
  TrendingUp, UserCheck, UserX, Mail, Info
} from 'lucide-react'

// ─── CONSTANTS ───────────────────────────────────────────────────
const ROLE_CONFIG = {
  admin:  { label: 'Admin',    color: '#7c3aed', bg: 'rgba(124,58,237,0.1)' },
  seller: { label: 'Vendedor', color: '#0066ff', bg: 'rgba(0,102,255,0.1)'  },
}

const TYPE_CONFIG = {
  prospectador: { label: 'Prospectador'                },
  cerrador:     { label: 'Cerrador'                    },
  ambos:        { label: 'Prospectador + Cerrador'     },
}

// ─── VENDOR MODAL (internal team member) ─────────────────────────
function VendorModal({ member, members, onClose, onSave }) {
  const isEdit = !!member
  const [form, setForm] = useState({
    name:            member?.name         || '',
    email:           member?.email        || '',
    password:        '',
    confirmPassword: '',
    role:            member?.role         || 'seller',
    type:            member?.type         || 'ambos',
    inRoundRobin:    member?.inRoundRobin ?? true,
    permissions:     member?.permissions  || DEFAULT_PERMISSIONS.seller,
    foto:            null,
  })
  const [activeSection, setActiveSection] = useState('info')
  const [saving, setSaving] = useState(false)

  // La foto se sube al guardar: en un alta todavía no existe la persona.
  const [vistaFoto, setVistaFoto] = useState(member?.photoURL || '')
  useEffect(() => {
    if (!form.foto) return
    const url = URL.createObjectURL(form.foto)
    setVistaFoto(url)
    return () => URL.revokeObjectURL(url)
  }, [form.foto])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const handleRoleChange = (role) => {
    setForm(f => ({ ...f, role, permissions: DEFAULT_PERMISSIONS[role] }))
  }

  const togglePermission = (key) => {
    setForm(f => ({ ...f, permissions: { ...f.permissions, [key]: !f.permissions[key] } }))
  }

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('El nombre es requerido'); return }
    if (!isEdit && !form.email.trim()) { toast.error('El email es requerido'); return }
    if (!isEdit && form.password.length < 6) { toast.error('La contraseña debe tener al menos 6 caracteres'); return }
    if (!isEdit && form.password !== form.confirmPassword) { toast.error('Las contraseñas no coinciden'); return }
    setSaving(true)
    try { await onSave(form); onClose() }
    catch { toast.error('Error al guardar') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-surface rounded-[18px] shadow-[0_24px_80px_rgba(0,0,0,0.18)] w-full max-w-lg border border-black/[0.08] flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-start gap-4 px-6 py-5 border-b border-black/[0.06] flex-shrink-0">
          <div className="w-10 h-10 rounded-[10px] bg-blue-50 flex items-center justify-center flex-shrink-0">
            <Users size={18} className="text-blue-600" />
          </div>
          <div className="flex-1">
            <h2 className="font-display font-bold text-[15px]">
              {isEdit ? 'Editar vendedor' : 'Agregar vendedor'}
            </h2>
            <p className="text-[11.5px] text-secondary mt-0.5">
              Usuario interno de tu equipo — comparte tu CRM
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-tertiary hover:bg-surface-2">
            <X size={15} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-black/[0.06] px-6 flex-shrink-0">
          {[
            { id: 'info',        label: 'Información' },
            { id: 'permissions', label: 'Permisos'    },
          ].map(s => (
            <button key={s.id} onClick={() => setActiveSection(s.id)}
              className={clsx('px-1 py-3 mr-5 text-[12.5px] font-semibold border-b-2 transition-all',
                activeSection === s.id ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-primary')}>
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">

          {activeSection === 'info' && (
            <>
              <label className="flex items-center gap-3 cursor-pointer">
                {vistaFoto
                  ? <img src={vistaFoto} alt="" className="w-14 h-14 rounded-full object-cover flex-shrink-0" />
                  : <span className="w-14 h-14 rounded-full bg-surface-2 flex items-center justify-center text-tertiary flex-shrink-0"><Plus size={18} /></span>}
                <span>
                  <span className="block text-[12.5px] font-semibold text-primary">{vistaFoto ? 'Cambiar foto' : 'Agregar foto'}</span>
                  <span className="block text-[11px] text-tertiary">Sale en el CRM y en las invitaciones que mande.</span>
                </span>
                <input type="file" accept="image/*" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) set('foto', f); e.target.value = '' }} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-secondary uppercase tracking-wide block mb-1.5">Nombre *</label>
                  <input value={form.name} onChange={e => set('name', e.target.value)}
                    placeholder="Carlos Ramírez" className="input" autoFocus />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-secondary uppercase tracking-wide block mb-1.5">
                    Email {!isEdit && '*'}
                  </label>
                  <input type="email" value={form.email} onChange={e => set('email', e.target.value)}
                    placeholder="carlos@empresa.com" className="input" disabled={isEdit} />
                </div>
              </div>

              {/* Password — only when creating */}
              {!isEdit && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-secondary uppercase tracking-wide block mb-1.5">Contraseña *</label>
                    <input type="password" value={form.password} onChange={e => set('password', e.target.value)}
                      placeholder="mín. 6 caracteres" className="input" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-secondary uppercase tracking-wide block mb-1.5">Confirmar contraseña *</label>
                    <input type="password" value={form.confirmPassword} onChange={e => set('confirmPassword', e.target.value)}
                      placeholder="repetir contraseña" className="input" />
                  </div>
                </div>
              )}

              {/* Role */}
              <div>
                <label className="text-[11px] font-semibold text-secondary uppercase tracking-wide block mb-2">Rol</label>
                <div className="flex gap-2">
                  {Object.entries(ROLE_CONFIG).map(([key, cfg]) => (
                    <button key={key} type="button" onClick={() => handleRoleChange(key)}
                      className={clsx('flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-all',
                        form.role === key ? 'border-primary bg-primary/[0.06] text-primary' : 'border-black/[0.1] text-secondary hover:border-black/[0.2]')}>
                      {cfg.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Type */}
              <div>
                <label className="text-[11px] font-semibold text-secondary uppercase tracking-wide block mb-2">Tipo</label>
                <div className="flex flex-col gap-1.5">
                  {Object.entries(TYPE_CONFIG).map(([key, cfg]) => (
                    <button key={key} type="button" onClick={() => set('type', key)}
                      className={clsx('flex items-center gap-2.5 px-3 py-2 rounded-[8px] border text-left transition-all',
                        form.type === key ? 'border-primary/40 bg-primary/[0.04]' : 'border-black/[0.08] hover:border-black/[0.16]')}>
                      <div className={clsx('w-3 h-3 rounded-full border-2 flex-shrink-0',
                        form.type === key ? 'border-primary bg-primary' : 'border-black/20')} />
                      <span className="text-[12.5px] font-semibold text-primary">{cfg.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Round Robin */}
              <div className="flex items-center justify-between p-3 bg-surface-2 rounded-[10px]">
                <div>
                  <p className="text-[12.5px] font-semibold text-primary">Incluir en Round Robin</p>
                  <p className="text-[11px] text-secondary">Recibe leads nuevos automáticamente</p>
                </div>
                <button onClick={() => set('inRoundRobin', !form.inRoundRobin)}
                  className={clsx('w-11 h-6 rounded-full transition-all relative flex-shrink-0',
                    form.inRoundRobin ? 'bg-accent-blue' : 'bg-black/20')}>
                  <div className={clsx('absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all',
                    form.inRoundRobin ? 'left-5' : 'left-0.5')} />
                </button>
              </div>
            </>
          )}

          {activeSection === 'permissions' && (
            <>
              {form.role === 'admin' ? (
                <div className="flex items-start gap-3 p-4 bg-purple-50 border border-purple-200 rounded-[12px]">
                  <Shield size={16} className="text-purple-600 flex-shrink-0 mt-0.5" />
                  <p className="text-[12.5px] text-purple-700 leading-relaxed">
                    Los administradores tienen todos los permisos activos automáticamente.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded-[10px]">
                    <Info size={13} className="text-blue-600 flex-shrink-0 mt-0.5" />
                    <p className="text-[11.5px] text-blue-700 leading-relaxed">
                      Por defecto los vendedores solo ven sus propios leads. Activa permisos adicionales aquí.
                    </p>
                  </div>
                  {PERMISSION_GROUPS.map(group => (
                    <div key={group}>
                      <p className="text-[10px] font-bold text-tertiary uppercase tracking-widest mb-2">{group}</p>
                      <div className="flex flex-col gap-1.5">
                        {Object.entries(PERMISSIONS)
                          .filter(([, v]) => v.group === group)
                          .map(([key, def]) => (
                            <div key={key} className="flex items-center justify-between px-3 py-2.5 rounded-[8px] border border-black/[0.06] bg-surface">
                              <span className="text-[12.5px] text-primary">{def.label}</span>
                              <button onClick={() => togglePermission(key)}
                                className={clsx('w-10 h-5 rounded-full transition-all relative flex-shrink-0 ml-4',
                                  form.permissions[key] ? 'bg-accent-blue' : 'bg-black/20')}>
                                <div className={clsx('absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all',
                                  form.permissions[key] ? 'left-5' : 'left-0.5')} />
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>

        <div className="flex gap-2 px-6 py-4 border-t border-black/[0.06] flex-shrink-0">
          <button onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
          <button onClick={handleSubmit} disabled={saving}
            className="btn-primary flex-1 flex items-center justify-center gap-2">
            {saving
              ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : isEdit ? 'Guardar cambios' : 'Agregar vendedor'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── DISTRIBUTOR INVITE MODAL ─────────────────────────────────────
function DistributorInviteModal({ onClose, onCreate }) {
  const [invite, setInvite] = useState(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleGenerate = async () => {
    setLoading(true)
    try {
      const result = await onCreate()
      setInvite(result)
    } catch { toast.error('Error al generar invitación') }
    finally { setLoading(false) }
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(invite.link)
    setCopied(true)
    toast.success('Link copiado')
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-surface rounded-[18px] shadow-[0_24px_80px_rgba(0,0,0,0.18)] w-full max-w-md border border-black/[0.08] p-6">

        <div className="flex items-start gap-4 mb-5">
          <div className="w-10 h-10 rounded-[10px] bg-green-50 flex items-center justify-center flex-shrink-0">
            <GitBranch size={18} className="text-green-600" />
          </div>
          <div className="flex-1">
            <h2 className="font-display font-bold text-[15px]">Invitar distribuidor</h2>
            <p className="text-[11.5px] text-secondary mt-0.5">Crea un link para que alguien se una a tu red</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-tertiary hover:bg-surface-2">
            <X size={15} />
          </button>
        </div>

        {!invite ? (
          <>
            {/* Important distinction */}
            <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-[12px] mb-5">
              <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[12.5px] text-amber-800 font-bold mb-1">
                  Esto NO es un vendedor de tu equipo
                </p>
                <p className="text-[11.5px] text-amber-700 leading-relaxed">
                  La persona que uses este link creará su <strong>propio CRM independiente</strong> y pagará su propia membresía. Quedará bajo tu genealogía y podrá a su vez invitar a otros distribuidores.
                </p>
              </div>
            </div>

            {/* What they get */}
            <div className="flex flex-col gap-2 mb-5">
              <p className="text-[11px] font-bold text-secondary uppercase tracking-wide">El distribuidor tendrá</p>
              {[
                'Su propio CRM con sus propios leads',
                'Su propio agente IA',
                'Su propio equipo de vendedores',
                'Acceso a la genealogía hacia abajo',
              ].map(item => (
                <div key={item} className="flex items-center gap-2 text-[12.5px] text-secondary">
                  <Check size={12} className="text-green-500 flex-shrink-0" />
                  {item}
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={handleGenerate} disabled={loading}
                className="btn-primary flex-1 flex items-center justify-center gap-2">
                {loading
                  ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <><Link2 size={14} /> Generar link</>}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-[10px] mb-4">
              <Check size={14} className="text-green-600 flex-shrink-0" />
              <p className="text-[12.5px] text-green-700 font-semibold">Link generado — expira en 7 días</p>
            </div>

            <div className="mb-4">
              <label className="text-[10px] font-bold text-secondary uppercase tracking-wide block mb-1.5">Código de invitación</label>
              <div className="font-mono font-bold text-2xl text-primary tracking-widest text-center py-3 bg-surface-2 rounded-[10px]">
                {invite.code}
              </div>
            </div>

            <div className="mb-5">
              <label className="text-[10px] font-bold text-secondary uppercase tracking-wide block mb-1.5">Link de invitación</label>
              <div className="flex items-center gap-2 p-3 bg-surface-2 rounded-[10px] border border-black/[0.08]">
                <span className="text-[11px] text-secondary font-mono flex-1 truncate">{invite.link}</span>
                <button onClick={handleCopy}
                  className={clsx('flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11px] font-bold transition-all flex-shrink-0',
                    copied ? 'bg-green-500 text-white' : 'bg-primary text-white hover:bg-primary/90')}>
                  {copied ? <><Check size={11} /> Copiado</> : <><Copy size={11} /> Copiar</>}
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <a href={`https://wa.me/?text=Te invito a unirte a mi red en Flow Hub. Crea tu propio CRM aquí: ${invite.link}`}
                target="_blank" rel="noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] border border-green-300 text-green-600 text-[12.5px] font-semibold hover:bg-green-50 transition-colors">
                WhatsApp
              </a>
              <a href={`mailto:?subject=Invitación a Flow Hub&body=Te invito a crear tu propio CRM en mi red. Regístrate aquí: ${invite.link}`}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] border border-black/[0.1] text-secondary text-[12.5px] font-semibold hover:border-black/[0.2] transition-colors">
                <Mail size={13} /> Email
              </a>
              <button onClick={onClose} className="btn-secondary flex-1 text-[12.5px]">Cerrar</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ─── VENDOR ROW ───────────────────────────────────────────────────
function VendorRow({ member, currentUserId, onEdit, onToggle, onDelete }) {
  const role = ROLE_CONFIG[member.role] || ROLE_CONFIG.seller
  const isCurrentUser = member.id === currentUserId
  const joinedDate = member.createdAt?.toDate
    ? format(member.createdAt.toDate(), "d MMM yyyy", { locale: es })
    : '—'

  return (
    <tr className="border-b border-black/[0.04] hover:bg-surface-2 transition-colors">
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          {member.photoURL
            ? <img src={member.photoURL} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
            : <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0"
                style={{ background: role.color }}>
                {member.name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>}
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-[13px] text-primary">{member.name}</span>
              {isCurrentUser && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-surface-2 text-tertiary">Tú</span>
              )}
            </div>
            <div className="text-[11px] text-tertiary">{member.email}</div>
          </div>
        </div>
      </td>
      <td className="px-5 py-3.5">
        <span className="text-[11px] font-bold px-2 py-1 rounded-full"
          style={{ background: role.bg, color: role.color }}>{role.label}</span>
      </td>
      <td className="px-5 py-3.5 text-[12px] text-secondary">
        {TYPE_CONFIG[member.type]?.label || '—'}
      </td>
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3 text-[11.5px]">
          <span className="text-secondary">{member.stats?.activeLeads || 0} activos</span>
          <span className="text-green-600">{member.stats?.closedThisMonth || 0} cierres</span>
        </div>
      </td>
      <td className="px-5 py-3.5">
        <span className={clsx('text-[11px] font-bold px-2 py-1 rounded-full',
          member.active ? 'bg-green-50 text-green-600' : 'bg-surface-2 text-tertiary')}>
          {member.active ? 'Activo' : 'Inactivo'}
        </span>
      </td>
      <td className="px-5 py-3.5 text-[12px] text-tertiary">{joinedDate}</td>
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-1">
          <button onClick={() => onEdit(member)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-tertiary hover:bg-surface-2 hover:text-primary transition-colors">
            <Pencil size={12} />
          </button>
          {!isCurrentUser && (
            <>
              <button onClick={() => onToggle(member)}
                className={clsx('w-7 h-7 rounded-lg flex items-center justify-center transition-colors',
                  member.active ? 'text-tertiary hover:bg-amber-50 hover:text-amber-500' : 'text-tertiary hover:bg-green-50 hover:text-green-500')}>
                {member.active ? <UserX size={12} /> : <UserCheck size={12} />}
              </button>
              <button onClick={() => onDelete(member)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-tertiary hover:bg-red-50 hover:text-red-500 transition-colors">
                <Trash2 size={12} />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  )
}

// ─── ORG CHART NODE ───────────────────────────────────────────────
function OrgNode({ node, onNodeClick }) {
  const [expanded, setExpanded] = useState(true)
  const role = ROLE_CONFIG[node.role] || ROLE_CONFIG.seller
  const hasChildren = node.children?.length > 0
  const initials = node.name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div className="flex flex-col items-center">
      <div onClick={() => onNodeClick(node)}
        className="relative cursor-pointer group" style={{ width: 200 }}>
        <div className="rounded-[14px] border-2 border-black/[0.08] p-4 transition-all hover:shadow-card-md hover:border-primary/30 bg-surface">
          <div className="absolute top-0 left-0 right-0 h-1 rounded-t-[12px]" style={{ background: role.color }} />

          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0"
              style={{ background: role.color }}>{initials}</div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-[12.5px] text-primary truncate">{node.name}</div>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                style={{ background: role.bg, color: role.color }}>{role.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[10.5px]">
            <span className="text-secondary flex items-center gap-0.5">
              <Users size={9} /> {node.stats?.activeLeads || 0}
            </span>
            <span className="text-green-600 flex items-center gap-0.5">
              <TrendingUp size={9} /> {node.stats?.closedThisMonth || 0}
            </span>
            {node.children?.length > 0 && (
              <span className="text-blue-500 flex items-center gap-0.5">
                <GitBranch size={9} /> {node.children.length}
              </span>
            )}
          </div>

          {hasChildren && (
            <button
              onClick={e => { e.stopPropagation(); setExpanded(v => !v) }}
              className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-surface border-2 border-black/[0.12] flex items-center justify-center text-tertiary hover:text-primary transition-colors z-10">
              {expanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
            </button>
          )}
        </div>
      </div>

      {hasChildren && expanded && (
        <div className="flex flex-col items-center mt-6">
          <div className="w-px h-6 bg-black/[0.12]" />
          {node.children.length > 1 ? (
            <div className="relative flex items-start justify-center"
              style={{ width: node.children.length * 220 }}>
              <div className="absolute top-0 left-[10%] right-[10%] h-px bg-black/[0.12]" />
              <div className="flex gap-5">
                {node.children.map(child => (
                  <div key={child.id} className="flex flex-col items-center">
                    <div className="w-px h-6 bg-black/[0.12]" />
                    <OrgNode node={child} onNodeClick={onNodeClick} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <OrgNode node={node.children[0]} onNodeClick={onNodeClick} />
          )}
        </div>
      )}
    </div>
  )
}

// ─── ORG CHART ────────────────────────────────────────────────────
function OrgChart({ tree, onNodeClick }) {
  const [scale, setScale] = useState(0.9)
  const [position, setPosition] = useState({ x: 0, y: 20 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })

  const handleMouseDown = (e) => {
    if (e.target.closest('[data-node]')) return
    setIsDragging(true)
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y })
  }

  const handleMouseMove = (e) => {
    if (!isDragging) return
    setPosition({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y })
  }

  if (tree.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <GitBranch size={32} className="text-tertiary mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-display font-bold text-base text-primary">Sin genealogía todavía</p>
          <p className="text-sm text-secondary mt-1 mb-4">Invita a tu primer distribuidor para comenzar tu red</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[radial-gradient(circle,_rgba(0,0,0,0.04)_1px,_transparent_1px)] bg-[size:24px_24px] cursor-grab active:cursor-grabbing"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={() => setIsDragging(false)}
      onMouseLeave={() => setIsDragging(false)}>

      <div style={{
        transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
        transformOrigin: 'top center',
        position: 'absolute',
        top: 40,
        left: '50%',
        marginLeft: '-100px',
      }}>
        <div className="flex gap-8 justify-center">
          {tree.map(root => (
            <OrgNode key={root.id} node={root} onNodeClick={onNodeClick} />
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="absolute bottom-4 left-4 flex flex-col gap-1.5 z-10">
        <button onClick={() => setScale(s => Math.min(s + 0.1, 2))}
          className="w-8 h-8 rounded-lg bg-surface border border-black/[0.1] flex items-center justify-center text-secondary hover:text-primary shadow-sm transition-all">
          <ZoomIn size={14} />
        </button>
        <button onClick={() => setScale(s => Math.max(s - 0.1, 0.3))}
          className="w-8 h-8 rounded-lg bg-surface border border-black/[0.1] flex items-center justify-center text-secondary hover:text-primary shadow-sm transition-all">
          <ZoomOut size={14} />
        </button>
        <button onClick={() => { setScale(0.9); setPosition({ x: 0, y: 20 }) }}
          className="w-8 h-8 rounded-lg bg-surface border border-black/[0.1] flex items-center justify-center text-secondary hover:text-primary shadow-sm transition-all">
          <Maximize2 size={14} />
        </button>
      </div>
      <div className="absolute bottom-4 right-4 text-[10px] font-bold text-tertiary bg-surface border border-black/[0.08] px-2 py-1 rounded-lg">
        {Math.round(scale * 100)}%
      </div>
    </div>
  )
}

// ─── NODE DETAIL PANEL ────────────────────────────────────────────
function NodeDetailPanel({ node, onClose, onEdit, onInvite }) {
  const role = ROLE_CONFIG[node.role] || ROLE_CONFIG.seller

  return (
    <div className="absolute right-4 top-4 w-72 bg-surface rounded-[16px] border border-black/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.12)] z-20 overflow-hidden">
      <div className="h-1" style={{ background: role.color }} />
      <div className="p-4">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-[13px] font-bold text-white flex-shrink-0"
            style={{ background: role.color }}>
            {node.name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display font-bold text-[14px] text-primary">{node.name}</div>
            <div className="text-[11px] text-secondary">{node.email}</div>
          </div>
          <button onClick={onClose} className="text-tertiary hover:text-primary flex-shrink-0">
            <X size={14} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { label: 'Leads activos', value: node.stats?.activeLeads || 0, color: 'text-primary' },
            { label: 'Cierres mes',   value: node.stats?.closedThisMonth || 0, color: 'text-green-600' },
            { label: 'Red directa',   value: node.children?.length || 0, color: 'text-blue-600' },
          ].map(s => (
            <div key={s.label} className="text-center p-2 bg-surface-2 rounded-[8px]">
              <div className={clsx('font-display font-bold text-lg', s.color)}>{s.value}</div>
              <div className="text-[9px] text-tertiary">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1.5 text-[11.5px] mb-4">
          <div className="flex items-center justify-between">
            <span className="text-tertiary">Nivel</span>
            <span className="text-primary font-semibold">Nivel {node.level || 0}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-tertiary">Estado</span>
            <span className={clsx('font-semibold', node.active ? 'text-green-600' : 'text-tertiary')}>
              {node.active ? 'Activo' : 'Inactivo'}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button onClick={() => onInvite(node)}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-[8px] bg-green-50 border border-green-200 text-green-700 text-[12px] font-semibold hover:bg-green-100 transition-colors">
            <GitBranch size={13} /> Invitar distribuidor bajo este nodo
          </button>
          <button onClick={() => onEdit(node)}
            className="w-full btn-secondary text-[12px] py-2 flex items-center justify-center gap-1.5">
            <Pencil size={13} /> Editar
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────
export default function Team() {
  const { user, org } = useAuthStore()
  const orgId = org?.id
  const { can, isAdmin, canManageTeam, canSeeFullGenealogy, canInviteMembers } = usePermissions()
  const {
    members, loading, teamStats,
    fullTree, myTree,
    createMember, updateMember, updateMemberPermissions,
    toggleMemberActive, deleteMember,
    createInvite,
  } = useTeam()

  // ── Plan user-limit gate ───────────────────────────────────────
  const maxUsers = org?.maxUsers ?? null
  const atUserLimit = maxUsers !== null && maxUsers !== 999 && members.length >= maxUsers
  const usersRemaining = maxUsers !== null && maxUsers !== 999 ? maxUsers - members.length : null

  const [activeTab, setActiveTab] = useState('members')
  const [search, setSearch] = useState('')
  const [showVendorModal, setShowVendorModal] = useState(false)
  const [showDistributorModal, setShowDistributorModal] = useState(false)
  const [editMember, setEditMember] = useState(null)
  const [selectedNode, setSelectedNode] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  const tree = canSeeFullGenealogy ? fullTree : myTree

  const filteredMembers = members.filter(m => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return m.name?.toLowerCase().includes(q) || m.email?.toLowerCase().includes(q)
  })

  // Si la foto falla, la persona ya quedó guardada: se avisa y se sigue.
  const guardarFoto = async (memberId, file) => {
    if (!file || !memberId) return
    try {
      await updateMember(memberId, { photoURL: await subirFotoPersona(orgId, memberId, file) })
    } catch (e) {
      console.error('[foto]', e)
      toast.error(`La persona se guardó, pero la foto no: ${e.message}`)
    }
  }

  const handleSaveVendor = async (form) => {
    if (editMember) {
      await updateMember(editMember.id, {
        name: form.name, role: form.role,
        type: form.type, inRoundRobin: form.inRoundRobin,
      })
      await updateMemberPermissions(editMember.id, form.permissions)
      await guardarFoto(editMember.id, form.foto)
      toast.success('Vendedor actualizado')
    } else {
      if (atUserLimit) {
        toast.error(`Límite del plan alcanzado (${maxUsers} usuarios)`)
        return
      }
      const nuevoId = await createMember(form)
      await guardarFoto(nuevoId, form.foto)
      toast.success('Vendedor agregado')
    }
  }

  const handleToggle = async (member) => {
    await toggleMemberActive(member.id, !member.active)
    toast.success(member.active ? 'Vendedor desactivado' : 'Vendedor activado')
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    await deleteMember(confirmDelete.id)
    toast.success('Vendedor eliminado')
    setConfirmDelete(null)
  }

  const handleCreateInvite = async (parentId) => {
    return await createInvite(parentId)
  }

  const openEdit = (member) => {
    setEditMember(member)
    setShowVendorModal(true)
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-black/10 border-t-primary rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">

      {/* TOPBAR */}
      <div className="bg-surface border-b border-black/[0.08] px-5 h-[68px] flex items-center gap-3 flex-shrink-0">
        <h1 className="font-display font-bold text-[15px] tracking-tight">Equipo</h1>

        <div className="flex items-center gap-2 ml-1">
          <span className="text-[11px] font-semibold bg-surface-2 border border-black/[0.08] px-2.5 py-1 rounded-full text-secondary">
            {teamStats.active} vendedores activos
          </span>
          {maxUsers !== null && maxUsers !== 999 && (
            <span className={clsx(
              'text-[11px] font-semibold px-2.5 py-1 rounded-full',
              atUserLimit ? 'bg-red-50 text-red-600' : 'bg-surface-2 border border-black/[0.08] text-secondary'
            )}>
              {members.length}/{maxUsers} usuarios del plan
            </span>
          )}
          {teamStats.totalClosedThisMonth > 0 && (
            <span className="text-[11px] font-semibold bg-green-50 text-green-600 px-2.5 py-1 rounded-full">
              {teamStats.totalClosedThisMonth} cierres este mes
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {activeTab === 'members' && (
            <div className="flex items-center gap-2 bg-surface-2 border border-black/[0.08] rounded-[8px] px-3 py-1.5 w-44">
              <Search size={13} className="text-tertiary flex-shrink-0" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Buscar vendedor..."
                className="bg-transparent text-[12.5px] text-primary placeholder-tertiary flex-1 outline-none" />
            </div>
          )}
        </div>
      </div>

      {/* TABS */}
      <div className="flex border-b border-black/[0.08] px-5 bg-surface flex-shrink-0">
        {[
          {
            id: 'members',
            icon: Users,
            label: 'Vendedores',
            desc: 'Tu equipo interno',
          },
          {
            id: 'genealogy',
            icon: GitBranch,
            label: 'Genealogía',
            desc: 'Tu red de distribuidores',
          },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={clsx('flex items-center gap-2 px-1 py-3.5 mr-6 text-[13px] font-semibold border-b-2 transition-all',
              activeTab === tab.id ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-primary')}>
            <tab.icon size={14} />
            <span>{tab.label}</span>
            <span className={clsx('text-[10px] font-normal ml-0.5',
              activeTab === tab.id ? 'text-primary/60' : 'text-tertiary')}>
              — {tab.desc}
            </span>
          </button>
        ))}
      </div>

      {/* CONTENT */}
      <div className="flex-1 overflow-hidden">

        {/* ── MEMBERS TAB ── */}
        {activeTab === 'members' && (
          <div className="h-full flex flex-col overflow-hidden">

            {/* Members topbar */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-black/[0.06] bg-surface flex-shrink-0">
              <div>
                <p className="text-[12.5px] font-semibold text-primary">Vendedores internos</p>
                <p className="text-[11px] text-secondary">
                  Comparten tu CRM — consumen slots de tu plan
                </p>
              </div>
              {(canManageTeam || members.length === 0) && (
                atUserLimit ? (
                  <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-[10px] bg-red-50 border border-red-200">
                    <span className="text-[12px] font-semibold text-red-600">Límite del plan alcanzado ({maxUsers}/{maxUsers})</span>
                  </div>
                ) : (
                  <button onClick={() => { setEditMember(null); setShowVendorModal(true) }}
                    className="btn-primary text-[12.5px] py-1.5 px-3.5 flex items-center gap-1.5">
                    <Plus size={14} strokeWidth={3} color="white" /> Agregar vendedor
                    {usersRemaining !== null && <span className="opacity-70 text-[11px]">({usersRemaining} restante{usersRemaining !== 1 ? 's' : ''})</span>}
                  </button>
                )
              )}
            </div>

            <div className="flex-1 overflow-auto">
              {filteredMembers.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                    <Users size={28} className="text-blue-400" strokeWidth={1.5} />
                  </div>
                  <p className="font-display font-bold text-lg text-primary">Sin vendedores todavía</p>
                  <p className="text-sm text-secondary text-center max-w-xs">
                    Agrega vendedores a tu equipo. Ellos solo verán sus propios leads dentro de tu CRM.
                  </p>
                  {(canManageTeam || members.length === 0) && !atUserLimit && (
                    <button onClick={() => setShowVendorModal(true)} className="btn-primary text-sm py-2 px-4 mt-1 flex items-center gap-1.5">
                      <Plus size={14} strokeWidth={3} color="white" /> Agregar primer vendedor
                    </button>
                  )}
                </div>
              ) : (
                <table className="w-full">
                  <thead className="sticky top-0 bg-surface border-b border-black/[0.08] z-10">
                    <tr>
                      {['Vendedor', 'Rol', 'Tipo', 'Actividad', 'Estado', 'Se unió', 'Acciones'].map(h => (
                        <th key={h} className="text-left text-[11px] font-semibold uppercase tracking-wide text-tertiary px-5 py-3 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMembers.map(member => (
                      <VendorRow key={member.id} member={member}
                        currentUserId={user?.uid}
                        onEdit={openEdit}
                        onToggle={handleToggle}
                        onDelete={setConfirmDelete} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ── GENEALOGY TAB ── */}
        {activeTab === 'genealogy' && (
          <div className="h-full flex flex-col overflow-hidden">

            {/* Genealogy topbar */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-black/[0.06] bg-surface flex-shrink-0">
              <div>
                <p className="text-[12.5px] font-semibold text-primary">Red de distribuidores</p>
                <p className="text-[11px] text-secondary">
                  Cada nodo es un tenant independiente con su propio CRM
                </p>
              </div>
              <button
                onClick={() => setShowDistributorModal(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-[10px] bg-green-500 hover:bg-green-600 text-white text-[12.5px] font-semibold transition-colors">
                <GitBranch size={14} /> Invitar distribuidor
              </button>
            </div>

            {/* Org chart */}
            <div className="flex-1 relative overflow-hidden">
              <OrgChart
                tree={tree}
                onNodeClick={(node) => setSelectedNode(prev => prev?.id === node.id ? null : node)}
              />
              {selectedNode && (
                <NodeDetailPanel
                  node={selectedNode}
                  onClose={() => setSelectedNode(null)}
                  onEdit={(node) => { setSelectedNode(null); openEdit(node) }}
                  onInvite={() => { setSelectedNode(null); setShowDistributorModal(true) }}
                />
              )}
              {!canSeeFullGenealogy && (
                <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-2 bg-surface border border-black/[0.08] rounded-[10px] text-[11.5px] text-secondary shadow-sm">
                  <Shield size={12} className="text-tertiary" />
                  Mostrando solo tu rama
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODALS */}
      {showVendorModal && (
        <VendorModal
          member={editMember}
          members={members}
          onClose={() => { setShowVendorModal(false); setEditMember(null) }}
          onSave={handleSaveVendor}
        />
      )}

      {showDistributorModal && (
        <DistributorInviteModal
          onClose={() => setShowDistributorModal(false)}
          onCreate={() => handleCreateInvite(user?.uid)}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setConfirmDelete(null)} />
          <div className="relative bg-surface rounded-[18px] w-full max-w-sm border border-black/[0.08] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.18)]">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={16} className="text-red-500" />
              <h3 className="font-display font-bold text-[15px]">¿Eliminar vendedor?</h3>
            </div>
            <p className="text-[13px] text-secondary mb-5">
              <strong className="text-primary">{confirmDelete.name}</strong> será eliminado del equipo. Sus leads permanecen en el sistema.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={handleDelete}
                className="flex-1 py-2 px-4 rounded-[10px] bg-red-500 hover:bg-red-600 text-white text-[13px] font-semibold transition-colors">
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
