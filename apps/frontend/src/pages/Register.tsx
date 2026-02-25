/**
 * Register — GroupSync planner account creation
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
import { AlertCircle, Loader2, ArrowRight } from 'lucide-react'

export default function Register() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [form, setForm] = useState({
    email: '',
    password: '',
    password_confirm: '',
    first_name: '',
    last_name: '',
  })
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: authApi.register,
    onSuccess: (data) => {
      setAuth(data.user, data.tokens.access, data.tokens.refresh)
      navigate('/dashboard')
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'Registration failed. Please try again.')
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.password_confirm) {
      setError('Passwords do not match.')
      return
    }
    mutation.mutate(form)
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      {/* Logo at top for all screens */}
      <div className="absolute top-6 left-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="white" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-base font-bold">Group<span className="text-primary">Sync</span></span>
        </Link>
      </div>

      <motion.div
        variants={scaleIn}
        initial="initial"
        animate="animate"
        className="w-full max-w-md"
      >
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold">Create your account</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Start managing group hotel bookings with GroupSync
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">First name</label>
              <Input placeholder="Jane" value={form.first_name} onChange={set('first_name')} className="h-10" />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Last name</label>
              <Input placeholder="Smith" value={form.last_name} onChange={set('last_name')} className="h-10" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Email *</label>
            <Input
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={set('email')}
              required
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Password *</label>
            <Input
              type="password"
              placeholder="min. 8 characters"
              value={form.password}
              onChange={set('password')}
              required
              minLength={8}
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Confirm Password *</label>
            <Input
              type="password"
              placeholder="repeat password"
              value={form.password_confirm}
              onChange={set('password_confirm')}
              required
              minLength={8}
              className="h-10"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <Button type="submit" className="w-full h-10 gap-2" disabled={mutation.isPending}>
            {mutation.isPending ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Creating account...</>
            ) : (
              <>Create Account <ArrowRight className="h-4 w-4" /></>
            )}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  )
}
