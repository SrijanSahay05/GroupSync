/**
 * CreateEvent — Multi-step wizard
 * Step 1: Event details
 * Step 2: TBO Hotel Search (Country → City → Hotels → Search rooms)
 * Step 3: Define packages from search results
 * Step 4: Review & publish
 */
import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronRight, ChevronLeft, Search, Loader2, CheckCircle, Upload, X, Users, Sparkles } from 'lucide-react'
import { tboApi, eventsApi, packagesApi, type TBOHotelResult, type TBORoomResult, type ExtractedEventData } from '@/api/groupsync'
import Navbar from '@/components/layout/Navbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { slideUp } from '@/animations/variants'

// ── Step 1: Event Details ──────────────────────────────────────────────────

interface EventFormData {
  name: string
  venue_name: string
  guest_nationality: string
  start_date: string
  end_date: string
  validity_date: string
  description: string
  status: 'draft' | 'live'
}

function StepEventDetails({
  data,
  onChange,
  onNext,
  guestCsvFile,
  onGuestCsvChange,
}: {
  data: EventFormData
  onChange: (d: Partial<EventFormData>) => void
  onNext: () => void
  guestCsvFile: File | null
  onGuestCsvChange: (file: File | null) => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isValid =
    data.name && data.start_date && data.end_date && data.validity_date && data.guest_nationality

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <label className="text-sm font-medium">Event Name *</label>
        <Input
          placeholder="e.g. Team Offsite Goa 2026"
          value={data.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Venue / Hotel Name</label>
        <Input
          placeholder="e.g. Grand Hyatt Goa"
          value={data.venue_name}
          onChange={(e) => onChange({ venue_name: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">Event Start Date *</label>
          <Input
            type="date"
            value={data.start_date}
            onChange={(e) => onChange({ start_date: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Event End Date *</label>
          <Input
            type="date"
            value={data.end_date}
            onChange={(e) => onChange({ end_date: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Booking Link Expiry *</label>
        <Input
          type="datetime-local"
          value={data.validity_date}
          onChange={(e) => onChange({ validity_date: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">After this date, the guest booking link will stop working.</p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">Guest Nationality *</label>
          <Input
            placeholder="IN"
            maxLength={2}
            value={data.guest_nationality}
            onChange={(e) => onChange({ guest_nationality: e.target.value.toUpperCase() })}
          />
          <p className="text-xs text-muted-foreground">ISO alpha-2 (e.g. IN, US, AE)</p>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Status</label>
          <select
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={data.status}
            onChange={(e) => onChange({ status: e.target.value as 'draft' | 'live' })}
          >
            <option value="draft">Draft</option>
            <option value="live">Live (publish now)</option>
          </select>
        </div>
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Description</label>
        <textarea
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
          placeholder="Brief description for guests..."
          value={data.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>

      {/* Guest List CSV */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" />
          <label className="text-sm font-medium">Guest List (optional)</label>
        </div>
        <p className="text-xs text-muted-foreground">
          Upload a CSV with guest emails. Only listed guests will be able to book.
          Accepted formats: <code className="rounded bg-muted px-1">email</code> column, or{' '}
          <code className="rounded bg-muted px-1">name,email</code> columns, or plain email-per-line.
        </p>
        {guestCsvFile ? (
          <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
            <CheckCircle className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm flex-1 truncate">{guestCsvFile.name}</span>
            <button
              type="button"
              onClick={() => {
                onGuestCsvChange(null)
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
              className="text-muted-foreground hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-input px-3 py-3 text-sm text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            <Upload className="h-4 w-4" />
            Click to upload guest list CSV
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => onGuestCsvChange(e.target.files?.[0] ?? null)}
        />
      </div>

      <Button className="w-full" disabled={!isValid} onClick={onNext}>
        Next: Search Hotels <ChevronRight className="ml-2 h-4 w-4" />
      </Button>
    </div>
  )
}

// ── Step 2: TBO Hotel Search ───────────────────────────────────────────────

interface HotelSearchState {
  country_code: string
  city_code: string
  hotel_code: string
  pax_adults: number
  pax_children: number
  results: TBOHotelResult[]
}

function StepHotelSearch({
  eventData,
  state,
  onChange,
  onHotelCodeSelected,
  onNext,
  onBack,
  ingestData,
}: {
  eventData: EventFormData
  state: HotelSearchState
  onChange: (s: Partial<HotelSearchState>) => void
  onHotelCodeSelected: (code: string, cityCode: string) => void
  onNext: () => void
  onBack: () => void
  ingestData?: ExtractedEventData | null
}) {
  const { data: countries, isLoading: countriesLoading } = useQuery({
    queryKey: ['tbo-countries'],
    queryFn: tboApi.countries,
    staleTime: 60 * 60 * 1000,
  })

  const { data: cities, isLoading: citiesLoading } = useQuery({
    queryKey: ['tbo-cities', state.country_code],
    queryFn: () => tboApi.cities(state.country_code),
    enabled: !!state.country_code,
    staleTime: 60 * 60 * 1000,
  })

  const { data: hotels, isLoading: hotelsLoading } = useQuery({
    queryKey: ['tbo-hotels', state.city_code],
    queryFn: () => tboApi.hotels(state.city_code),
    enabled: !!state.city_code,
    staleTime: 60 * 60 * 1000,
  })

  const searchMutation = useMutation({
    mutationFn: () =>
      tboApi.search({
        check_in: eventData.start_date,
        check_out: eventData.end_date,
        hotel_codes: state.hotel_code,
        guest_nationality: eventData.guest_nationality,
        pax_rooms: [
          {
            Adults: state.pax_adults,
            Children: state.pax_children,
            ChildrenAges: [],
          },
        ],
      }),
    onSuccess: (results) => onChange({ results }),
  })

  const numNights = eventData.start_date && eventData.end_date
    ? Math.max(1, Math.ceil((new Date(eventData.end_date).getTime() - new Date(eventData.start_date).getTime()) / (1000 * 60 * 60 * 24)))
    : 1

  const demoSearchMutation = useMutation({
    mutationFn: () =>
      tboApi.demoSearch({
        hotel_name: ingestData?.hotel_name_hint || eventData.venue_name || 'Hotel',
        city_name: ingestData?.city_name_hint || '',
        num_nights: numNights,
      }),
    onSuccess: (results) => {
      const demoHotelCode = results[0]?.HotelCode ?? ''
      onHotelCodeSelected(demoHotelCode, 'DEMO')
      onChange({ results, hotel_code: demoHotelCode, city_code: 'DEMO' })
    },
  })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">Country</label>
          <select
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={state.country_code}
            onChange={(e) => {
              onChange({ country_code: e.target.value, city_code: '', hotel_code: '', results: [] })
            }}
          >
            <option value="">-- Select Country --</option>
            {countriesLoading && <option disabled>Loading...</option>}
            {countries?.map((c) => (
              <option key={c.CountryCode} value={c.CountryCode}>{c.CountryName}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">City</label>
          <select
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={state.city_code}
            onChange={(e) => onChange({ city_code: e.target.value, hotel_code: '', results: [] })}
            disabled={!state.country_code}
          >
            <option value="">-- Select City --</option>
            {citiesLoading && <option disabled>Loading...</option>}
            {cities?.map((c) => (
              <option key={c.CityCode} value={c.CityCode}>{c.CityName}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Hotel</label>
        <select
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={state.hotel_code}
          onChange={(e) => {
            onChange({ hotel_code: e.target.value, results: [] })
            onHotelCodeSelected(e.target.value, state.city_code)
          }}
          disabled={!state.city_code}
        >
          <option value="">-- Select Hotel --</option>
          {hotelsLoading && <option disabled>Loading...</option>}
          {hotels?.map((h) => (
            <option key={h.HotelCode} value={h.HotelCode}>{h.HotelName}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">Adults per room</label>
          <Input
            type="number"
            min={1}
            max={6}
            value={state.pax_adults}
            onChange={(e) => onChange({ pax_adults: +e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Children per room</label>
          <Input
            type="number"
            min={0}
            max={4}
            value={state.pax_children}
            onChange={(e) => onChange({ pax_children: +e.target.value })}
          />
        </div>
      </div>

      <Button
        className="w-full"
        onClick={() => searchMutation.mutate()}
        disabled={!state.hotel_code || searchMutation.isPending}
      >
        {searchMutation.isPending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Searching TBO... (up to 23s)
          </>
        ) : (
          <>
            <Search className="mr-2 h-4 w-4" /> Search Available Rooms
          </>
        )}
      </Button>

      {searchMutation.isError && (
        <p className="text-sm text-destructive">Search failed. Please check dates and try again.</p>
      )}

      {state.results.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            {state.results.length} hotel(s) found. Proceed to select rooms as packages.
          </p>
          <Button className="w-full" onClick={onNext}>
            Next: Define Packages <ChevronRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Fallback: add the property directly if it's not returned by live search */}
      {(ingestData?.hotel_name_hint || eventData.venue_name) && state.results.length === 0 && (
        <div className="rounded-md border border-dashed border-border p-3 space-y-2">
          <p className="text-xs font-medium flex items-center gap-1.5 text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            Property not found in live search?
          </p>
          <p className="text-xs text-muted-foreground">
            Add{' '}
            <strong className="text-foreground">{ingestData?.hotel_name_hint || eventData.venue_name}</strong>{' '}
            directly and configure room packages in the next step.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => demoSearchMutation.mutate()}
            disabled={demoSearchMutation.isPending}
          >
            {demoSearchMutation.isPending ? (
              <><Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Adding property...</>
            ) : (
              <><Sparkles className="mr-2 h-3.5 w-3.5" /> Add Property & Set Up Packages</>
            )}
          </Button>
          {demoSearchMutation.isError && (
            <p className="text-xs text-destructive">Could not add property. Please try again.</p>
          )}
        </div>
      )}

      <Button variant="ghost" className="w-full" onClick={onBack}>
        <ChevronLeft className="mr-2 h-4 w-4" /> Back
      </Button>
    </div>
  )
}

// ── Step 3: Package Definition ─────────────────────────────────────────────

interface PendingPackage {
  name: string
  room: TBORoomResult
  hotel: TBOHotelResult
  max_rooms: number
  selling_price: string
  max_rooms_per_guest?: number
  max_adults: number
  max_children: number
  max_child_age: number
}

function StepDefinePackages({
  results,
  packages,
  onToggle,
  onUpdate,
  onNext,
  onBack,
}: {
  results: TBOHotelResult[]
  packages: PendingPackage[]
  onToggle: (room: TBORoomResult, hotel: TBOHotelResult) => void
  onUpdate: (idx: number, changes: Partial<PendingPackage>) => void
  onNext: () => void
  onBack: () => void
}) {
  const isSelected = (bookingCode: string) =>
    packages.some((p) => p.room.BookingCode === bookingCode)

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Select room types to include as packages. Set selling price and room limit for each.
      </p>

      <div className="max-h-[400px] overflow-y-auto space-y-3 pr-1">
        {results.map((hotel) =>
          hotel.Rooms?.map((room) => {
            const selected = isSelected(room.BookingCode)
            const idx = packages.findIndex((p) => p.room.BookingCode === room.BookingCode)
            const pkg = selected ? packages[idx] : null

            return (
              <Card
                key={room.BookingCode}
                className={`cursor-pointer transition-all ${selected ? 'ring-2 ring-primary' : 'hover:shadow-sm'}`}
                onClick={() => onToggle(room, hotel)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{room.Name}</p>
                      <p className="text-xs text-muted-foreground">{hotel.HotelName}</p>
                      <div className="mt-1 flex flex-wrap gap-2 text-xs">
                        <span className="rounded bg-muted px-1.5 py-0.5">{room.MealType.replace(/_/g, ' ')}</span>
                        {room.IsRefundable && (
                          <span className="rounded bg-green-100 text-green-700 px-1.5 py-0.5">Refundable</span>
                        )}
                        <span className="font-medium">₹{room.TotalFare.toLocaleString()}</span>
                      </div>
                    </div>
                    {selected && <CheckCircle className="h-5 w-5 text-primary shrink-0" />}
                  </div>

                  {selected && pkg && (
                    <div
                      className="mt-3 space-y-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Row 1 — pricing & inventory */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Package Name</label>
                          <Input
                            className="h-7 text-xs"
                            value={pkg.name}
                            onChange={(e) => onUpdate(idx, { name: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Selling Price (₹)</label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            value={pkg.selling_price}
                            onChange={(e) => onUpdate(idx, { selling_price: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Max Rooms</label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            min={1}
                            value={pkg.max_rooms}
                            onChange={(e) => onUpdate(idx, { max_rooms: +e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Max Rooms/Guest</label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            min={0}
                            placeholder="0 = unlimited"
                            value={pkg.max_rooms_per_guest ?? 0}
                            onChange={(e) => onUpdate(idx, { max_rooms_per_guest: +e.target.value })}
                          />
                        </div>
                      </div>
                      {/* Row 2 — occupancy limits per room */}
                      <div className="grid grid-cols-3 gap-2 border-t border-border/50 pt-2">
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Max Adults/Room</label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            min={1}
                            max={6}
                            value={pkg.max_adults}
                            onChange={(e) => onUpdate(idx, { max_adults: +e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Max Children/Room</label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            min={0}
                            max={4}
                            value={pkg.max_children}
                            onChange={(e) => onUpdate(idx, { max_children: +e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Max Child Age</label>
                          <Input
                            className="h-7 text-xs"
                            type="number"
                            min={1}
                            max={17}
                            value={pkg.max_child_age}
                            onChange={(e) => onUpdate(idx, { max_child_age: +e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      {packages.length > 0 && (
        <Button className="w-full" onClick={onNext}>
          Next: Review & Publish ({packages.length} package{packages.length > 1 ? 's' : ''})
          <ChevronRight className="ml-2 h-4 w-4" />
        </Button>
      )}
      <Button variant="ghost" className="w-full" onClick={onBack}>
        <ChevronLeft className="mr-2 h-4 w-4" /> Back
      </Button>
    </div>
  )
}

// ── Step 4: Review & Publish ───────────────────────────────────────────────

function StepReview({
  eventData,
  packages,
  guestCsvFile,
  onSubmit,
  onBack,
  isSubmitting,
}: {
  eventData: EventFormData
  packages: PendingPackage[]
  guestCsvFile: File | null
  onSubmit: () => void
  onBack: () => void
  isSubmitting: boolean
}) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Event Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Name</span>
            <span>{eventData.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Dates</span>
            <span>{eventData.start_date} → {eventData.end_date}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Nationality</span>
            <span>{eventData.guest_nationality}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Status</span>
            <span className="capitalize">{eventData.status}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Guest List</span>
            <span>
              {guestCsvFile ? (
                <span className="text-primary text-xs font-medium flex items-center gap-1">
                  <CheckCircle className="h-3.5 w-3.5" /> {guestCsvFile.name}
                </span>
              ) : (
                <span className="text-muted-foreground text-xs">Open (no restriction)</span>
              )}
            </span>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <p className="text-sm font-medium">{packages.length} Package(s)</p>
        {packages.map((p, i) => (
          <div key={i} className="rounded-md border p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="font-medium">{p.name}</span>
              <span>₹{parseFloat(p.selling_price).toLocaleString()}</span>
            </div>
            <p className="text-xs text-muted-foreground">{p.room.Name} · {p.max_rooms} rooms</p>
            <p className="text-xs text-muted-foreground">
              Per room: {p.max_adults} adult{p.max_adults !== 1 ? 's' : ''}
              {p.max_children > 0
                ? `, ${p.max_children} child${p.max_children !== 1 ? 'ren' : ''} ≤${p.max_child_age} yrs`
                : ', no children'}
            </p>
          </div>
        ))}
      </div>

      <Button className="w-full" onClick={onSubmit} disabled={isSubmitting}>
        {isSubmitting ? (
          <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating Event...</>
        ) : (
          `Create Event${eventData.status === 'live' ? ' & Publish' : ''}`
        )}
      </Button>
      <Button variant="ghost" className="w-full" onClick={onBack} disabled={isSubmitting}>
        <ChevronLeft className="mr-2 h-4 w-4" /> Back
      </Button>
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────

const STEPS = ['Event Details', 'Hotel Search', 'Packages', 'Review']

export default function CreateEvent() {
  const navigate = useNavigate()
  const location = useLocation()
  const [step, setStep] = useState(0)

  const [eventData, setEventData] = useState<EventFormData>({
    name: '',
    venue_name: '',
    guest_nationality: 'IN',
    start_date: '',
    end_date: '',
    validity_date: '',
    description: '',
    status: 'live',
  })

  const [ingestData, setIngestData] = useState<ExtractedEventData | null>(null)

  // ── Pre-fill from AI Ingestion ──────────────────────────────────────────────
  useEffect(() => {
    const ingest = location.state?.ingestData as ExtractedEventData | undefined
    if (ingest) {
      setIngestData(ingest)
      setEventData((prev) => ({
        ...prev,
        name: ingest.name || prev.name,
        venue_name: ingest.venue_name || prev.venue_name,
        description: ingest.description || prev.description,
        guest_nationality: ingest.guest_nationality || prev.guest_nationality,
        start_date: ingest.start_date || prev.start_date,
        end_date: ingest.end_date || prev.end_date,
        validity_date: ingest.validity_date
          ? ingest.validity_date.slice(0, 16) // Format YYYY-MM-DDTHH:MM for datetime-local
          : prev.validity_date,
      }))
    }
  }, [location.state])

  const [searchState, setSearchState] = useState<HotelSearchState>({
    country_code: '',
    city_code: '',
    hotel_code: '',
    pax_adults: 2,
    pax_children: 0,
    results: [],
  })

  const [selectedHotelCode, setSelectedHotelCode] = useState('')
  const [selectedCityCode, setSelectedCityCode] = useState('')
  const [packages, setPackages] = useState<PendingPackage[]>([])
  const [guestCsvFile, setGuestCsvFile] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const createEventMutation = useMutation({ mutationFn: eventsApi.create })

  const handleToggleRoom = (room: TBORoomResult, hotel: TBOHotelResult) => {
    setPackages((prev) => {
      const exists = prev.findIndex((p) => p.room.BookingCode === room.BookingCode)
      if (exists >= 0) return prev.filter((_, i) => i !== exists)
      return [
        ...prev,
        {
          name: room.Name,
          room,
          hotel,
          max_rooms: 10,
          selling_price: String(Math.ceil(room.TotalFare * 1.1)),
          max_adults: room.MaxAdults ?? 2,
          max_children: room.MaxChildren ?? 2,
          max_child_age: room.MaxChildAge ?? 12,
        },
      ]
    })
  }

  const handleUpdatePackage = (idx: number, changes: Partial<PendingPackage>) => {
    setPackages((prev) => prev.map((p, i) => (i === idx ? { ...p, ...changes } : p)))
  }

  const handleHotelCodeSelected = (code: string, cityCode: string) => {
    setSelectedHotelCode(code)
    setSelectedCityCode(cityCode)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    try {
      // Create event
      const event = await createEventMutation.mutateAsync({
        ...eventData,
        tbo_hotel_code: selectedHotelCode,
        tbo_city_code: selectedCityCode,
        validity_date: new Date(eventData.validity_date).toISOString(),
      })

      // Create packages
      const numNights =
        Math.ceil(
          (new Date(eventData.end_date).getTime() - new Date(eventData.start_date).getTime()) /
          (1000 * 60 * 60 * 24)
        ) || 1
      for (const pkg of packages) {
        await packagesApi.create(event.id, {
          name: pkg.name,
          tbo_booking_code: pkg.room.BookingCode,
          tbo_room_name: pkg.room.Name,
          tbo_room_id: pkg.room.RoomID,
          inclusion: pkg.room.Inclusion,
          meal_type: pkg.room.MealType,
          is_refundable: pkg.room.IsRefundable,
          base_price: String(pkg.room.TotalFare),
          total_tax: String(pkg.room.TotalTax),
          selling_price: pkg.selling_price,
          recommended_selling_rate: String(pkg.room.TotalFare),
          supplements: pkg.room.Supplements ?? [],
          cancel_policies: pkg.room.CancelPolicies ?? [],
          max_rooms: pkg.max_rooms,
          max_rooms_per_guest: pkg.max_rooms_per_guest ?? 0,
          max_adults: pkg.max_adults,
          max_children: pkg.max_children,
          max_child_age: pkg.max_child_age,
          num_nights: numNights,
        })
      }

      // Upload guest list CSV if provided
      if (guestCsvFile) {
        try {
          await eventsApi.inviteCsv(event.id, guestCsvFile)
        } catch (csvErr) {
          console.error('Guest list upload failed (event was still created)', csvErr)
        }
      }

      navigate(`/dashboard/event/${event.id}`)
    } catch (err) {
      console.error('Failed to create event', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-8">
        {/* Step indicator */}
        <div className="mb-6 flex items-center gap-2">
          {STEPS.map((label, i) => (
            <div key={i} className="flex items-center gap-2">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium ${i === step
                  ? 'bg-primary text-primary-foreground'
                  : i < step
                    ? 'bg-primary/20 text-primary'
                    : 'bg-muted text-muted-foreground'
                  }`}
              >
                {i + 1}
              </div>
              <span className={`text-xs hidden sm:block ${i === step ? 'font-medium' : 'text-muted-foreground'}`}>
                {label}
              </span>
              {i < STEPS.length - 1 && <div className="h-px w-4 bg-border" />}
            </div>
          ))}
        </div>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{STEPS[step]}</CardTitle>
          </CardHeader>
          <CardContent>
            <AnimatePresence mode="wait">
              <motion.div key={step} variants={slideUp} initial="initial" animate="animate" exit="exit">
                {step === 0 && (
                  <StepEventDetails
                    data={eventData}
                    onChange={(d) => setEventData((p) => ({ ...p, ...d }))}
                    onNext={() => setStep(1)}
                    guestCsvFile={guestCsvFile}
                    onGuestCsvChange={setGuestCsvFile}
                  />
                )}
                {step === 1 && (
                  <StepHotelSearch
                    eventData={eventData}
                    state={searchState}
                    onChange={(s) => setSearchState((p) => ({ ...p, ...s }))}
                    onHotelCodeSelected={handleHotelCodeSelected}
                    onNext={() => setStep(2)}
                    onBack={() => setStep(0)}
                    ingestData={ingestData}
                  />
                )}
                {step === 2 && (
                  <StepDefinePackages
                    results={searchState.results}
                    packages={packages}
                    onToggle={handleToggleRoom}
                    onUpdate={handleUpdatePackage}
                    onNext={() => setStep(3)}
                    onBack={() => setStep(1)}
                  />
                )}
                {step === 3 && (
                  <StepReview
                    eventData={eventData}
                    packages={packages}
                    guestCsvFile={guestCsvFile}
                    onSubmit={handleSubmit}
                    onBack={() => setStep(2)}
                    isSubmitting={isSubmitting}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
