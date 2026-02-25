import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { useAuthStore } from '@/stores/authStore'
import { authApi } from '@/api/auth'
import { healthApi } from '@/api/health'
import Navbar from '@/components/layout/Navbar'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { staggerContainer, staggerItem } from '@/animations/variants'

function StatusBadge({ status }: { status: string }) {
  const ok = status === 'ok'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${ok
          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
          : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
        }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-green-500' : 'bg-red-500'}`} />
      {status}
    </span>
  )
}

export default function Dashboard() {
  const user = useAuthStore((s) => s.user)

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: authApi.getProfile,
    initialData: user ?? undefined,
  })

  const { data: health, isLoading: healthLoading } = useQuery({
    queryKey: ['health'],
    queryFn: healthApi.check,
    refetchInterval: 30_000,
  })

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-12">
        <motion.div variants={staggerContainer} initial="initial" animate="animate" className="space-y-8">
          <motion.div variants={staggerItem}>
            <h1 className="text-3xl font-bold">
              Welcome, {profile?.full_name || profile?.email}
            </h1>
            <p className="mt-1 text-muted-foreground">Your FORGE dashboard</p>
          </motion.div>

          <motion.div variants={staggerItem} className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Profile</CardTitle>
                <CardDescription>Your account information</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Email</span>
                  <span>{profile?.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name</span>
                  <span>{profile?.full_name || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Member since</span>
                  <span>
                    {profile?.date_joined ? new Date(profile.date_joined).toLocaleDateString() : '—'}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>System Health</CardTitle>
                <CardDescription>
                  {healthLoading ? 'Checking...' : health ? `Status: ${health.status}` : 'Unavailable'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {health?.services &&
                  Object.entries(health.services).map(([svc, status]) => (
                    <div key={svc} className="flex items-center justify-between">
                      <span className="capitalize text-muted-foreground">{svc}</span>
                      <StatusBadge status={status} />
                    </div>
                  ))}
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </main>
    </div>
  )
}
