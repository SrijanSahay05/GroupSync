/**
 * BookingConfirmation — Guest sees TBO confirmation number after booking
 * /e/:privateLink/confirm/:bookingId
 */
import { useParams, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { CheckCircle, Loader2, AlertTriangle, Copy, CalendarDays, Hotel } from 'lucide-react'
import { useState, useEffect } from 'react'
import { guestApi } from '@/api/groupsync'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { scaleIn } from '@/animations/variants'

// Simple particle confetti using CSS
function Confetti() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 30 }).map((_, i) => {
        const colors = ['bg-primary', 'bg-purple-400', 'bg-blue-400', 'bg-green-400', 'bg-yellow-400', 'bg-pink-400']
        const color = colors[i % colors.length]
        const left = `${Math.random() * 100}%`
        const delay = `${Math.random() * 2}s`
        const dur = `${2 + Math.random() * 2}s`
        return (
          <motion.div
            key={i}
            className={`absolute h-2 w-2 rounded-full ${color} opacity-80`}
            style={{ left, top: '-8px' }}
            animate={{ y: ['0vh', '110vh'], rotate: [0, 360 * (Math.random() > 0.5 ? 1 : -1)], opacity: [1, 0.8, 0] }}
            transition={{ duration: parseFloat(dur), delay: parseFloat(delay), ease: 'easeIn' }}
          />
        )
      })}
    </div>
  )
}

export default function BookingConfirmation() {
  const { privateLink, bookingId } = useParams<{ privateLink: string; bookingId: string }>()
  const location = useLocation()
  const [copied, setCopied] = useState(false)
  const [showConfetti, setShowConfetti] = useState(true)

  useEffect(() => {
    const t = setTimeout(() => setShowConfetti(false), 3000)
    return () => clearTimeout(t)
  }, [])

  // Prefer router state (instant), fall back to API fetch
  const stateData = location.state?.confirmationData as
    | {
      booking_id: string
      confirmation_number: string
      total_fare: number
      event_name: string
      package_name: string
    }
    | undefined

  const { data: bookingData, isLoading, error } = useQuery({
    queryKey: ['guest-booking', privateLink, bookingId],
    queryFn: () => guestApi.getBookingConfirmation(privateLink!, bookingId!),
    enabled: !stateData,
  })

  const confirmationNumber = stateData?.confirmation_number ?? bookingData?.tbo_confirmation_number ?? ''
  const eventName = stateData?.event_name ?? bookingData?.event_name ?? ''
  const packageName = stateData?.package_name ?? bookingData?.package_name ?? ''
  const totalFare = stateData?.total_fare ?? bookingData?.total_fare ?? 0

  const copy = () => {
    navigator.clipboard.writeText(confirmationNumber)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error && !stateData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-muted-foreground/40" />
        <p className="text-lg font-medium">Unable to load confirmation</p>
        <p className="text-sm text-muted-foreground">Please check your email for booking details.</p>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-background">
      {showConfetti && <Confetti />}

      <div className="relative z-10 mx-auto max-w-lg px-4 py-16">
        <motion.div variants={scaleIn} initial="initial" animate="animate" className="space-y-6 text-center">
          {/* Success icon with ring animation */}
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.1 }}
            className="flex justify-center"
          >
            <div className="relative flex h-24 w-24 items-center justify-center">
              <motion.div
                className="absolute inset-0 rounded-full bg-green-500/15"
                animate={{ scale: [1, 1.4, 1] }}
                transition={{ duration: 2, repeat: 1, ease: 'easeOut' }}
              />
              <CheckCircle className="relative h-14 w-14 text-green-500" />
            </div>
          </motion.div>

          <div>
            <h1 className="text-3xl font-bold">Booking Confirmed!</h1>
            <p className="mt-2 text-muted-foreground">Your hotel room has been reserved successfully.</p>
          </div>

          <Card className="text-left shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Hotel className="h-4 w-4 text-primary" /> Booking Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {eventName && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5" /> Event
                  </span>
                  <span className="font-medium text-right max-w-[60%]">{eventName}</span>
                </div>
              )}
              {packageName && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Package</span>
                  <span className="font-medium text-right max-w-[60%]">{packageName}</span>
                </div>
              )}
              {Number(totalFare) > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <span className="font-bold text-base">₹{Number(totalFare).toLocaleString()}</span>
                </div>
              )}

              {/* Confirmation number highlight */}
              <div className="mt-4 rounded-xl border-2 border-primary/20 bg-primary/5 p-4">
                <p className="text-xs text-muted-foreground mb-2 font-medium uppercase tracking-wider">
                  TBO Confirmation Number
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-bold tracking-widest text-primary">
                    {confirmationNumber || '—'}
                  </span>
                  {confirmationNumber && (
                    <Button variant="ghost" size="sm" onClick={copy} className="shrink-0">
                      <Copy className="h-3.5 w-3.5" />
                      <span className="ml-1.5 text-xs">{copied ? 'Copied!' : 'Copy'}</span>
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <p className="text-sm text-muted-foreground">
            Save your TBO confirmation number — you'll need it for hotel check-in and any future modifications.
          </p>
        </motion.div>
      </div>
    </div>
  )
}
