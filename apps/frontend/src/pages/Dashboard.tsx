import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Calendar, Users, ExternalLink, Clock, Sparkles, Trash2, Loader2 } from 'lucide-react'
import { eventsApi, type Event } from '@/api/groupsync'
import Navbar from '@/components/layout/Navbar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { staggerContainer, staggerItem } from '@/animations/variants'
import EventIngestModal from '@/components/EventIngestModal'

function StatusBadge({ status }: { status: Event['status'] }) {
  const colors: Record<string, string> = {
    draft: 'bg-yellow-100 text-yellow-800',
    live: 'bg-green-100 text-green-800',
    expired: 'bg-gray-100 text-gray-500',
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${colors[status] ?? ''}`}>
      {status}
    </span>
  )
}

function EventCard({ event, onDelete, isDeleting }: { event: Event; onDelete: (id: string) => void; isDeleting: boolean }) {
  return (
    <motion.div variants={staggerItem}>
      <Card className="hover:shadow-md transition-shadow relative group">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base leading-tight pr-6">{event.name}</CardTitle>
            <StatusBadge status={event.status} />
          </div>
          {event.venue_name && (
            <p className="text-sm text-muted-foreground">{event.venue_name}</p>
          )}
          <button
            onClick={() => onDelete(event.id)}
            disabled={isDeleting}
            className="absolute top-3 right-3 p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
            title="Delete event"
          >
            {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" />
            {event.start_date} → {event.end_date}
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span>{event.package_count ?? 0} packages</span>
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {event.booking_count ?? 0} bookings
            </span>
          </div>
          {event.status === 'live' && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              Expires: {new Date(event.validity_date).toLocaleDateString()}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <Button asChild size="sm" className="flex-1">
              <Link to={`/dashboard/event/${event.id}`}>Manage</Link>
            </Button>
            {event.status === 'live' && (
              <Button asChild size="sm" variant="outline">
                <a href={`/e/${event.private_link}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}

export default function Dashboard() {
  const [showIngest, setShowIngest] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data: events, isLoading, error } = useQuery({
    queryKey: ['events'],
    queryFn: eventsApi.list,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => eventsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] })
      setDeletingId(null)
    },
    onError: () => {
      setDeletingId(null)
      alert('Failed to delete event')
    }
  })

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this event? This action cannot be undone.')) {
      setDeletingId(id)
      deleteMutation.mutate(id)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Events</h1>
            <p className="text-sm text-muted-foreground">Manage your group travel events</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setShowIngest(true)}
              className="gap-2"
            >
              <Sparkles className="h-4 w-4 text-primary" />
              Import from Document
            </Button>
            <Button asChild>
              <Link to="/dashboard/create">
                <Plus className="mr-2 h-4 w-4" />
                New Event
              </Link>
            </Button>
          </div>
        </div>

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
            Failed to load events. Please refresh.
          </div>
        )}

        {events && events.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Calendar className="mb-4 h-12 w-12 text-muted-foreground/40" />
            <h2 className="text-lg font-medium">No events yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Create your first group travel event to get started.
            </p>
            <div className="mt-4 flex gap-3">
              <Button variant="outline" onClick={() => setShowIngest(true)} className="gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Import from Document
              </Button>
              <Button asChild>
                <Link to="/dashboard/create">Create Event</Link>
              </Button>
            </div>
          </div>
        )}

        {events && events.length > 0 && (
          <motion.div
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            variants={staggerContainer}
            initial="initial"
            animate="animate"
          >
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onDelete={handleDelete}
                isDeleting={deletingId === event.id}
              />
            ))}
          </motion.div>
        )}
      </main>

      {showIngest && <EventIngestModal onClose={() => setShowIngest(false)} />}
    </div>
  )
}
