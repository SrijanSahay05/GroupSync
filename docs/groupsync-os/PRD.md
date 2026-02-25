# PRD: TBO GroupSync — Group Travel Inventory & Booking Platform

> **Hackathon Build** | Target: MVP Demo
> **Stack:** Django 5.x + DRF (API), FastAPI + LangGraph (AI Layer), React 18 + Vite (Frontend)
> **External API:** TBO Holidays Hotel API V2.1 (JSON-based, Basic Auth)

---

## 1. Problem Statement

Event planners and travel agents currently manage group hotel bookings through spreadsheets, email threads, and manual rooming lists. There is no unified platform to create restricted hotel inventory for a specific group, share it via a private link, and let guests self-book within defined rules — all while giving the planner real-time visibility.

## 2. Core Concept

**"A private, group-locked hotel inventory management panel with a controlled guest booking interface — powered by TBO's real-time hotel supply."**

The system does three things:

1. **Creates group-specific inventory** — Planner searches TBO's hotel network, selects rooms at live rates, and locks them to an event.
2. **Locks it to that group** — accessible only via a private link, not publicly visible, with an expiry date. Rate Parity is enforced (MICE rates never leak publicly).
3. **Lets guests book within rules** — max rooms per guest, booking deadline, payment required. Bookings are confirmed in real-time against TBO's supply.

Think of it as a **private ticketing system, but for hotel rooms and travel packages, backed by TBO's live hotel inventory**.

---

## 3. Target Personas

| Persona | Role | Primary Goal |
|---|---|---|
| **Event Planner / Travel Agent** | Searches hotels on TBO, creates events, defines packages, monitors bookings | Replace spreadsheets with a real-time dashboard backed by live hotel data |
| **Event Guest** | Receives private link, selects package, books & pays | Seamless self-service booking without back-and-forth |

---

## 4. TBO Hotel API Integration Layer

### 4.1 API Configuration

| Setting | Value |
|---|---|
| **Test BaseURL** | `http://api.tbotechnology.in/TBOHolidays_HotelAPI` |
| **Live BaseURL** | `{Live-URL}/HotelAPI` |
| **Auth** | Basic Auth (TBO-provided Username + Password) |
| **Content-Type** | `application/json` |
| **Method** | All endpoints use `POST` (except CountryList & HotelCodeList which use `GET`) |

### 4.2 API Endpoints Used

| TBO API | Endpoint | Our Usage | Timeout |
|---|---|---|---|
| **Search** | `{BaseURL}/Search` | Planner searches available rooms for a hotel + dates + guest config | 5–23s |
| **PreBook** | `{BaseURL}/PreBook` | Validate room availability & get final pricing + cancel policies before guest confirms | 23s |
| **Book** | `{BaseURL}/Book` | Confirm the booking when a guest completes their reservation | 120s |
| **Cancel** | `{BaseURL}/Cancel` | Planner cancels a guest's booking from the dashboard | — |
| **BookingDetail** | `{BaseURL}/BookingDetail` | Fetch full booking details by ConfirmationNumber or BookingReferenceId | — |
| **CountryList** | `{BaseURL}/CountryList` | Populate country dropdown for planner hotel search (GET, no body) | — |
| **CityList** | `{BaseURL}/CityList` | Populate city dropdown based on selected country | — |
| **HotelCodeList** | `{BaseURL}/hotelcodelist` | Get all TBO hotel codes (GET, no body) | — |
| **TBOHotelCodeList** | `{BaseURL}/TBOHotelCodeList` | Get hotels for a specific city code (with details if `IsDetailedResponse: true`) | — |
| **HotelDetails** | `{BaseURL}/HotelDetails` | Get hotel info, images, facilities, room-level details for display | — |

> **Critical:** The entire Search → PreBook → Book flow must complete within **30 minutes** or the session (BookingCode) expires (status `315 BOOKINGCODE_EXPIRED`).

### 4.3 Response Status Codes to Handle

| Status | Code | Handling |
|---|---|---|
| `SUCCESS` | 200 | Proceed normally |
| `NO_AVAILABILITY` | 201 | Show "No rooms available" to planner/guest |
| `RATE_UNAVAILABLE` | 207 | Re-trigger Search; rate expired |
| `BOOKING_FAIL` | 405 | Show error; prompt retry |
| `CANCEL_FAIL` | 479 | Show error; log for manual intervention |
| `UNAUTHORIZED` | 401 | Check API credentials config |
| `INVALID_REQUEST` | 400 | Validate request payload |
| `LIMIT_EXCEEDED` | 429 | Implement backoff; respect QPS limits |
| `BOOKINGCODE_EXPIRED` | 315 | Re-run Search → PreBook flow |
| `INSUFFICIENT_BALANCE` | 300 | Alert admin; agency funds depleted |
| `UNEXPECTED_ERROR` | 500 | Log full request/response; escalate to TBO support |

---

## 5. Product Architecture — Four Modules (Updated with TBO Integration)

### Module 1: Event Management Engine *(Planner-facing)*

**Purpose:** Create event, search TBO hotels, and configure group inventory.

| Feature | Details | Priority |
|---|---|---|
| Create Event | Fields: Event Name, Event Dates, Guest Nationality (ISO alpha-2) | P0 |
| **Search Hotels (TBO)** | Planner enters city/hotel codes, check-in/out dates, room config → calls `TBO Search API` | P0 |
| **View Hotel Details (TBO)** | Fetch hotel images, facilities, descriptions, room-level info via `TBO HotelDetails API` (with `IsRoomDetailRequired: true`) | P0 |
| Select & Lock Rooms | Planner picks rooms from Search results; stores `BookingCode` for each selected room | P0 |
| Define Packages | Package name, selected TBO room(s), ancillaries from TBO `Inclusion` field, price (markup over TBO rate), max rooms | P0 |
| Generate Private Link | Unique, obfuscated URL per event (UUID-based) | P0 |
| Set Booking Rules | Max rooms/guest, booking deadline (validity date), payment requirements | P0 |
| Bulk Guest Invitations | Upload CSV of guests → trigger email invites with private link | P1 |

**Planner Hotel Search Flow:**
```
1. Planner selects Country → CityList API → City
2. City → TBOHotelCodeList API → Hotel codes for that city
3. Planner configures: CheckIn, CheckOut, PaxRooms (Adults, Children, ChildrenAges), GuestNationality
4. System calls TBO Search API with up to 100 hotel codes per request
5. Results displayed: Room Name, TotalFare, TotalTax, MealType, IsRefundable, Inclusions, Supplements
6. Planner selects rooms → BookingCode stored per package
```

**Example TBO Search Request (built by our backend):**
```json
{
  "CheckIn": "2026-12-10",
  "CheckOut": "2026-12-13",
  "HotelCodes": "1247101,1120548",
  "GuestNationality": "IN",
  "PaxRooms": [
    { "Adults": 2, "Children": 0, "ChildrenAges": [] }
  ],
  "ResponseTime": 23.0,
  "IsDetailedResponse": false,
  "Filters": {
    "Refundable": false,
    "NoOfRooms": 0,
    "MealType": "All"
  }
}
```

### Module 2: Inventory & Package Engine *(Backend logic)*

**Purpose:** Real-time inventory tracking, TBO availability validation, and rule enforcement.

| Feature | Details | Priority |
|---|---|---|
| Live Inventory Tracking | Decrement available count on each confirmed booking | P0 |
| **PreBook Validation (TBO)** | Before confirming any guest booking, call `TBO PreBook API` to verify availability + get final price, cancel policies, amenities, and rate conditions | P0 |
| **Price Sync** | Compare PreBook `TotalFare` with stored Search `TotalFare`; alert if price changed | P0 |
| Package Availability | Track remaining slots per package; block bookings when sold out | P0 |
| Booking Rule Enforcement | Max rooms/guest, booking deadline, payment validation | P0 |
| **Supplement Display** | Surface `AtProperty` supplements (mandatory hotel charges) to guests before booking | P0 |
| Dynamic Cut-off Alerts | If <80% booked by X date → auto-notify planner to release rooms | P2 |

**PreBook is mandatory before every Book call.** The PreBook response provides:
- Final `TotalFare`, `TotalTax`, `ExtraGuestCharges`
- `CancelPolicies` (with `FromDate`, `ChargeType`, `CancellationCharge`)
- `RateConditions` (hotel norms — must be displayed to guest)
- `Amenities` list
- `Supplements` (especially `AtProperty` type — guest pays at hotel)
- `CreditCardBillingOptions` (if payment mode is credit card)
- `RecommendedSellingRate` (B2C clients cannot sell below this)

### Module 3: Guest Booking Microsite *(Guest-facing)*

**Purpose:** What guests see when they open the private link.

| Feature | Details | Priority |
|---|---|---|
| Private Link Access | UUID-gated route; no auth required, link = access | P0 |
| Event Landing Page | Event-branded header, itinerary overview, hotel details + images (from TBO HotelDetails API) | P0 |
| Package Cards | Display packages with: room name, inclusions, meal type, price, remaining count, refundable badge | P0 |
| **Rate Conditions & Supplements** | Show TBO `RateConditions` and `AtProperty` supplements before booking step | P0 |
| Booking Form | Fields: Title (Mr/Mrs/Ms), FirstName, LastName, Email, Phone, Number of Rooms, Type (Adult/Child) | P0 |
| Booking Constraints | Enforce max rooms/guest; block expired events; block sold-out packages | P0 |
| **Real-Time Booking (TBO)** | On submit: PreBook → validate → Book → return ConfirmationNumber | P0 |
| Payment Flow | PaymentMode: `Limit` (default for hackathon) or mock payment UI | P1 |
| Instant Confirmation | On-screen confirmation with TBO `ConfirmationNumber` + email | P0 |

**Guest Booking Flow (with TBO API):**
```
1. Guest opens private link → sees event details + available packages
2. Guest selects package → enters details (Title, FirstName, LastName, Type per room)
3. Frontend submits to our backend
4. Backend calls TBO PreBook API (BookingCode + PaymentMode: "Limit")
   → Validates: Status 200? Room still available? Price changed?
   → If RATE_UNAVAILABLE (207): inform guest, re-search
5. Backend calls TBO Book API with:
   - BookingCode (from Search)
   - CustomerDetails (array of CustomerNames per room)
   - ClientReferenceId (our internal booking UUID)
   - BookingReferenceId (our event + package ref)
   - TotalFare (from PreBook)
   - EmailId, PhoneNumber
   - BookingType: "Voucher"
   - PaymentMode: "Limit"
6. TBO returns: ConfirmationNumber
7. Backend stores ConfirmationNumber, decrements inventory
8. Guest sees confirmation screen
```

**Example TBO Book Request (built by our backend):**
```json
{
  "BookingCode": "1247101!TB!1!TB!d6f7ec94-fd7a-4d62-b04b-2b9508b8c25d",
  "CustomerDetails": [
    {
      "CustomerNames": [
        { "Title": "Mr", "FirstName": "Rahul", "LastName": "Sharma", "Type": "Adult" },
        { "Title": "Mrs", "FirstName": "Priya", "LastName": "Sharma", "Type": "Adult" }
      ]
    }
  ],
  "ClientReferenceId": "evt-abc123-bkg-001",
  "BookingReferenceId": "GS-WED-2026-001",
  "TotalFare": 152.88,
  "EmailId": "rahul@example.com",
  "PhoneNumber": "919876543210",
  "BookingType": "Voucher",
  "PaymentMode": "Limit"
}
```

### Module 4: Planner Dashboard *(Planner-facing)*

**Purpose:** Real-time monitoring and management.

| Feature | Details | Priority |
|---|---|---|
| Inventory Overview | Table: Package → Total / Booked / Remaining | P0 |
| Guest List | Searchable list with name, contact, package, rooms, TBO ConfirmationNumber, booking status | P0 |
| **Booking Details (TBO)** | Click any booking → fetch full details via `TBO BookingDetail API` | P0 |
| Edit Booking | Modify guest details or room count (local only; TBO doesn't support edit — requires cancel + rebook) | P1 |
| **Cancel Booking (TBO)** | Cancel via `TBO Cancel API` using ConfirmationNumber → auto-restore inventory | P1 |
| Move Guest | Reassign guest to a different package (cancel old + book new via TBO) | P2 |
| Export Rooming List | Download CSV/PDF with guest names, room types, TBO confirmation numbers — for hotel check-in handoff | P1 |
| **Booking History (TBO)** | Fetch all bookings by date range via `BookingDetailsBasedOnDate API` | P2 |

**Cancel Flow:**
```
1. Planner clicks "Cancel" on a booking
2. Backend checks CancelPolicies to show cancellation charges
3. On confirm: POST to TBO Cancel API { "ConfirmationNumber": "FL1IMA" }
4. Status 200 → Mark as cancelled locally, restore inventory count
5. Status 479 (CANCEL_FAIL) → Show error, log for manual resolution
```

---

## 6. Data Models (Key Entities — Updated)

```
Event
├── id (UUID)
├── name
├── venue_name
├── tbo_hotel_code (String)         ← TBO hotel code
├── tbo_city_code (String)          ← TBO city code
├── guest_nationality (String)      ← ISO alpha-2 (e.g., "IN")
├── start_date / end_date
├── validity_date (link expiry)
├── private_link (unique slug)
├── created_by (FK → User)
└── status (draft / live / expired)

Package
├── id (UUID)
├── event (FK → Event)
├── name
├── num_nights
├── tbo_booking_code (String)       ← BookingCode from TBO Search response
├── tbo_room_name (String)          ← Room name from TBO (e.g., "Luxury Room, 1 King Bed")
├── tbo_room_id (String)            ← RoomID from TBO Search (for mapping to HotelDetails)
├── inclusion (String)              ← TBO Inclusion field
├── meal_type (String)              ← TBO MealType enum
├── is_refundable (Boolean)
├── base_price (Decimal)            ← TBO TotalFare
├── total_tax (Decimal)             ← TBO TotalTax
├── selling_price (Decimal)         ← Price shown to guests (>= RecommendedSellingRate)
├── recommended_selling_rate (Decimal) ← TBO minimum selling rate
├── supplements (JSON)              ← TBO Supplements array
├── cancel_policies (JSON)          ← TBO CancelPolicies array
├── max_rooms (Integer)
└── booked_rooms (Integer, denormalized)

Booking
├── id (UUID)
├── event (FK → Event)
├── package (FK → Package)
├── tbo_confirmation_number (String) ← From TBO Book response
├── tbo_booking_reference_id (String) ← Our ref sent to TBO
├── tbo_client_reference_id (String)  ← Our internal ref
├── guest_details (JSON)             ← Array of {Title, FirstName, LastName, Type}
├── guest_email
├── guest_phone
├── num_rooms
├── total_fare (Decimal)             ← TBO TotalFare at time of booking
├── payment_mode (String)            ← Limit / NewCard / SavedCard
├── payment_status (pending / paid / refunded)
├── booking_status (confirmed / cancelled / cancel_pending)
├── tbo_booking_status (String)      ← Raw TBO status
├── voucher_status (Boolean)
└── created_at

Guest (optional, for bulk invite flow)
├── id (UUID)
├── event (FK → Event)
├── name / email
├── invited_at
└── has_booked (boolean)

TBOHotelCache (optional, for performance)
├── hotel_code (String, PK)
├── hotel_name
├── city_name
├── rating
├── address
├── map (lat|lng)
├── images (JSON)
├── facilities (JSON)
├── description (Text)
└── last_fetched_at
```

---

## 7. API Endpoints (Core — Updated)

### Planner APIs (Auth Required)

| Method | Endpoint | Description | TBO API Used |
|---|---|---|---|
| GET | `/api/tbo/countries/` | List all countries | `CountryList` |
| POST | `/api/tbo/cities/` | List cities for a country | `CityList` |
| POST | `/api/tbo/hotels/` | List hotels for a city | `TBOHotelCodeList` |
| POST | `/api/tbo/hotel-details/` | Get hotel info + images + room details | `HotelDetails` |
| POST | `/api/tbo/search/` | Search available rooms for given hotel + dates + guests | `Search` |
| POST | `/api/events/` | Create event (with TBO hotel code, dates, selected rooms) | — |
| GET | `/api/events/{id}/` | Get event details | — |
| PUT | `/api/events/{id}/` | Update event | — |
| POST | `/api/events/{id}/packages/` | Add package (with TBO BookingCode + room details) | — |
| GET | `/api/events/{id}/dashboard/` | Dashboard stats (inventory + bookings) | — |
| GET | `/api/events/{id}/guests/` | Guest list with booking details | — |
| POST | `/api/bookings/{id}/cancel/` | Cancel booking | `Cancel` |
| GET | `/api/bookings/{id}/details/` | Get full booking details from TBO | `BookingDetail` |
| GET | `/api/events/{id}/export/` | Export rooming list (CSV) | — |
| POST | `/api/events/{id}/invite/` | Bulk invite via CSV upload | — |

### Guest APIs (No Auth — Link-gated)

| Method | Endpoint | Description | TBO API Used |
|---|---|---|---|
| GET | `/api/book/{private_link}/` | Get event info + available packages + hotel images | — |
| POST | `/api/book/{private_link}/prebook/` | Validate availability + get final price | `PreBook` |
| POST | `/api/book/{private_link}/confirm/` | Submit booking | `Book` |
| GET | `/api/book/{private_link}/confirm/{booking_id}/` | Booking confirmation details | `BookingDetail` |

---

## 8. Frontend Routes

| Route | Component | Access |
|---|---|---|
| `/login` | Planner Login | Public |
| `/dashboard` | Event List | Planner (auth) |
| `/dashboard/create` | Create Event — includes TBO Hotel Search wizard | Planner (auth) |
| `/dashboard/event/:id` | Event Dashboard (stats, guests, packages) | Planner (auth) |
| `/e/:privateLink` | Guest Microsite — Landing + Packages + Hotel Images | Public (link-gated) |
| `/e/:privateLink/book` | Guest Booking Form (with rate conditions + supplements) | Public (link-gated) |
| `/e/:privateLink/confirm/:bookingId` | Booking Confirmation (TBO ConfirmationNumber) | Public (link-gated) |

---

## 9. TBO API Integration — Implementation Notes

### 9.1 Backend Service Layer (`apps/api/services/tbo_service.py`)

```python
# Proxy service that wraps all TBO API calls
# - Manages Basic Auth headers
# - Handles timeouts (Search: 23s, PreBook: 23s, Book: 120s)
# - Parses response status codes
# - Logs full request/response for debugging (with correlation IDs)
# - Implements retry logic for 429 (QPS exceeded) with exponential backoff

class TBOHotelService:
    BASE_URL = settings.TBO_API_BASE_URL
    AUTH = (settings.TBO_USERNAME, settings.TBO_PASSWORD)
    
    def search(self, check_in, check_out, hotel_codes, nationality, pax_rooms, filters=None)
    def prebook(self, booking_code, payment_mode="Limit")
    def book(self, booking_code, customer_details, total_fare, email, phone, ...)
    def cancel(self, confirmation_number)
    def booking_detail(self, confirmation_number=None, booking_reference_id=None)
    def country_list(self)
    def city_list(self, country_code)
    def hotel_details(self, hotel_code, language="EN", is_room_detail_required=True)
    def tbo_hotel_code_list(self, city_code, is_detailed=True)
```

### 9.2 Key Implementation Rules

1. **Never hardcode guest nationality** — always use the event's configured `guest_nationality` field (TBO strongly warns against this).
2. **Always PreBook before Book** — never skip PreBook; it provides final pricing and cancel policies.
3. **Display `AtProperty` supplements** — these are mandatory charges guests pay at the hotel; must be visible before booking.
4. **Respect `RecommendedSellingRate`** — B2C selling price must be ≥ this value.
5. **Handle BookingCode expiry** — the 30-minute session window means we should PreBook close to the actual Book call, not at event creation time.
6. **On Book timeout/failure** — call `BookingDetail` with `BookingReferenceId` after 120 seconds to check actual status. This is mandatory per TBO docs.
7. **Pass `IsDetailedResponse: false`** in Search for faster responses (TBO recommendation). Use PreBook for detailed cancel policies.
8. **Store TBO ConfirmationNumber** — this is the key identifier for Cancel and BookingDetail calls.
9. **Room ID Mapping** — Search API returns `RoomID`; map to `RoomId` in HotelDetails API for room-specific images/details. If RoomID is `0`, mapping is unavailable.

### 9.3 Session/BookingCode Strategy

The `BookingCode` from TBO Search is valid for **30 minutes**. For a hackathon demo, two approaches:

**Option A (Simple — Recommended for Demo):**
- Planner searches TBO during event creation → stores BookingCode per package
- When guest books (within 30 min of a fresh search): PreBook → Book
- If expired: auto-re-search in background, get new BookingCode, then PreBook → Book

**Option B (Robust — Post-Hackathon):**
- Don't store BookingCode at event creation
- When guest clicks "Book": trigger Search → PreBook → Book in sequence
- Slower but always fresh; no expiry issues

---

## 10. Hackathon MVP Scope (Updated)

### ✅ Build (Demo-Ready)

- TBO Hotel Search integration (Country → City → Hotels → Search rooms)
- Hotel details display with images (TBO HotelDetails API)
- Event creation with TBO-backed inventory + packages
- Private link generation (UUID slug)
- Guest microsite: view packages (with TBO room names, meal types, refundable badges) → fill form → PreBook → Book → confirmation
- Real-time inventory decrement on booking
- TBO ConfirmationNumber displayed on confirmation
- Planner dashboard: inventory table + guest list with TBO confirmation numbers
- Cancel booking via TBO Cancel API
- Export rooming list as CSV (with TBO confirmation numbers)

### ⏳ Mock / Simulate

- Payment gateway — use `PaymentMode: "Limit"` (TBO agency balance) for all bookings; show mock payment UI for guest UX
- Email notifications (log to console or show toast)
- Bulk CSV invite (show UI, hardcode 3-4 sample guests)
- BookingCode refresh on expiry (show "refreshing rates..." for demo)

### 🚫 Skip for Now

- Credit card payment flow (NewCard/SavedCard modes with TBO `CreditCardBillingOptions`)
- Dynamic cut-off alerts
- Multi-hotel / multi-venue support per event
- Guest authentication / login
- HCN (Hotel Confirmation Number) retrieval via SLA-based polling
- `BookingDetailsBasedOnDate` bulk reporting
- AI-powered features (save for V2)

---

## 11. Key Selling Points (For Demo Pitch)

1. **Live TBO Supply** — Real hotel rooms, real-time pricing. Not mock data — actual TBO hotel inventory with live availability.
2. **Rate Parity Security** — Private, obfuscated links ensure negotiated MICE rates never leak to OTAs. This protects hotel partner pricing.
3. **Search → Book in One Platform** — Planner searches TBO's global hotel network, creates packages, and guests self-book — all in one flow.
4. **Zero Spreadsheets** — Planners get a live dashboard with TBO confirmation numbers instead of juggling Excel + WhatsApp + email.
5. **Self-Service Guests** — Guests book directly with real-time availability checks; no manual back-and-forth.
6. **Real-Time Sync** — Every booking is validated against TBO's live inventory. No overbooking.
7. **Hotel-Ready Export** — Rooming list export with TBO confirmation numbers bridges the gap between the platform and hotel check-in systems.
8. **Cancellation Policy Transparency** — TBO cancel policies shown upfront to guests before booking.

---

## 12. Success Metrics (Post-Hackathon)

| Metric | Target |
|---|---|
| Event creation → live link | < 5 minutes |
| Guest booking flow (including TBO PreBook + Book) | < 2 minutes end-to-end |
| Inventory accuracy | 100% sync (no overbooking) — guaranteed by TBO PreBook validation |
| TBO API success rate | > 95% (handle 201, 207, 315 gracefully) |
| Planner manual effort reduction | 80%+ vs spreadsheet workflow |

---

## 13. Technical Notes

- **TBO Auth Config:** Store `TBO_USERNAME`, `TBO_PASSWORD`, `TBO_API_BASE_URL` in environment variables (Django split settings: `dev.py` vs `prod.py`). Never commit credentials.
- **Timeout handling:** Use `httpx` or `requests` with explicit timeouts: Search=23s, PreBook=23s, Book=120s. Wrap in Celery tasks for long-running Book calls if needed.
- **Inventory atomicity:** Use Django's `F()` expressions or `select_for_update()` to prevent race conditions on concurrent bookings. Double-validate via TBO PreBook.
- **BookingCode refresh:** If a guest tries to book and gets `315 BOOKINGCODE_EXPIRED`, auto-re-search with same params, get new BookingCode, and retry PreBook → Book transparently.
- **Private link security:** UUID v4 slugs (128-bit entropy). No sequential IDs. Add expiry check middleware.
- **Frontend state:** Use TanStack Query for real-time dashboard polling (refetch every 10s). Loading states for TBO API calls (Search can take up to 23s).
- **Existing infra leverage:** JWT auth, Celery (for async Book calls + email/export jobs), Docker compose, Nginx proxy, structured logging with correlation IDs — all already configured in Forge.
- **Error logging:** Log full TBO request/response JSON on any non-200 status. Use the existing request_id correlation system for tracing TBO calls across services.

---

## Appendix: TBO API Quick Reference

### Enumerations

| Type | Values |
|---|---|
| **PaxType** | `Adult`, `Child` |
| **MealType** | `All_Inclusive_All_Meal`, `Full_Board`, `Half_Board`, `Room_Only`, `BreakFast`, `Lunch`, `Dinner`, `BreakFast_Lunch`, `Breakfast_For_1`, `Breakfast_For_2` |
| **MealPlan (Filter)** | `All`, `WithMeal`, `RoomOnly` |
| **StarRating** | `OneStar`, `TwoStar`, `ThreeStar`, `FourStar`, `FiveStar` |
| **PaymentMode** | `Limit`, `SavedCard`, `NewCard` |
| **BookingType** | `Voucher` |
| **BookingStatus** | `Confirmed`, `Cancelled`, `CancellationInProgress`, `CancelPending`, `CxlRequestSentToHotel`, `CancelledAndRefundAwaited` |
| **Guest Title** | `Mr`, `Mrs`, `Ms` |

### Supplement Types
- `Included` — price already in TotalFare
- `AtProperty` — guest must pay at hotel (MUST display to guest before booking)