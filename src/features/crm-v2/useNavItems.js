/* Filtra la navegación del diseño nuevo con las mismas tres reglas que usa la
 * sidebar actual, para que no muestre de más:
 *
 *   moduleId    — módulos que la organización contrató
 *   addon       — extras que se cobran aparte del plan
 *   permission  — permisos del usuario
 *   featureFlag — interruptor global
 *
 * Sin esto la sidebar nueva le enseñaba a todos los clientes las catorce
 * pantallas, incluidas las que no pagaron.
 */
import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuthStore } from '@/store/authStore'
import { usePermissions } from '@/hooks/usePermissions'
import { NAV_GROUPS } from './components/Sidebar'

// Las puertas de cada item, copiadas de AppLayout para que las dos sidebars
// decidan igual.
const GATES = {
  pipeline:       { moduleId: 'pipeline' },
  conversaciones: { moduleId: 'inbox' },
  // Sin puerta propia: la actividad es del mismo trabajo que el embudo, y
  // cobrarla aparte dejaria la mitad del seguimiento sin dueno.
  actividad:      { moduleId: 'pipeline' },
  reuniones:      { moduleId: 'meetings' },
  contactos:      { moduleId: 'leads' },
  catalogo:       { moduleId: 'products' },
  agente:         { moduleId: 'agent', permission: 'can_configure_agent' },
  equipo:         { moduleId: 'team' },
  importar:       { moduleId: 'import', featureFlag: 'import' },
  reportes:       { moduleId: 'analytics', permission: 'can_see_team_reports' },
  contenido:      { moduleId: 'content' },
  // Extra, no módulo de plan: se vende aparte y se enciende organización por
  // organización desde el Superadmin. Sin permiso encima, porque el permiso
  // decide cuántas marcas ve cada quien, no si entra: un socio tiene que
  // poder ver la suya.
  marcas:         { addon: 'brands' },
  landing:        { moduleId: 'landing', featureFlag: 'landing' },
  metas:          { moduleId: 'goals' },
  // Extra, igual que Marca Personal: se enciende organizacion por
  // organizacion desde el Superadmin. El marco de producto no es parte del
  // CRM que compro un cliente para vender.
  pipa:           { addon: 'pipa' },
  // Extra tambien: publicar a las redes del cliente no es parte del CRM que
  // compro para vender, y se enciende organizacion por organizacion.
  trafficker:     { addon: 'trafficker' },
  // Extra que se cobra aparte: el análisis profundo del periodo y la lectura
  // de todas las conversaciones.
  scorecard:      { addon: 'scorecard' },
  // Extra por ahora: la base de prospección vive aparte de los leads hasta
  // que la v2 traiga los contactos sin embudo.
  prospeccion:    { addon: 'prospeccion' },
  ajustes:        {},
}

export function useNavItems() {
  const { org } = useAuthStore()
  const { can } = usePermissions()
  const [flags, setFlags] = useState({})

  useEffect(() => {
    const unsub = onSnapshot(doc(db, '_global_config', 'feature_flags'), snap => {
      if (snap.exists()) setFlags(snap.data())
    })
    return unsub
  }, [])

  const modules = org?.modules
  const addons = org?.addons || []

  const visible = item => {
    const gate = GATES[item.id] || {}
    if (gate.featureFlag && flags[gate.featureFlag] === false) return false
    if (gate.addon && !addons.includes(gate.addon)) return false
    if (modules?.length > 0 && gate.moduleId && !modules.includes(gate.moduleId)) return false
    if (gate.permission && !can(gate.permission)) return false
    return true
  }

  return NAV_GROUPS
    .map(g => ({ ...g, items: g.items.filter(visible) }))
    .filter(g => g.items.length > 0)
}
