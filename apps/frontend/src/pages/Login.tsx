/**
 * Login — GroupSync planner sign-in
 */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useMutation } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { authApi } from '@/api/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { scaleIn } from '@/animations/variants'
import { Hotel, AlertCircle, Loader2, ArrowRight } from 'lucide-react'

export default function Login() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: async (data) => {
      if (data.user) {
        setAuth(data.user, data.access, data.refresh)
      } else {
        try {
          const profile = await authApi.getProfile()
          setAuth(profile, data.access, data.refresh)
        } catch {
          setAuth({ email } as any, data.access, data.refresh)
        }
      }
      navigate('/dashboard')
    },
    onError: () => setError('Invalid email or password. Please try again.'),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    mutation.mutate({ email, password })
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Brand panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-primary/5 border-r border-border p-12 relative overflow-hidden">
        {/* Background glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-primary/15 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-purple-500/10 blur-3xl" />
        </div>
        <div className="relative">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="text-xl font-bold">Group<span className="text-primary">Sync</span></span>
          </Link>
        </div>
        <div className="relative space-y-6">
          <h2 className="text-3xl font-bold leading-snug">
            Manage group hotel<br />
            <span className="gradient-text">bookings like a pro.</span>
          </h2>
          <p className="text-muted-foreground leading-relaxed">
            Search TBO's live hotel inventory, create private packages, and let your guests self-book — all from one dashboard.
          </p>
          <div className="space-y-3">
            {[
              'Live TBO hotel room availability',
              'Private links with booking deadline',
              'Real-time inventory dashboard',
              'One-click CSV rooming list export',
            ].map((f) => (
              <div key={f} className="flex items-center gap-2 text-sm">
                <div className="h-5 w-5 rounded-full bg-primary/15 flex items-center justify-center">
                  <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                </div>
                {f}
              </div>
            ))}
          </div>
        </div>
        <div className="relative flex items-center gap-3 text-sm text-muted-foreground">
          <Hotel className="h-4 w-4" />
          Powered by TBO Holidays Hotel API V2.1
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        {/* Mobile logo */}
        <div className="mb-8 flex items-center gap-2 lg:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="white" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-lg font-bold">Group<span className="text-primary">Sync</span></span>
        </div>

        <motion.div
          variants={scaleIn}
          initial="initial"
          animate="animate"
          className="w-full max-w-sm"
        >
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold">Welcome back</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sign in to your GroupSync account</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Email</label>
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Password</label>
              <Input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-10"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-10 gap-2"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Signing in...</>
              ) : (
                <>Sign In <ArrowRight className="h-4 w-4" /></>
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            No account?{' '}
            <Link to="/register" className="font-medium text-primary hover:underline">
              Create one free
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  )
}
