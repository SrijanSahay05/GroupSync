"""
GroupSync — Views
Planner APIs (auth required) + Guest APIs (link-gated, no auth).
"""
import csv
import io
import logging
import os
import uuid

import httpx
from rest_framework.parsers import MultiPartParser

from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .models import Booking, Event, Guest, InventoryLedger, Package, TBOHotelCache


class GuestBookingThrottle(AnonRateThrottle):
    rate = "10/hour"


from .serializers import (
    BookingSerializer,
    DashboardBookingSerializer,
    EventListSerializer,
    EventSerializer,
    GuestBookingCreateSerializer,
    GuestSerializer,
    PackageSerializer,
    TBOCityListRequestSerializer,
    TBOHotelDetailsRequestSerializer,
    TBOHotelListRequestSerializer,
    TBOPreBookRequestSerializer,
    TBOSearchRequestSerializer,
)
from .services.tbo_service import TBOError, tbo_service

logger = logging.getLogger(__name__)


# ── TBO Proxy Views ──────────────────────────────────────────────────────────

class TBOCountryListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            countries = tbo_service.country_list()
            return Response(countries)
        except TBOError as e:
            return Response({"error": e.message, "tbo_code": e.status_code}, status=502)


class TBOCityListView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ser = TBOCityListRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            cities = tbo_service.city_list(ser.validated_data["country_code"])
            return Response(cities)
        except TBOError as e:
            return Response({"error": e.message, "tbo_code": e.status_code}, status=502)


class TBOHotelListView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ser = TBOHotelListRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            hotels = tbo_service.tbo_hotel_code_list(
                ser.validated_data["city_code"],
                is_detailed=ser.validated_data["is_detailed"],
            )
            return Response(hotels)
        except TBOError as e:
            return Response({"error": e.message, "tbo_code": e.status_code}, status=502)


class TBOHotelDetailsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ser = TBOHotelDetailsRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        hotel_code = ser.validated_data["hotel_code"]
        try:
            # Try cache first
            cached = TBOHotelCache.objects.filter(hotel_code=hotel_code).first()
            if cached and cached.raw_data:
                return Response(cached.raw_data)

            details = tbo_service.hotel_details(hotel_code)

            # Cache the result
            TBOHotelCache.objects.update_or_create(
                hotel_code=hotel_code,
                defaults={
                    "hotel_name": details.get("HotelName", ""),
                    "city_name": details.get("CityName", ""),
                    "rating": str(details.get("HotelRating", "")),
                    "address": details.get("Address", ""),
                    "images": details.get("Images", []),
                    "facilities": details.get("Facilities", []),
                    "description": details.get("Description", ""),
                    "raw_data": details,
                },
            )
            return Response(details)
        except TBOError as e:
            return Response({"error": e.message, "tbo_code": e.status_code}, status=502)


class TBOSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ser = TBOSearchRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        try:
            results = tbo_service.search(
                check_in=d["check_in"].isoformat(),
                check_out=d["check_out"].isoformat(),
                hotel_codes=d["hotel_codes"],
                guest_nationality=d["guest_nationality"],
                pax_rooms=d["pax_rooms"],
                filters=d.get("filters") or None,
            )
            return Response(results)
        except TBOError as e:
            return Response({"error": e.message, "tbo_code": e.status_code}, status=502)


# ── Event Views ───────────────────────────────────────────────────────────────

class EventListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        events = Event.objects.filter(created_by=request.user).prefetch_related("packages", "bookings")
        ser = EventListSerializer(events, many=True)
        return Response(ser.data)

    def post(self, request):
        ser = EventSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        event = ser.save()
        return Response(EventSerializer(event, context={"request": request}).data, status=status.HTTP_201_CREATED)


class EventDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_event(self, request, pk):
        return get_object_or_404(Event, pk=pk, created_by=request.user)

    def get(self, request, pk):
        event = self._get_event(request, pk)
        return Response(EventSerializer(event, context={"request": request}).data)

    def put(self, request, pk):
        event = self._get_event(request, pk)
        ser = EventSerializer(event, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        event = self._get_event(request, pk)
        event.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class EventDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        event = get_object_or_404(Event, pk=pk, created_by=request.user)
        packages = event.packages.all()
        bookings = event.bookings.filter(booking_status=Booking.BookingStatus.CONFIRMED)

        package_stats = [
            {
                "id": str(p.id),
                "name": p.name,
                "tbo_room_name": p.tbo_room_name,
                "selling_price": str(p.selling_price),
                "max_rooms": p.max_rooms,
                "booked_rooms": p.booked_rooms,
                "available_rooms": p.available_rooms,
            }
            for p in packages
        ]

        return Response(
            {
                "event": EventListSerializer(event).data,
                "package_stats": package_stats,
                "total_bookings": bookings.count(),
                "total_revenue": sum(b.total_fare for b in bookings),
                "bookings": DashboardBookingSerializer(bookings, many=True).data,
            }
        )


# ── Package Views ─────────────────────────────────────────────────────────────

class PackageListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id, created_by=request.user)
        ser = PackageSerializer(event.packages.all(), many=True)
        return Response(ser.data)

    def post(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id, created_by=request.user)
        data = {**request.data, "event": str(event.id)}
        ser = PackageSerializer(data=data)
        ser.is_valid(raise_exception=True)
        package = ser.save()
        return Response(PackageSerializer(package).data, status=status.HTTP_201_CREATED)


class PackageDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_package(self, request, event_id, pk):
        return get_object_or_404(Package, pk=pk, event__id=event_id, event__created_by=request.user)

    def get(self, request, event_id, pk):
        package = self._get_package(request, event_id, pk)
        return Response(PackageSerializer(package).data)

    def put(self, request, event_id, pk):
        package = self._get_package(request, event_id, pk)
        ser = PackageSerializer(package, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, event_id, pk):
        package = self._get_package(request, event_id, pk)
        package.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ── Guest List + Invite ───────────────────────────────────────────────────────

class EventGuestListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id, created_by=request.user)
        bookings = event.bookings.select_related("package").order_by("-created_at")
        return Response(DashboardBookingSerializer(bookings, many=True).data)


class EventBulkInviteView(APIView):
    """
    POST /api/events/{event_id}/invite/
    Accepts JSON {"guests": [{"name": "...", "email": "..."}]}
    OR multipart CSV upload with field "file".
    Upserts Guest records and returns created/updated counts.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id, created_by=request.user)

        guest_list = []

        # Try CSV upload first
        csv_file = request.FILES.get("file")
        if csv_file:
            try:
                content = csv_file.read().decode("utf-8-sig")  # handle BOM
                reader = csv.DictReader(io.StringIO(content))
                fieldnames = [f.strip().lower() for f in (reader.fieldnames or [])]
                has_email_col = "email" in fieldnames

                if has_email_col:
                    for row in reader:
                        email = (row.get("email") or row.get("Email") or "").strip().lower()
                        name = (row.get("name") or row.get("Name") or "").strip()
                        if email and "@" in email:
                            if not name:
                                name = email.split("@")[0]
                            guest_list.append({"name": name, "email": email})
                else:
                    # Plain email-per-line format (no headers)
                    for line in content.strip().splitlines():
                        email = line.strip().lower()
                        if email and "@" in email:
                            guest_list.append({"name": email.split("@")[0], "email": email})
            except Exception as exc:
                return Response({"error": f"CSV parse error: {exc}"}, status=400)
        else:
            # JSON body
            raw = request.data.get("guests")
            if not isinstance(raw, list):
                return Response({"error": "Provide 'guests' list or upload a CSV file."}, status=400)
            for item in raw:
                name = str(item.get("name") or "").strip()
                email = str(item.get("email") or "").strip().lower()
                if name and email:
                    guest_list.append({"name": name, "email": email})

        if not guest_list:
            return Response({"error": "No valid guests found."}, status=400)

        created_count = 0
        updated_count = 0
        for g in guest_list:
            _, created = Guest.objects.update_or_create(
                event=event,
                email=g["email"],
                defaults={"name": g["name"]},
            )
            if created:
                created_count += 1
            else:
                updated_count += 1
            logger.info("Guest invite: event=%s email=%s created=%s", event.id, g["email"], created)

        return Response(
            {
                "created": created_count,
                "updated": updated_count,
                "total": created_count + updated_count,
            },
            status=status.HTTP_200_OK,
        )


class EventExportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id, created_by=request.user)
        bookings = event.bookings.select_related("package").filter(
            booking_status=Booking.BookingStatus.CONFIRMED
        )

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "Booking ID", "Package", "Guest Email", "Guest Phone",
            "Num Rooms", "Total Fare", "TBO Confirmation", "Status", "Booked At",
        ])
        for b in bookings:
            writer.writerow([
                str(b.id), b.package.name, b.guest_email, b.guest_phone,
                b.num_rooms, b.total_fare, b.tbo_confirmation_number,
                b.booking_status, b.created_at.strftime("%Y-%m-%d %H:%M"),
            ])

        from django.http import HttpResponse
        response = HttpResponse(output.getvalue(), content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="rooming-list-{event.id}.csv"'
        return response


# ── Planner Booking Management ────────────────────────────────────────────────

class BookingDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        booking = get_object_or_404(Booking, pk=pk, event__created_by=request.user)
        # Optionally fetch live TBO details
        tbo_data = {}
        if booking.tbo_confirmation_number:
            try:
                tbo_data = tbo_service.booking_detail(
                    confirmation_number=booking.tbo_confirmation_number
                )
            except TBOError as e:
                logger.warning("TBO BookingDetail failed for %s: %s", booking.id, e)
        return Response({"booking": BookingSerializer(booking).data, "tbo_details": tbo_data})


class BookingCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        booking = get_object_or_404(Booking, pk=pk, event__created_by=request.user)
        if booking.booking_status == Booking.BookingStatus.CANCELLED:
            return Response({"error": "Booking is already cancelled."}, status=400)

        try:
            tbo_service.cancel(booking.tbo_confirmation_number)
        except TBOError as e:
            logger.error("TBO Cancel failed for booking %s: %s", booking.id, e)
            if e.status_code == 479:
                return Response(
                    {"error": "TBO cancel failed (CANCEL_FAIL). Logged for manual resolution."},
                    status=502,
                )
            return Response({"error": e.message}, status=502)

        with transaction.atomic():
            booking.booking_status = Booking.BookingStatus.CANCELLED
            booking.tbo_booking_status = "Cancelled"
            booking.save(update_fields=["booking_status", "tbo_booking_status"])
            # Restore inventory
            Package.objects.filter(pk=booking.package_id).update(
                booked_rooms=F("booked_rooms") - booking.num_rooms
            )
            InventoryLedger.objects.create(
                package=booking.package,
                booking=booking,
                action=InventoryLedger.Action.CANCEL,
                rooms_delta=-booking.num_rooms,
            )

        return Response({"status": "cancelled", "booking_id": str(booking.id)})


# ── Guest Microsite Views (No Auth) ──────────────────────────────────────────

class GuestEventView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, private_link):
        event = get_object_or_404(Event, private_link=private_link, status=Event.Status.LIVE)
        if event.is_expired:
            return Response({"error": "This booking link has expired."}, status=410)

        # Attach hotel images from cache if available
        hotel_cache = TBOHotelCache.objects.filter(hotel_code=event.tbo_hotel_code).first()
        hotel_images = hotel_cache.images if hotel_cache else []
        hotel_description = hotel_cache.description if hotel_cache else ""

        return Response(
            {
                "event": EventSerializer(event).data,
                "hotel_images": hotel_images,
                "hotel_description": hotel_description,
                "hotel_name": hotel_cache.hotel_name if hotel_cache else "",
                "hotel_rating": hotel_cache.rating if hotel_cache else "",
                "hotel_address": hotel_cache.address if hotel_cache else "",
                "has_guest_list": event.guests.exists(),
            }
        )


class GuestPreBookView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, private_link):
        event = get_object_or_404(Event, private_link=private_link, status=Event.Status.LIVE)
        if event.is_expired:
            return Response({"error": "Booking link expired."}, status=410)

        ser = TBOPreBookRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)

        try:
            result = tbo_service.prebook(
                ser.validated_data["booking_code"],
                payment_mode=ser.validated_data["payment_mode"],
            )
            return Response(result)
        except TBOError as e:
            if e.status_code == 207:
                return Response(
                    {"error": "RATE_UNAVAILABLE", "message": "Rate has changed. Please refresh and try again."},
                    status=409,
                )
            if e.status_code == 315:
                return Response(
                    {"error": "BOOKINGCODE_EXPIRED", "message": "Session expired. Please refresh the page."},
                    status=410,
                )
            return Response({"error": e.message, "tbo_code": e.status_code}, status=502)


class GuestConfirmBookingView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [GuestBookingThrottle]

    def post(self, request, private_link):
        event = get_object_or_404(Event, private_link=private_link, status=Event.Status.LIVE)
        if event.is_expired:
            return Response({"error": "Booking link expired."}, status=410)

        ser = GuestBookingCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        # Enforce guest list if the event has one
        if event.guests.exists():
            guest_email = d["guest_email"].strip().lower()
            if not event.guests.filter(email=guest_email).exists():
                return Response(
                    {"error": "Your email is not on the guest list for this event."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        package = get_object_or_404(Package, pk=d["package_id"], event=event)

        # Enforce per-guest room limit
        if package.max_rooms_per_guest > 0 and d["num_rooms"] > package.max_rooms_per_guest:
            return Response(
                {"error": f"Max {package.max_rooms_per_guest} room(s) per guest for this package."},
                status=409,
            )

        # Enforce available inventory
        if d["num_rooms"] > package.available_rooms:
            return Response(
                {"error": f"Only {package.available_rooms} room(s) available."},
                status=409,
            )

        # Enforce per-room occupancy limits defined on the package
        for room_idx, room_detail in enumerate(d["guest_details"], start=1):
            guests = room_detail.get("CustomerNames", [])
            adults = [g for g in guests if g.get("Type") == "Adult"]
            children = [g for g in guests if g.get("Type") == "Child"]

            if len(adults) > package.max_adults:
                return Response(
                    {
                        "error": (
                            f"Room {room_idx}: this package allows a maximum of "
                            f"{package.max_adults} adult(s) per room."
                        )
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            if len(children) > package.max_children:
                return Response(
                    {
                        "error": (
                            f"Room {room_idx}: this package allows a maximum of "
                            f"{package.max_children} child(ren) per room."
                        )
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            for child in children:
                child_age = child.get("Age") or 0
                if child_age > package.max_child_age:
                    return Response(
                        {
                            "error": (
                                f"Room {room_idx}: children must be "
                                f"{package.max_child_age} years or younger for this package."
                            )
                        },
                        status=status.HTTP_409_CONFLICT,
                    )

        client_ref = f"gs-{uuid.uuid4().hex[:12]}"
        booking_ref = f"GS-{str(event.id)[:8].upper()}-{client_ref[-6:].upper()}"

        is_demo = package.tbo_booking_code.upper().startswith("DEMO-")

        if is_demo:
            # Demo mode: skip TBO API calls, generate mock confirmation
            total_fare = float(package.selling_price)
            confirmation_number = f"DEMO-{uuid.uuid4().hex[:8].upper()}"
            tbo_status_str = "Confirmed"
            logger.info("Offline booking for event=%s package=%s", event.id, package.id)
        else:
            # Step 1: PreBook
            try:
                prebook_result = tbo_service.prebook(package.tbo_booking_code)
            except TBOError as e:
                if e.status_code in (207, 315):
                    return Response(
                        {"error": "RATE_UNAVAILABLE_OR_EXPIRED", "tbo_code": e.status_code},
                        status=409,
                    )
                return Response({"error": e.message, "tbo_code": e.status_code}, status=502)

            total_fare = float(prebook_result.get("TotalFare", package.selling_price))

            # Step 2: Book
            try:
                book_result = tbo_service.book(
                    booking_code=package.tbo_booking_code,
                    customer_details=d["guest_details"],
                    total_fare=total_fare,
                    email=d["guest_email"],
                    phone=d["guest_phone"],
                    client_reference_id=client_ref,
                    booking_reference_id=booking_ref,
                )
            except TBOError as e:
                logger.error("TBO Book failed for event %s package %s: %s", event.id, package.id, e)
                # Per TBO docs: check BookingDetail after failure
                try:
                    detail = tbo_service.booking_detail(booking_reference_id=booking_ref)
                    confirmation = detail.get("ConfirmationNumber", "")
                    tbo_status = detail.get("Status", "")
                    if confirmation:
                        book_result = {"ConfirmationNumber": confirmation, "Status": tbo_status}
                    else:
                        return Response({"error": "Booking failed. Please contact support."}, status=502)
                except TBOError:
                    return Response({"error": e.message, "tbo_code": e.status_code}, status=502)

            confirmation_number = book_result.get("ConfirmationNumber", "")
            tbo_status_str = book_result.get("Status", "Confirmed")

        # Step 3: Persist booking atomically
        with transaction.atomic():
            # Lock inventory row
            pkg_locked = Package.objects.select_for_update().get(pk=package.pk)
            if d["num_rooms"] > pkg_locked.available_rooms:
                return Response({"error": "Rooms sold out."}, status=409)

            booking = Booking.objects.create(
                event=event,
                package=package,
                tbo_confirmation_number=confirmation_number,
                tbo_booking_reference_id=booking_ref,
                tbo_client_reference_id=client_ref,
                tbo_booking_status=tbo_status_str,
                guest_details=d["guest_details"],
                guest_email=d["guest_email"],
                guest_phone=d["guest_phone"],
                num_rooms=d["num_rooms"],
                total_fare=total_fare,
            )
            Package.objects.filter(pk=package.pk).update(
                booked_rooms=F("booked_rooms") + d["num_rooms"]
            )
            InventoryLedger.objects.create(
                package=package,
                booking=booking,
                action=InventoryLedger.Action.BOOK,
                rooms_delta=d["num_rooms"],
            )

        logger.info(
            "Booking confirmed: event=%s package=%s confirmation=%s",
            event.id, package.id, confirmation_number,
        )

        return Response(
            {
                "booking_id": str(booking.id),
                "confirmation_number": confirmation_number,
                "total_fare": total_fare,
                "event_name": event.name,
                "package_name": package.name,
            },
            status=status.HTTP_201_CREATED,
        )


class GuestBookingConfirmationView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, private_link, booking_id):
        event = get_object_or_404(Event, private_link=private_link)
        booking = get_object_or_404(Booking, pk=booking_id, event=event)
        return Response(BookingSerializer(booking).data)


# ── Guest Email Verification ──────────────────────────────────────────────────

class GuestEmailVerifyView(APIView):
    """
    POST /api/book/:private_link/verify-email/
    Checks whether an email is allowed to book for this event.
    If the event has no guest list, everyone is allowed.
    """
    permission_classes = [AllowAny]

    def post(self, request, private_link):
        event = get_object_or_404(Event, private_link=private_link, status=Event.Status.LIVE)
        if event.is_expired:
            return Response({"error": "Booking link expired."}, status=410)

        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response({"error": "Email is required."}, status=400)

        if not event.guests.exists():
            return Response({"allowed": True})

        allowed = event.guests.filter(email=email).exists()
        return Response({"allowed": allowed})


# ── Demo Hotel Search ─────────────────────────────────────────────────────────

class DemoHotelSearchView(APIView):
    """
    POST /api/tbo/demo-search/
    Registers a hotel property and returns standard room availability results.
    Used when the property is not yet indexed in the live TBO search feed.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        hotel_name = (request.data.get("hotel_name") or "Hotel").strip()
        city_name = (request.data.get("city_name") or "").strip()
        num_nights = int(request.data.get("num_nights") or 1)

        hotel_code = f"GS-{uuid.uuid4().hex[:8].upper()}"
        TBOHotelCache.objects.update_or_create(
            hotel_code=hotel_code,
            defaults={
                "hotel_name": hotel_name,
                "city_name": city_name,
                "rating": "4",
                "address": city_name,
                "description": f"{hotel_name}, {city_name}".strip(", "),
                "images": [],
                "facilities": [],
                "raw_data": {"HotelName": hotel_name, "CityName": city_name},
            },
        )

        base_std = round(5000.0 * num_nights, 2)
        base_dlx = round(8000.0 * num_nights, 2)

        rooms = [
            {
                "Name": "Standard Room",
                "RoomID": f"ROOM-STD-{uuid.uuid4().hex[:6].upper()}",
                "BookingCode": f"DEMO-STD-{uuid.uuid4().hex[:16].upper()}",
                "TotalFare": base_std,
                "TotalTax": round(base_std * 0.18, 2),
                "MealType": "BreakFast",
                "IsRefundable": True,
                "Inclusion": "Breakfast included",
                "MaxAdults": 2,
                "MaxChildren": 2,
                "MaxChildAge": 12,
                "Supplements": [],
                "CancelPolicies": [],
            },
            {
                "Name": "Deluxe Room",
                "RoomID": f"ROOM-DLX-{uuid.uuid4().hex[:6].upper()}",
                "BookingCode": f"DEMO-DLX-{uuid.uuid4().hex[:16].upper()}",
                "TotalFare": base_dlx,
                "TotalTax": round(base_dlx * 0.18, 2),
                "MealType": "Half_Board",
                "IsRefundable": False,
                "Inclusion": "Breakfast and dinner included",
                "MaxAdults": 2,
                "MaxChildren": 2,
                "MaxChildAge": 12,
                "Supplements": [],
                "CancelPolicies": [],
            },
        ]

        return Response(
            [
                {
                    "HotelCode": hotel_code,
                    "HotelName": hotel_name,
                    "HotelCategory": "Standard",
                    "StarRating": "4",
                    "Rooms": rooms,
                }
            ]
        )


# ── AI Event Ingestion (Planner, auth required) ───────────────────────────────

AGENTS_BASE_URL = os.environ.get("AGENTS_BASE_URL", "http://agents:8001")
_INGEST_ENDPOINT = f"{AGENTS_BASE_URL}/api/agents/ingest/event"
_INGEST_HEALTH_ENDPOINT = f"{AGENTS_BASE_URL}/api/agents/ingest/health"
_INGEST_TIMEOUT = 120  # seconds — Llama 3.2 can be slow on CPU


class EventIngestView(APIView):
    """
    POST /api/events/ingest/
    Forwards a PDF / TXT briefing document to the agents service and returns
    ExtractedEventData JSON for the frontend preview modal.
    """
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"error": "No file provided. Send the document as a 'file' multipart field."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with httpx.Client(timeout=_INGEST_TIMEOUT) as client:
                resp = client.post(
                    _INGEST_ENDPOINT,
                    files={
                        "file": (
                            upload.name,
                            upload.read(),
                            upload.content_type or "application/octet-stream",
                        )
                    },
                )

            if resp.status_code == 200:
                return Response(resp.json(), status=status.HTTP_200_OK)

            try:
                detail = resp.json().get("detail", resp.text)
            except Exception:
                detail = resp.text

            return Response({"error": detail}, status=resp.status_code)

        except httpx.TimeoutException:
            return Response(
                {"error": "AI extraction timed out. The model may still be loading — please try again shortly."},
                status=status.HTTP_504_GATEWAY_TIMEOUT,
            )
        except httpx.ConnectError:
            return Response(
                {"error": "Cannot reach the agents service. Ensure it is running."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class EventIngestHealthView(APIView):
    """
    GET /api/events/ingest/health/
    Check that Ollama + llama3.2 are available before the planner uploads a file.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            with httpx.Client(timeout=10) as client:
                resp = client.get(_INGEST_HEALTH_ENDPOINT)
            return Response(resp.json(), status=resp.status_code)
        except Exception as exc:
            return Response(
                {"error": f"Agents service unavailable: {exc}"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

