import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import Home from '@/pages/Home'
import Login from '@/pages/Login'
import Register from '@/pages/Register'
import Dashboard from '@/pages/Dashboard'
import CreateEvent from '@/pages/CreateEvent'
import EventDashboard from '@/pages/EventDashboard'
import GuestMicrosite from '@/pages/GuestMicrosite'
import BookingForm from '@/pages/BookingForm'
import BookingConfirmation from '@/pages/BookingConfirmation'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />
}

export default function AppRouter() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* Planner (auth required) */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/create"
        element={
          <ProtectedRoute>
            <CreateEvent />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/event/:id"
        element={
          <ProtectedRoute>
            <EventDashboard />
          </ProtectedRoute>
        }
      />

      {/* Guest microsite (public, link-gated) */}
      <Route path="/e/:privateLink" element={<GuestMicrosite />} />
      <Route path="/e/:privateLink/book" element={<BookingForm />} />
      <Route path="/e/:privateLink/confirm/:bookingId" element={<BookingConfirmation />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
