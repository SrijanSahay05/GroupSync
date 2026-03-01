/**
 * GroupSync API client — wraps all backend endpoints
 */
import apiClient from './client'

// ── Types ─────────────────────────────────────────────────────────────────

export interface Event {
  id: string
  name: string
  venue_name: string
  tbo_hotel_code: string
  tbo_city_code: string
  guest_nationality: string
  start_date: string
  end_date: string
  validity_date: string
  private_link: string
  status: 'draft' | 'live' | 'expired'
  description: string
  is_expired: boolean
  packages: Package[]
  created_at: string
  package_count?: number
  booking_count?: number
  primary_color: string
  secondary_color: string
}

export interface Package {
  id: string
  event: string
  name: string
  num_nights: number
  tbo_booking_code: string
  tbo_room_name: string
  tbo_room_id: string
  inclusion: string
  meal_type: string
  is_refundable: boolean
  base_price: string
  total_tax: string
  selling_price: string
  recommended_selling_rate: string
  supplements: Supplement[]
  cancel_policies: CancelPolicy[]
  max_rooms: number
  booked_rooms: number
  available_rooms: number
  is_sold_out: boolean
  /** Hotel pax limits from TBO */
  max_adults: number
  max_children: number
  max_child_age: number
  max_rooms_per_guest: number
}

export interface Supplement {
  Type: string
  Description: string
  Price?: number
  Currency?: string
}

export interface CancelPolicy {
  FromDate: string
  ChargeType: string
  CancellationCharge: number
}

export interface Booking {
  id: string
  event: string
  package: string
  package_name: string
  event_name: string
  tbo_confirmation_number: string
  tbo_booking_reference_id: string
  tbo_client_reference_id: string
  tbo_booking_status: string
  guest_details: GuestName[][]
  guest_email: string
  guest_phone: string
  num_rooms: number
  total_fare: string
  payment_mode: string
  payment_status: string
  booking_status: 'confirmed' | 'cancelled' | 'cancel_pending'
  created_at: string
}

export interface GuestName {
  Title: string
  FirstName: string
  LastName: string
  Type: 'Adult' | 'Child'
}

export interface CustomerDetail {
  CustomerNames: GuestName[]
}

export interface DashboardData {
  event: Event
  package_stats: PackageStat[]
  total_bookings: number
  total_revenue: number
  bookings: Booking[]
}

export interface PackageStat {
  id: string
  name: string
  tbo_room_name: string
  selling_price: string
  max_rooms: number
  booked_rooms: number
  available_rooms: number
}

export interface TBOHotelResult {
  HotelCode: string
  HotelName: string
  HotelCategory: string
  StarRating?: string
  Rooms: TBORoomResult[]
}

export interface TBORoomResult {
  Name: string
  RoomID: string
  BookingCode: string
  TotalFare: number
  TotalTax: number
  MealType: string
  IsRefundable: boolean
  Inclusion: string
  /** Hotel pax constraints */
  MaxAdults?: number
  MaxChildren?: number
  MaxChildAge?: number
  Supplements?: Supplement[]
  CancelPolicies?: CancelPolicy[]
}

// ── TBO Proxy APIs ───────────────────────────────────────────────────────

export const tboApi = {
  countries: () =>
    apiClient.get<{ CountryCode: string; CountryName: string }[]>('/tbo/countries/').then((r) => r.data),

  cities: (country_code: string) =>
    apiClient.post<{ CityCode: string; CityName: string }[]>('/tbo/cities/', { country_code }).then((r) => r.data),

  hotels: (city_code: string, is_detailed = true) =>
    apiClient.post<{ HotelCode: string; HotelName: string }[]>('/tbo/hotels/', { city_code, is_detailed }).then((r) => r.data),

  hotelDetails: (hotel_code: string) =>
    apiClient.post('/tbo/hotel-details/', { hotel_code }).then((r) => r.data),

  search: (payload: {
    check_in: string
    check_out: string
    hotel_codes: string
    guest_nationality: string
    pax_rooms: { Adults: number; Children: number; ChildrenAges: number[] }[]
    filters?: Record<string, unknown>
  }) => apiClient.post<TBOHotelResult[]>('/tbo/search/', payload).then((r) => r.data),

  /** Creates a demo TBOHotelCache entry and returns fake room results for demo events */
  demoSearch: (payload: { hotel_name: string; city_name: string; num_nights: number }) =>
    apiClient.post<TBOHotelResult[]>('/tbo/demo-search/', payload).then((r) => r.data),
}

// ── Event APIs ────────────────────────────────────────────────────────────

export const eventsApi = {
  list: () => apiClient.get<Event[]>('/events/').then((r) => r.data),

  create: (data: Partial<Event>) =>
    apiClient.post<Event>('/events/', data).then((r) => r.data),

  get: (id: string) => apiClient.get<Event>(`/events/${id}/`).then((r) => r.data),

  update: (id: string, data: Partial<Event>) =>
    apiClient.put<Event>(`/events/${id}/`, data).then((r) => r.data),

  delete: (id: string) => apiClient.delete(`/events/${id}/`),

  dashboard: (id: string) =>
    apiClient.get<DashboardData>(`/events/${id}/dashboard/`).then((r) => r.data),

  guests: (id: string) =>
    apiClient.get<Booking[]>(`/events/${id}/guests/`).then((r) => r.data),

  exportUrl: (id: string) => `/api/events/${id}/export/`,

  invite: (eventId: string, guests: { name: string; email: string }[]) =>
    apiClient
      .post<{ created: number; updated: number; total: number }>(`/events/${eventId}/invite/`, { guests })
      .then((r) => r.data),

  /** Upload a CSV file (name,email or plain email list) as the guest allowlist */
  inviteCsv: (eventId: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient
      .post<{ created: number; updated: number; total: number }>(`/events/${eventId}/invite/`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
}

// ── Package APIs ──────────────────────────────────────────────────────────

export const packagesApi = {
  list: (eventId: string) =>
    apiClient.get<Package[]>(`/events/${eventId}/packages/`).then((r) => r.data),

  create: (eventId: string, data: Partial<Package>) =>
    apiClient.post<Package>(`/events/${eventId}/packages/`, data).then((r) => r.data),

  update: (eventId: string, pkgId: string, data: Partial<Package>) =>
    apiClient.put<Package>(`/events/${eventId}/packages/${pkgId}/`, data).then((r) => r.data),

  delete: (eventId: string, pkgId: string) =>
    apiClient.delete(`/events/${eventId}/packages/${pkgId}/`),
}

// ── Booking APIs (Planner) ────────────────────────────────────────────────

export const bookingsApi = {
  detail: (id: string) =>
    apiClient.get<{ booking: Booking; tbo_details: Record<string, unknown> }>(`/bookings/${id}/details/`).then((r) => r.data),

  cancel: (id: string) =>
    apiClient.post<{ status: string }>(`/bookings/${id}/cancel/`).then((r) => r.data),
}

// ── Guest APIs (No auth) ──────────────────────────────────────────────────

export const guestApi = {
  getEvent: (privateLink: string) =>
    apiClient.get<{
      event: Event
      hotel_images: string[]
      hotel_description: string
      hotel_name: string
      hotel_rating: string
      hotel_address: string
    }>(`/book/${privateLink}/`).then((r) => r.data),

  prebook: (privateLink: string, booking_code: string, payment_mode = 'Limit') =>
    apiClient.post(`/book/${privateLink}/prebook/`, { booking_code, payment_mode }).then((r) => r.data),

  confirm: (
    privateLink: string,
    payload: {
      package_id: string
      guest_email: string
      guest_phone: string
      num_rooms: number
      guest_details: CustomerDetail[]
    }
  ) =>
    apiClient
      .post<{
        booking_id: string
        confirmation_number: string
        total_fare: number
        event_name: string
        package_name: string
      }>(`/book/${privateLink}/confirm/`, payload)
      .then((r) => r.data),

  getBookingConfirmation: (privateLink: string, bookingId: string) =>
    apiClient.get<Booking>(`/book/${privateLink}/confirm/${bookingId}/`).then((r) => r.data),

  /** Verify whether an email is on the guest allowlist for this event */
  verifyEmail: (privateLink: string, email: string) =>
    apiClient
      .post<{ allowed: boolean }>(`/book/${privateLink}/verify-email/`, { email })
      .then((r) => r.data),
}

// ── AI Event Ingestion ────────────────────────────────────────────────────────

export interface ExtractedEventData {
  name: string | null
  venue_name: string | null
  description: string | null
  hotel_name_hint: string | null
  city_name_hint: string | null
  country_name_hint: string | null
  start_date: string | null
  end_date: string | null
  validity_date: string | null
  guest_nationality: string | null
  estimated_rooms: number | null
  confidence_score: number
  raw_warnings: string[]
}

export const ingestApi = {
  /** Upload a PDF or TXT file and get back extracted event data from Llama 3.2 */
  upload: (file: File): Promise<ExtractedEventData> => {
    const form = new FormData()
    form.append('file', file)
    return apiClient
      .post<ExtractedEventData>('/events/ingest/', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 130_000, // 130 s to match server-side 120 s
      })
      .then((r) => r.data)
  },

  /** Check if Ollama + llama3.2 are ready before the user uploads */
  health: () =>
    apiClient.get<{ status: string; model: string; available_models: string[] }>(
      '/events/ingest/health/'
    ).then((r) => r.data),
}

