/**
 * GuestMicrosite — Public landing page for event guests
 * Accessible via private link /e/:privateLink
 */
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { CalendarDays, MapPin, Users, CheckCircle, AlertTriangle, Loader2 } from 'lucide-react'
import { guestApi, type Package } from '@/api/groupsync'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { staggerContainer, staggerItem } from '@/animations/variants'

function MealBadge({ meal }: { meal: string }) {
  return (
    <span className="rounded-full bg-blue-50 text-blue-700 px-2 py-0.5 text-xs">
      {meal.replace(/_/g, ' ')}
    </span>
  )
}

function PackageCard({
  pkg,
  onSelect,
}: {
  pkg: Package
  onSelect: (pkg: Package) => void
}) {
  const atPropertySupplements = pkg.supplements?.filter((s) => s.Type === 'AtProperty') ?? []

  return (
    <motion.div variants={staggerItem}>
      <Card className={pkg.is_sold_out ? 'opacity-60' : 'hover:shadow-md transition-shadow'}>
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">{pkg.name}</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">{pkg.tbo_room_name}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold">₹{parseFloat(pkg.selling_price).toLocaleString()}</p>
              <p className="text-xs text-muted-foreground">per room</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <MealBadge meal={pkg.meal_type || 'Room Only'} />
            {pkg.is_refundable ? (
              <span className="rounded-full bg-green-50 text-green-700 px-2 py-0.5 text-xs flex items-center gap-1">
                <CheckCircle className="h-3 w-3" /> Refundable
              </span>
            ) : (
              <span className="rounded-full bg-orange-50 text-orange-600 px-2 py-0.5 text-xs">
                Non-refundable
              </span>
            )}
          </div>

          {pkg.inclusion && (
            <p className="text-xs text-muted-foreground">{pkg.inclusion}</p>
          )}

          {atPropertySupplements.length > 0 && (
            <div className="rounded-md bg-amber-50 border border-amber-200 p-2">
              <p className="text-xs font-medium text-amber-800 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Charges payable at hotel:
              </p>
              {atPropertySupplements.map((s, i) => (
                <p key={i} className="text-xs text-amber-700 mt-0.5">• {s.Description}</p>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {pkg.is_sold_out
                ? 'Sold out'
                : `${pkg.available_rooms} of ${pkg.max_rooms} rooms left`}
            </span>
            <Button
              size="sm"
              disabled={pkg.is_sold_out}
              onClick={() => onSelect(pkg)}
            >
              {pkg.is_sold_out ? 'Sold Out' : 'Book Now'}
            </Button>
          </div>

          {/* Progress bar */}
          {!pkg.is_sold_out && pkg.max_rooms > 0 && (
            <div className="h-1 rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(pkg.booked_rooms / pkg.max_rooms) * 100}%` }}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

export default function GuestMicrosite() {
  const { privateLink } = useParams<{ privateLink: string }>()
  const navigate = useNavigate()

  const { data, isLoading, error } = useQuery({
    queryKey: ['guest-event', privateLink],
    queryFn: () => guestApi.getEvent(privateLink!),
    retry: false,
  })

  const handleSelectPackage = (pkg: Package) => {
    navigate(`/e/${privateLink}/book`, { state: { pkg } })
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error) {
    const isExpired = (error as { response?: { status: number } }).response?.status === 410
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <AlertTriangle className="h-12 w-12 text-muted-foreground/40" />
        <h1 className="text-xl font-bold">
          {isExpired ? 'This booking link has expired' : 'Event not found'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isExpired
            ? 'The booking deadline for this event has passed.'
            : 'This link may be invalid or the event is no longer available.'}
        </p>
      </div>
    )
  }

  if (!data) return null

  const { event, hotel_images, hotel_description } = data
  const packages = event.packages ?? []

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="relative bg-gradient-to-br from-primary/10 to-primary/5 border-b">
        {hotel_images.length > 0 && (
          <div className="absolute inset-0 overflow-hidden opacity-20">
            <img src={hotel_images[0]} alt="" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="relative mx-auto max-w-4xl px-4 py-12">
          <h1 className="text-3xl font-bold">{event.name}</h1>
          {event.venue_name && (
            <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="h-4 w-4" /> {event.venue_name}
            </p>
          )}
          <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
            <CalendarDays className="h-4 w-4" />
            {event.start_date} → {event.end_date}
          </p>
          {event.description && (
            <p className="mt-3 text-sm text-muted-foreground max-w-xl">{event.description}</p>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-8 space-y-8">
        {/* Hotel images */}
        {hotel_images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {hotel_images.slice(0, 5).map((url, i) => (
              <img
                key={i}
                src={url}
                alt=""
                className="h-32 w-48 rounded-md object-cover shrink-0"
              />
            ))}
          </div>
        )}

        {hotel_description && (
          <p className="text-sm text-muted-foreground">{hotel_description}</p>
        )}

        {/* Packages */}
        <div>
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-semibold">Available Packages</h2>
          </div>
          {packages.length === 0 ? (
            <p className="text-muted-foreground text-sm">No packages available at this time.</p>
          ) : (
            <motion.div
              className="grid gap-4 sm:grid-cols-2"
              variants={staggerContainer}
              initial="initial"
              animate="animate"
            >
              {packages.map((pkg) => (
                <PackageCard key={pkg.id} pkg={pkg} onSelect={handleSelectPackage} />
              ))}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}
