/**
 * EventDashboard — Planner view for a specific event
 * Shows inventory stats, package breakdown, and guest/booking list
 */
import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Copy, ExternalLink, Download, Users, Package, TrendingUp,
  CheckCircle, XCircle, AlertCircle, Loader2, Search, UserPlus, X,
} from 'lucide-react'
import { eventsApi, bookingsApi, type Booking, type DashboardData } from '@/api/groupsync'
import Navbar from '@/components/layout/Navbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { staggerContainer, staggerItem } from '@/animations/variants'
import { useToast } from '@/components/ui/toaster'

function StatusBadge({ status }: { status: Booking['booking_status'] }) {
  const cfg = {
    confirmed: { icon: CheckCircle, cls: 'text-green-600', label: 'Confirmed' },
    cancelled: { icon: XCircle, cls: 'text-red-500', label: 'Cancelled' },
    cancel_pending: { icon: AlertCircle, cls: 'text-yellow-500', label: 'Cancel Pending' },
  }[status] ?? { icon: AlertCircle, cls: 'text-muted-foreground', label: status }

  const Icon = cfg.icon
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${cfg.cls}`}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </span>
  )
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string | number; icon: React.ElementType }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-4">
        <Icon className="h-8 w-8 text-muted-foreground/60" />
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function PackageInventoryRow({ stat }: { stat: DashboardData['package_stats'][0] }) {
  const pct = stat.max_rooms > 0 ? (stat.booked_rooms / stat.max_rooms) * 100 : 0
  return (
    <div className="flex items-center gap-4 py-2">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{stat.name}</p>
        <p className="text-xs text-muted-foreground truncate">{stat.tbo_room_name}</p>
      </div>
      <div className="text-right text-sm shrink-0">
        <p className="font-medium">{stat.booked_rooms} / {stat.max_rooms}</p>
        <p className="text-xs text-muted-foreground">{stat.available_rooms} left</p>
      </div>
      <div className="w-20 shrink-0">
        <div className="h-1.5 rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function BookingRow({
  booking,
  onCancel,
  cancelling,
}: {
  booking: Booking
  onCancel: (id: string) => void
  cancelling: boolean
}) {
  return (
    <tr className="border-b last:border-0">
      <td className="py-3 pr-4 text-sm">{booking.guest_email}</td>
      <td className="py-3 pr-4 text-sm">{booking.package_name}</td>
      <td className="py-3 pr-4 text-sm">{booking.num_rooms}R</td>
      <td className="py-3 pr-4 text-sm font-mono text-xs">
        {booking.tbo_confirmation_number || '—'}
      </td>
      <td className="py-3 pr-4">
        <StatusBadge status={booking.booking_status} />
      </td>
      <td className="py-3 text-xs text-muted-foreground">
        {new Date(booking.created_at).toLocaleDateString()}
      </td>
      <td className="py-3 pl-2">
        {booking.booking_status === 'confirmed' && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-destructive hover:text-destructive"
            disabled={cancelling}
            onClick={() => onCancel(booking.id)}
          >
            {cancelling ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Cancel'}
          </Button>
        )}
      </td>
    </tr>
  )
}

export default function EventDashboard() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showInvitePanel, setShowInvitePanel] = useState(false)
  const [inviteText, setInviteText] = useState('')

  const { data, isLoading, error } = useQuery({
    queryKey: ['event-dashboard', id],
    queryFn: () => eventsApi.dashboard(id!),
    refetchInterval: 10_000,
  })

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onMutate: (bookingId) => setCancellingId(bookingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event-dashboard', id] })
      toast.success('Booking cancelled', 'The booking has been cancelled and inventory restored.')
    },
    onError: () => {
      toast.error('Cancel failed', 'Could not cancel this booking. Please try again.')
    },
    onSettled: () => setCancellingId(null),
  })

  const inviteMutation = useMutation({
    mutationFn: (guests: { name: string; email: string }[]) =>
      eventsApi.invite(id!, guests),
    onSuccess: (result) => {
      toast.success(
        'Invites sent',
        `${result.created} new guest${result.created !== 1 ? 's' : ''} added, ${result.updated} updated.`
      )
      setShowInvitePanel(false)
      setInviteText('')
    },
    onError: () => {
      toast.error('Invite failed', 'Could not send invites. Please try again.')
    },
  })

  const handleInviteSubmit = () => {
    const lines = inviteText.split('\n').map((l) => l.trim()).filter(Boolean)
    const guests = lines.flatMap((line) => {
      const parts = line.split(',').map((s) => s.trim())
      if (parts.length >= 2) {
        const [name, email] = parts
        if (name && email.includes('@')) return [{ name, email }]
      }
      return []
    })
    if (guests.length === 0) {
      toast.error('No valid guests', 'Format: Name, email@example.com — one per line.')
      return
    }
    inviteMutation.mutate(guests)
  }

  const copyLink = () => {
    if (!data) return
    const link = `${window.location.origin}/e/${data.event.private_link}`
    navigator.clipboard.writeText(link)
    toast.success('Link copied!', 'Share this private link with your guests.')
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </main>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-5xl px-4 py-8">
          <p className="text-destructive">Failed to load event dashboard.</p>
          <Button asChild variant="ghost" className="mt-2">
            <Link to="/dashboard">← Back to Events</Link>
          </Button>
        </main>
      </div>
    )
  }

  const { event, package_stats, total_bookings, total_revenue, bookings } = data

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="h-7 px-2">
                <Link to="/dashboard">← Events</Link>
              </Button>
            </div>
            <h1 className="text-2xl font-bold mt-1">{event.name}</h1>
            {event.venue_name && <p className="text-muted-foreground text-sm">{event.venue_name}</p>}
            <p className="text-sm text-muted-foreground mt-0.5">
              {event.start_date} → {event.end_date}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={copyLink}>
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              Copy Link
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowInvitePanel(true)}>
              <UserPlus className="mr-1.5 h-3.5 w-3.5" />
              Invite Guests
            </Button>
            {event.status === 'live' && (
              <Button asChild size="sm" variant="outline">
                <a href={`/e/${event.private_link}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Guest View
                </a>
              </Button>
            )}
            <Button asChild size="sm" variant="outline">
              <a href={`/api/events/${event.id}/export/`} download>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
              </a>
            </Button>
          </div>
        </div>

        {/* Stats */}
        <motion.div
          className="grid gap-4 sm:grid-cols-3"
          variants={staggerContainer}
          initial="initial"
          animate="animate"
        >
          <motion.div variants={staggerItem}>
            <StatCard label="Total Bookings" value={total_bookings} icon={Users} />
          </motion.div>
          <motion.div variants={staggerItem}>
            <StatCard label="Packages" value={package_stats.length} icon={Package} />
          </motion.div>
          <motion.div variants={staggerItem}>
            <StatCard
              label="Total Revenue"
              value={`₹${Number(total_revenue).toLocaleString()}`}
              icon={TrendingUp}
            />
          </motion.div>
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Inventory table */}
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Inventory</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              {package_stats.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">No packages yet.</p>
              ) : (
                package_stats.map((s) => <PackageInventoryRow key={s.id} stat={s} />)
              )}
            </CardContent>
          </Card>

          {/* Bookings table */}
          <Card className="lg:col-span-3">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">Bookings ({bookings.length})</CardTitle>
                <div className="relative w-44">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    className="h-7 pl-8 text-xs"
                    placeholder="Search guests..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {bookings.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">No bookings yet.</p>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-xs text-muted-foreground">
                      <th className="pb-2 pr-4 font-medium">Guest</th>
                      <th className="pb-2 pr-4 font-medium">Package</th>
                      <th className="pb-2 pr-4 font-medium">Rooms</th>
                      <th className="pb-2 pr-4 font-medium">Confirmation</th>
                      <th className="pb-2 pr-4 font-medium">Status</th>
                      <th className="pb-2 font-medium">Date</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {bookings
                      .filter((b) =>
                        !search ||
                        b.guest_email.toLowerCase().includes(search.toLowerCase()) ||
                        b.package_name?.toLowerCase().includes(search.toLowerCase()) ||
                        b.tbo_confirmation_number?.toLowerCase().includes(search.toLowerCase())
                      )
                      .map((b) => (
                        <BookingRow
                          key={b.id}
                          booking={b}
                          onCancel={cancelMutation.mutate}
                          cancelling={cancellingId === b.id}
                        />
                      ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Invite Guests Panel */}
      {showInvitePanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Invite Guests</CardTitle>
                <button
                  className="rounded p-1 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowInvitePanel(false)}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                One guest per line: <span className="font-mono">Name, email@example.com</span>
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              <textarea
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[140px] font-mono"
                placeholder={"Jane Smith, jane@example.com\nJohn Doe, john@example.com"}
                value={inviteText}
                onChange={(e) => setInviteText(e.target.value)}
              />
              <Button
                className="w-full"
                disabled={!inviteText.trim() || inviteMutation.isPending}
                onClick={handleInviteSubmit}
              >
                {inviteMutation.isPending ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...</>
                ) : (
                  <><UserPlus className="mr-2 h-4 w-4" /> Send Invites</>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
