/**
 * BookingForm — Guest booking form
 * /e/:privateLink/book  (receives selected package via router state)
 *
 * Multi-guest per room support:
 *   - Each room can have up to pkg.max_adults adults
 *   - Each room can have up to pkg.max_children children (with age ≤ pkg.max_child_age)
 *   - At least 1 adult per room is required
 */
import { useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronLeft, Loader2, AlertTriangle, CheckCircle,
  PlusCircle, Trash2, User, Baby,
} from 'lucide-react'
import { guestApi, type Package, type CustomerDetail, type GuestName } from '@/api/groupsync'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { scaleIn } from '@/animations/variants'

// ── Constants ────────────────────────────────────────────────────────────────

const ADULT_TITLES = ['Mr', 'Mrs', 'Ms', 'Dr', 'Prof']
const CHILD_TITLES = ['Master', 'Miss']

// ── Helpers ───────────────────────────────────────────────────────────────────

function defaultAdult(): GuestName {
  return { Title: 'Mr', FirstName: '', LastName: '', Type: 'Adult' }
}

function defaultChild(maxAge: number): GuestName & { Age?: number } {
  return { Title: 'Master', FirstName: '', LastName: '', Type: 'Child', Age: Math.min(5, maxAge) }
}

function defaultRoom(): CustomerDetail {
  return { CustomerNames: [defaultAdult()] }
}

// Extended GuestName that allows an optional Age for children (sent to TBO)
type GuestEntry = GuestName & { Age?: number }

// Extended CustomerDetail that uses GuestEntry
type RoomDetail = { CustomerNames: GuestEntry[] }

// ── Guest row component ───────────────────────────────────────────────────────

function GuestRow({
  roomIdx,
  guestIdx,
  value,
  onChange,
  onRemove,
  maxChildAge,
  canRemove,
}: {
  roomIdx: number
  guestIdx: number
  value: GuestEntry
  onChange: (v: GuestEntry) => void
  onRemove: () => void
  maxChildAge: number
  canRemove: boolean
}) {
  const isChild = value.Type === 'Child'
  const titles = isChild ? CHILD_TITLES : ADULT_TITLES

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.15 }}
      className="rounded-lg border border-border/50 bg-muted/30 p-3 space-y-2"
    >
      {/* Guest type badge + remove */}
      <div className="flex items-center justify-between">
        <div className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${isChild
            ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
            : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
          }`}>
          {isChild ? <Baby className="h-3 w-3" /> : <User className="h-3 w-3" />}
          {isChild ? 'Child' : 'Adult'} {guestIdx + 1}
        </div>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="rounded p-1 text-muted-foreground/50 hover:text-destructive transition-colors"
            aria-label="Remove guest"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Fields */}
      <div className="grid gap-2 sm:grid-cols-4">
        {/* Title */}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Title</label>
          <select
            className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            value={value.Title}
            onChange={(e) => onChange({ ...value, Title: e.target.value })}
          >
            {titles.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>

        {/* First name */}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">First Name *</label>
          <Input
            className="h-8 text-sm"
            placeholder="First"
            value={value.FirstName}
            onChange={(e) => onChange({ ...value, FirstName: e.target.value })}
            required
          />
        </div>

        {/* Last name */}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Last Name *</label>
          <Input
            className="h-8 text-sm"
            placeholder="Last"
            value={value.LastName}
            onChange={(e) => onChange({ ...value, LastName: e.target.value })}
            required
          />
        </div>

        {/* Age (children only) */}
        {isChild && (
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Age (≤{maxChildAge})</label>
            <Input
              type="number"
              min={1}
              max={maxChildAge}
              className="h-8 text-sm"
              value={value.Age ?? ''}
              onChange={(e) => onChange({ ...value, Age: Math.min(Number(e.target.value), maxChildAge) })}
              required
            />
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ── RoomSection ───────────────────────────────────────────────────────────────

function RoomSection({
  roomIdx,
  room,
  maxAdults,
  maxChildren,
  maxChildAge,
  onChange,
}: {
  roomIdx: number
  room: RoomDetail
  maxAdults: number
  maxChildren: number
  maxChildAge: number
  onChange: (room: RoomDetail) => void
}) {
  const adults = room.CustomerNames.filter((g) => g.Type === 'Adult')
  const children = room.CustomerNames.filter((g) => g.Type === 'Child')

  const updateGuest = (idx: number, value: GuestEntry) => {
    const updated = room.CustomerNames.map((g, i) => (i === idx ? value : g))
    onChange({ CustomerNames: updated })
  }

  const removeGuest = (idx: number) => {
    onChange({ CustomerNames: room.CustomerNames.filter((_, i) => i !== idx) })
  }

  const addAdult = () => {
    onChange({ CustomerNames: [...room.CustomerNames, defaultAdult()] })
  }

  const addChild = () => {
    onChange({ CustomerNames: [...room.CustomerNames, defaultChild(maxChildAge)] })
  }

  const adultCount = adults.length
  const childCount = children.length
  const canAddAdult = adultCount < maxAdults
  const canAddChild = maxChildren > 0 && childCount < maxChildren

  return (
    <div className="space-y-3 rounded-xl border border-border/60 p-4">
      {/* Room header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Room {roomIdx + 1}</p>
          <p className="text-xs text-muted-foreground">
            {adultCount} adult{adultCount !== 1 ? 's' : ''}
            {childCount > 0 && `, ${childCount} child${childCount !== 1 ? 'ren' : ''}`}
            {' '}· Max {maxAdults} adult{maxAdults !== 1 ? 's' : ''}
            {maxChildren > 0 && `, ${maxChildren} child${maxChildren !== 1 ? 'ren' : ''} (≤${maxChildAge} yrs)`}
          </p>
        </div>
        <div className="flex gap-2">
          {canAddAdult && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addAdult}
              className="h-7 gap-1.5 px-2 text-xs"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Adult
            </Button>
          )}
          {canAddChild && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addChild}
              className="h-7 gap-1.5 px-2 text-xs text-purple-600 border-purple-200 hover:bg-purple-50 dark:text-purple-400 dark:border-purple-900 dark:hover:bg-purple-950"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Child
            </Button>
          )}
        </div>
      </div>

      {/* Constraint hints */}
      {(!canAddAdult || (!canAddChild && maxChildren > 0)) && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {!canAddAdult && (
            <span className="text-amber-600 dark:text-amber-400">
              ⚠ Max {maxAdults} adults reached for this room type
            </span>
          )}
          {!canAddChild && maxChildren > 0 && childCount >= maxChildren && (
            <span className="text-amber-600 dark:text-amber-400">
              ⚠ Max {maxChildren} children reached for this room type
            </span>
          )}
        </div>
      )}

      {/* Guest rows */}
      <AnimatePresence initial={false}>
        {room.CustomerNames.map((guest, gi) => (
          <GuestRow
            key={gi}
            roomIdx={roomIdx}
            guestIdx={gi}
            value={guest}
            onChange={(v) => updateGuest(gi, v)}
            onRemove={() => removeGuest(gi)}
            maxChildAge={maxChildAge}
            canRemove={guest.Type === 'Adult' ? adults.length > 1 : true}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function BookingForm() {
  const { privateLink } = useParams<{ privateLink: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const pkg: Package | undefined = location.state?.pkg

  // Fallback pax limits if the package was created before the new fields
  const maxAdults = pkg?.max_adults ?? 2
  const maxChildren = pkg?.max_children ?? 2
  const maxChildAge = pkg?.max_child_age ?? 12

  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [numRooms, setNumRooms] = useState(1)
  const [rooms, setRooms] = useState<RoomDetail[]>([defaultRoom()])
  const [apiError, setApiError] = useState('')

  // Sync rooms array length when numRooms changes
  const handleNumRoomsChange = (n: number) => {
    const clamped = Math.max(1, Math.min(n, pkg?.available_rooms ?? 10, 10))
    setNumRooms(clamped)
    setRooms((prev) => {
      if (clamped > prev.length) {
        return [...prev, ...Array(clamped - prev.length).fill(null).map(defaultRoom)]
      }
      return prev.slice(0, clamped)
    })
  }

  const updateRoom = (idx: number, room: RoomDetail) =>
    setRooms((prev) => prev.map((r, i) => (i === idx ? room : r)))

  const confirmMutation = useMutation({
    mutationFn: () =>
      guestApi.confirm(privateLink!, {
        package_id: pkg!.id,
        guest_email: email,
        guest_phone: phone,
        num_rooms: numRooms,
        guest_details: rooms as CustomerDetail[],
      }),
    onSuccess: (data) => {
      navigate(`/e/${privateLink}/confirm/${data.booking_id}`, {
        state: { confirmationData: data },
      })
    },
    onError: (err: { response?: { data?: { error?: string } } }) => {
      setApiError(err.response?.data?.error ?? 'Booking failed. Please try again.')
    },
  })

  if (!pkg) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-muted-foreground/40" />
        <p>No package selected. Please go back and choose a package.</p>
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ChevronLeft className="mr-2 h-4 w-4" /> Back
        </Button>
      </div>
    )
  }

  const atPropertySupplements = pkg.supplements?.filter((s) => s.Type === 'AtProperty') ?? []

  // Validation: all guests have first + last name, all children have valid age
  const isValid =
    email &&
    phone &&
    rooms.every((r) =>
      r.CustomerNames.length > 0 &&
      r.CustomerNames.some((g) => g.Type === 'Adult') &&
      r.CustomerNames.every(
        (g) =>
          g.FirstName.trim() &&
          g.LastName.trim() &&
          (g.Type === 'Adult' || (g.Age !== undefined && g.Age >= 1 && g.Age <= maxChildAge))
      )
    )

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ChevronLeft className="mr-2 h-4 w-4" /> Back to packages
        </Button>

        <motion.div variants={scaleIn} initial="initial" animate="animate" className="space-y-6">
          {/* Package summary */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Booking Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Package</span>
                <span className="font-medium">{pkg.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Room Type</span>
                <span>{pkg.tbo_room_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Price per room</span>
                <span className="font-bold text-base">₹{parseFloat(pkg.selling_price).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Occupancy limits</span>
                <span className="text-xs text-muted-foreground text-right">
                  Max {maxAdults} adult{maxAdults !== 1 ? 's' : ''}
                  {maxChildren > 0 && ` · ${maxChildren} child${maxChildren !== 1 ? 'ren' : ''} ≤${maxChildAge} yrs`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Refundable</span>
                <span>{pkg.is_refundable ? 'Yes' : 'No'}</span>
              </div>
            </CardContent>
          </Card>

          {/* At-property supplements */}
          {atPropertySupplements.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30 p-4">
              <p className="text-sm font-medium text-amber-800 dark:text-amber-400 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Additional charges at hotel:
              </p>
              {atPropertySupplements.map((s, i) => (
                <p key={i} className="mt-1 text-sm text-amber-700 dark:text-amber-500">• {s.Description}</p>
              ))}
              <p className="mt-2 text-xs text-amber-600 dark:text-amber-500">
                These amounts are not included above and are payable directly at the hotel.
              </p>
            </div>
          )}

          {/* Cancel policies */}
          {pkg.cancel_policies?.length > 0 && (
            <div className="rounded-md border p-4 space-y-2">
              <p className="text-sm font-medium">Cancellation Policy</p>
              {pkg.cancel_policies.map((cp, i) => (
                <div key={i} className="text-xs text-muted-foreground flex justify-between">
                  <span>From {cp.FromDate}</span>
                  <span>{cp.ChargeType}: {cp.CancellationCharge}</span>
                </div>
              ))}
            </div>
          )}

          {/* Contact details + room count */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Your Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Email *</label>
                  <Input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Phone *</label>
                  <Input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-9"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Number of Rooms *</label>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={1}
                    max={Math.min(pkg.available_rooms, 10)}
                    value={numRooms}
                    onChange={(e) => handleNumRoomsChange(+e.target.value)}
                    className="w-24 h-9"
                  />
                  <p className="text-xs text-muted-foreground">
                    {pkg.available_rooms} room{pkg.available_rooms !== 1 ? 's' : ''} available
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Guest details per room */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Guest Details</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Enter names as they appear on ID. Add additional adults or children per room using the buttons.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {rooms.map((room, ri) => (
                <RoomSection
                  key={ri}
                  roomIdx={ri}
                  room={room}
                  maxAdults={maxAdults}
                  maxChildren={maxChildren}
                  maxChildAge={maxChildAge}
                  onChange={(r) => updateRoom(ri, r)}
                />
              ))}
            </CardContent>
          </Card>

          {/* Total & submit */}
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-sm text-muted-foreground">
                  Total ({numRooms} room{numRooms > 1 ? 's' : ''})
                </p>
                <p className="text-2xl font-bold">
                  ₹{(parseFloat(pkg.selling_price) * numRooms).toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">+ taxes and charges</p>
              </div>
              <div className="space-y-2 text-right">
                {apiError && (
                  <p className="text-xs text-destructive max-w-xs">{apiError}</p>
                )}
                <Button
                  size="lg"
                  disabled={!isValid || confirmMutation.isPending}
                  onClick={() => {
                    setApiError('')
                    confirmMutation.mutate()
                  }}
                >
                  {confirmMutation.isPending ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Confirming...</>
                  ) : (
                    <><CheckCircle className="mr-2 h-4 w-4" /> Confirm Booking</>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}
