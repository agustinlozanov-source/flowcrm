import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useAuth } from '@/hooks/useAuth'

import ProtectedRoute from '@/components/auth/ProtectedRoute'
import AppLayout from '@/components/layout/AppLayout'

import Login from '@/pages/Login'
import Register from '@/pages/Register'
import DistribuidorLoginPage from '@/pages/DistribuidorLoginPage'
import Pipeline from '@/pages/Pipeline'
import Superadmin from '@/pages/Superadmin'
import ComponentsPreview from '@/features/crm-v2/preview/ComponentsPreview'
import PipelineV2 from '@/features/crm-v2/views/PipelineV2'
import ActividadV2 from '@/features/crm-v2/views/ActividadV2'
import ReunionesV2 from '@/features/crm-v2/views/ReunionesV2'
import InboxV2 from '@/features/crm-v2/views/InboxV2'
import Setup from '@/pages/Setup'
import Agent from '@/pages/Agent'
import Contacts from '@/pages/Contacts'
import ProductCatalog from '@/pages/ProductCatalog'
import Meetings from '@/pages/Meetings'
import Import from '@/pages/Import'
import Analytics from '@/pages/Analytics'
import ContentStudio from '@/pages/ContentStudio'
import MarcaPersonal from '@/pages/MarcaPersonal'
import Goals from '@/pages/Goals'
import Pipa from '@/pages/Pipa'
import Trafficker from '@/pages/Trafficker'
import Scorecard from '@/pages/Scorecard'
import Prospeccion from '@/pages/Prospeccion'
import InvitacionPublica from '@/pages/InvitacionPublica'
import PropuestaPublica from '@/pages/PropuestaPublica'
import Presentador from '@/features/demo/Presentador'
import { MuestraLaminas, MuestraPantalla } from '@/features/demo/Muestra'
import LandingPages from '@/pages/LandingPages'
import Inbox from '@/pages/Inbox'
import ClientPortal from '@/pages/ClientPortal'
import Team from '@/pages/Team'
import Settings from '@/pages/Settings'
import JoinPage from '@/pages/JoinPage'

import WelcomeForm from '@/pages/WelcomeForm'
import DiagnosticoForm from '@/pages/DiagnosticoForm'
import CompanyProfileForm from '@/pages/CompanyProfileForm'
import DistribuidoresPage from '@/pages/DistribuidoresPage'
import RegistroDistribuidorPage from '@/pages/RegistroDistribuidorPage'
import PortalDistribuidorPage from '@/pages/PortalDistribuidorPage'

export default function App() {
  useAuth() // singleton — inicializa onAuthStateChanged una sola vez

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            borderRadius: '10px',
            border: '1px solid rgba(0,0,0,0.08)',
            boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
          },
        }}
      />

      <Routes>
        {/* Public */}
        {/* Preview de componentes del rediseño del pipeline (Fase 1).
            Fuera del layout del CRM a propósito: es tema oscuro y aislado. */}
        <Route path="/dev/pipeline-components" element={<ComponentsPreview />} />
        {import.meta.env.DEV && <Route path="/dev/laminas" element={<MuestraLaminas />} />}
        {import.meta.env.DEV && <Route path="/dev/presentar" element={<Presentador />} />}
        {import.meta.env.DEV && <Route path="/dev/pantalla" element={<MuestraPantalla />} />}
        <Route path="/pipeline-v2" element={<Navigate to="/pipeline" replace />} />
        <Route path="/reuniones-v2" element={<ReunionesV2 />} />
        <Route path="/inbox-v2" element={<InboxV2 />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/distribuidor-login" element={<DistribuidorLoginPage />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/welcome" element={<WelcomeForm />} />
        <Route path="/diagnostico" element={<DiagnosticoForm />} />
        <Route path="/perfil" element={<CompanyProfileForm />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/distribuidores" element={<DistribuidoresPage />} />
        <Route path="/unirse" element={<RegistroDistribuidorPage />} />
        <Route path="/portal-distribuidor" element={
          <ProtectedRoute>
            <PortalDistribuidorPage />
          </ProtectedRoute>
        } />

        {/* La pestaña de quien presenta el demo: fuera del marco de la app,
            para que el guion tenga toda la pantalla. */}
        <Route path="/presentar" element={<ProtectedRoute><Presentador /></ProtectedRoute>} />

        {/* Protected app */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/pipeline" replace />} />
          {/* El board nuevo es el oficial. El anterior queda accesible unos
              dias en /pipeline-clasico por si hay que volver con el equipo
              trabajando; cuando sobre confianza, se borra. */}
          <Route path="pipeline" element={<PipelineV2 />} />
          <Route path="actividad" element={<ActividadV2 />} />
          <Route path="pipeline-clasico" element={<Pipeline />} />
          <Route path="leads" element={<Contacts />} />
          <Route path="products" element={<ProductCatalog />} />
          <Route path="agent" element={<Agent />} />
          <Route path="meetings" element={<Meetings />} />
          <Route path="import" element={<Import />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="content" element={<ContentStudio />} />
          <Route path="marcas" element={<MarcaPersonal />} />
          <Route path="goals" element={<Goals />} />
          <Route path="pipa" element={<Pipa />} />
          <Route path="trafficker" element={<Trafficker />} />
          <Route path="scorecard" element={<Scorecard />} />
          <Route path="prospeccion" element={<Prospeccion />} />
          <Route path="landing" element={<LandingPages />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="team" element={<Team />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Superadmin */}
        <Route path="/superadmin" element={<Superadmin />} />

        {/* Public Portal */}
        <Route path="/portal" element={<ClientPortal />} />

        {/* La invitación que abre un médico prospecto: sin sesión. */}
        <Route path="/invitacion/:orgId/:id" element={<InvitacionPublica />} />

        {/* La propuesta que le llega al médico al colgar la demo: sin sesión. */}
        <Route path="/propuesta/:orgId/:id" element={<PropuestaPublica />} />

        {/* Catch all */}
        <Route path="*" element={<Navigate to="/pipeline" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
