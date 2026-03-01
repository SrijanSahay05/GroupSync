"""
GroupSync — URL Patterns
"""
from django.urls import path

from .views import (
    BookingCancelView,
    BookingDetailView,
    DemoHotelSearchView,
    EventBulkInviteView,
    EventDashboardView,
    EventDetailView,
    EventExportView,
    EventGuestListView,
    EventIngestHealthView,
    EventIngestView,
    EventListCreateView,
    GuestBookingConfirmationView,
    GuestConfirmBookingView,
    GuestEmailVerifyView,
    GuestEventView,
    GuestPreBookView,
    PackageDetailView,
    PackageListCreateView,
    TBOCityListView,
    TBOCountryListView,
    TBOHotelDetailsView,
    TBOHotelListView,
    TBOSearchView,
)

urlpatterns = [
    # ── TBO Proxy (Planner, auth required) ─────────────────────────────────
    path("tbo/countries/", TBOCountryListView.as_view(), name="tbo-countries"),
    path("tbo/cities/", TBOCityListView.as_view(), name="tbo-cities"),
    path("tbo/hotels/", TBOHotelListView.as_view(), name="tbo-hotels"),
    path("tbo/hotel-details/", TBOHotelDetailsView.as_view(), name="tbo-hotel-details"),
    path("tbo/search/", TBOSearchView.as_view(), name="tbo-search"),
    path("tbo/demo-search/", DemoHotelSearchView.as_view(), name="tbo-demo-search"),

    # ── Events ──────────────────────────────────────────────────────────────
    path("events/", EventListCreateView.as_view(), name="event-list-create"),
    path("events/<uuid:pk>/", EventDetailView.as_view(), name="event-detail"),
    path("events/<uuid:pk>/dashboard/", EventDashboardView.as_view(), name="event-dashboard"),
    path("events/<uuid:event_id>/guests/", EventGuestListView.as_view(), name="event-guests"),
    path("events/<uuid:event_id>/export/", EventExportView.as_view(), name="event-export"),
    path("events/<uuid:event_id>/invite/", EventBulkInviteView.as_view(), name="event-invite"),

    # ── AI Event Ingestion ───────────────────────────────────────────────────
    path("events/ingest/", EventIngestView.as_view(), name="event-ingest"),
    path("events/ingest/health/", EventIngestHealthView.as_view(), name="event-ingest-health"),

    # ── Packages ────────────────────────────────────────────────────────────
    path("events/<uuid:event_id>/packages/", PackageListCreateView.as_view(), name="package-list-create"),
    path("events/<uuid:event_id>/packages/<uuid:pk>/", PackageDetailView.as_view(), name="package-detail"),

    # ── Bookings (Planner management) ───────────────────────────────────────
    path("bookings/<uuid:pk>/details/", BookingDetailView.as_view(), name="booking-detail"),
    path("bookings/<uuid:pk>/cancel/", BookingCancelView.as_view(), name="booking-cancel"),

    # ── Guest Microsite (No auth) ────────────────────────────────────────────
    path("book/<slug:private_link>/", GuestEventView.as_view(), name="guest-event"),
    path("book/<slug:private_link>/verify-email/", GuestEmailVerifyView.as_view(), name="guest-verify-email"),
    path("book/<slug:private_link>/prebook/", GuestPreBookView.as_view(), name="guest-prebook"),
    path("book/<slug:private_link>/confirm/", GuestConfirmBookingView.as_view(), name="guest-confirm"),
    path(
        "book/<slug:private_link>/confirm/<uuid:booking_id>/",
        GuestBookingConfirmationView.as_view(),
        name="guest-confirmation-detail",
    ),
]
