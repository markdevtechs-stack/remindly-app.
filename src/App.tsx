import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Suspense, lazy } from 'react'
import { AuthProvider, useAuth } from './state/auth'
import { StoreProvider, UiProvider } from './state/app'
import { Shell } from './components/Shell'
import { Skeleton } from './components/ui'
import HomePage from './pages/Home'
import LoginPage from './pages/Login'

const AboutPage = lazy(() => import('./pages/About'))
const SchedulePage = lazy(() => import('./pages/Schedule'))
const NotificationsPage = lazy(() => import('./pages/Notifications'))
const StatsPage = lazy(() => import('./pages/Stats'))
const PlanPage = lazy(() => import('./pages/Plan'))
const SettingsPage = lazy(() => import('./pages/Settings'))
const RemindersPage = lazy(() => import('./pages/Reminders'))
const ProfilePage = lazy(() => import('./pages/Profile'))
const AppDetailPage = lazy(() => import('./pages/AppDetail'))
const EventDetailPage = lazy(() => import('./pages/EventDetail'))

function Gate() {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  if (pathname === '/about') return <Suspense fallback={null}><AboutPage /></Suspense>
  if (loading) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-6">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24" />
      </div>
    )
  }
  if (!user) return <LoginPage />
  return (
    <StoreProvider user={user}>
      <UiProvider>
        <Suspense fallback={<div className="p-6"><Skeleton className="h-8 w-40" /></div>}>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<HomePage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="reminders" element={<RemindersPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="plan" element={<PlanPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="apps/:provider" element={<AppDetailPage />} />
              <Route path="event/:id" element={<EventDetailPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </UiProvider>
    </StoreProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  )
}
