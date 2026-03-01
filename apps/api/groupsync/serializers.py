"""
GroupSync — Serializers
"""
from rest_framework import serializers

from .models import Booking, Event, Guest, Package, TBOHotelCache


# ── Event ────────────────────────────────────────────────────────────────────

class PackageSummarySerializer(serializers.ModelSerializer):
    available_rooms = serializers.ReadOnlyField()
    is_sold_out = serializers.ReadOnlyField()

    class Meta:
        model = Package
        fields = [
            "id", "name", "tbo_room_name", "meal_type", "is_refundable",
            "selling_price", "total_tax", "inclusion", "supplements",
            "cancel_policies", "max_rooms", "booked_rooms", "available_rooms",
            "is_sold_out", "num_nights",
            "max_adults", "max_children", "max_child_age",
            "max_rooms_per_guest",
        ]


class EventSerializer(serializers.ModelSerializer):
    packages = PackageSummarySerializer(many=True, read_only=True)
    created_by = serializers.HiddenField(default=serializers.CurrentUserDefault())
    is_expired = serializers.ReadOnlyField()

    class Meta:
        model = Event
        fields = [
            "id", "name", "venue_name", "tbo_hotel_code", "tbo_city_code",
            "guest_nationality", "start_date", "end_date", "validity_date",
            "private_link", "status", "description", "packages",
            "created_by", "is_expired", "created_at",
            "primary_color", "secondary_color",
        ]
        read_only_fields = ["private_link", "created_at"]

    def validate_guest_nationality(self, value):
        value = value.strip().upper()
        if len(value) != 2 or not value.isalpha():
            raise serializers.ValidationError(
                "Guest nationality must be a 2-letter ISO alpha-2 country code (e.g. IN, AE, GB)."
            )
        return value


class EventListSerializer(serializers.ModelSerializer):
    package_count = serializers.SerializerMethodField()
    booking_count = serializers.SerializerMethodField()
    is_expired = serializers.ReadOnlyField()

    class Meta:
        model = Event
        fields = [
            "id", "name", "venue_name", "start_date", "end_date",
            "validity_date", "private_link", "status", "is_expired",
            "package_count", "booking_count", "created_at",
        ]

    def get_package_count(self, obj):
        return obj.packages.count()

    def get_booking_count(self, obj):
        return obj.bookings.filter(booking_status=Booking.BookingStatus.CONFIRMED).count()


# ── Package ──────────────────────────────────────────────────────────────────

class PackageSerializer(serializers.ModelSerializer):
    available_rooms = serializers.ReadOnlyField()
    is_sold_out = serializers.ReadOnlyField()

    class Meta:
        model = Package
        fields = [
            "id", "event", "name", "num_nights", "tbo_booking_code",
            "tbo_room_name", "tbo_room_id", "inclusion", "meal_type",
            "is_refundable", "base_price", "total_tax", "selling_price",
            "recommended_selling_rate", "supplements", "cancel_policies",
            "max_rooms", "booked_rooms", "available_rooms", "is_sold_out",
            "max_adults", "max_children", "max_child_age",
            "max_rooms_per_guest",
        ]
        read_only_fields = ["booked_rooms"]

    def validate_selling_price(self, value):
        recommended = self.initial_data.get("recommended_selling_rate", 0)
        if float(value) < float(recommended):
            raise serializers.ValidationError(
                "Selling price cannot be below the recommended selling rate."
            )
        return value


# ── Booking ──────────────────────────────────────────────────────────────────

class BookingSerializer(serializers.ModelSerializer):
    package_name = serializers.CharField(source="package.name", read_only=True)
    event_name = serializers.CharField(source="event.name", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id", "event", "package", "package_name", "event_name",
            "tbo_confirmation_number", "tbo_booking_reference_id",
            "tbo_client_reference_id", "tbo_booking_status", "voucher_status",
            "guest_details", "guest_email", "guest_phone", "num_rooms",
            "total_fare", "payment_mode", "payment_status", "booking_status",
            "created_at",
        ]
        read_only_fields = [
            "tbo_confirmation_number", "tbo_booking_reference_id",
            "tbo_client_reference_id", "tbo_booking_status", "payment_status",
            "booking_status",
        ]


class GuestBookingCreateSerializer(serializers.Serializer):
    """Used by guests to submit a booking."""
    package_id = serializers.UUIDField()
    guest_email = serializers.EmailField()
    guest_phone = serializers.CharField(max_length=20)
    num_rooms = serializers.IntegerField(min_value=1, max_value=10)
    guest_details = serializers.ListField(
        child=serializers.DictField(),
        min_length=1,
    )
    # guest_details items: [{Title, FirstName, LastName, Type, CustomerNames: [...]}]

    def validate_guest_details(self, value):
        for room in value:
            names = room.get("CustomerNames", [])
            if not names:
                raise serializers.ValidationError("Each room must have at least one guest name.")
            for guest in names:
                for field in ("Title", "FirstName", "LastName", "Type"):
                    if not guest.get(field):
                        raise serializers.ValidationError(f"Guest name missing field: {field}")
        return value


# ── Guest ────────────────────────────────────────────────────────────────────

class GuestSerializer(serializers.ModelSerializer):
    class Meta:
        model = Guest
        fields = ["id", "name", "email", "invited_at", "has_booked"]


# ── TBO Hotel Cache ──────────────────────────────────────────────────────────

class TBOHotelCacheSerializer(serializers.ModelSerializer):
    class Meta:
        model = TBOHotelCache
        fields = "__all__"


# ── TBO Proxy Request Serializers ────────────────────────────────────────────

class TBOSearchRequestSerializer(serializers.Serializer):
    check_in = serializers.DateField()
    check_out = serializers.DateField()
    hotel_codes = serializers.CharField()  # comma-separated
    guest_nationality = serializers.CharField(max_length=2)
    pax_rooms = serializers.ListField(child=serializers.DictField(), min_length=1)
    filters = serializers.DictField(required=False, default=dict)


class TBOCityListRequestSerializer(serializers.Serializer):
    country_code = serializers.CharField(max_length=10)


class TBOHotelListRequestSerializer(serializers.Serializer):
    city_code = serializers.CharField(max_length=20)
    is_detailed = serializers.BooleanField(default=True)


class TBOHotelDetailsRequestSerializer(serializers.Serializer):
    hotel_code = serializers.CharField(max_length=50)


class TBOPreBookRequestSerializer(serializers.Serializer):
    booking_code = serializers.CharField()
    payment_mode = serializers.CharField(default="Limit")


# ── Dashboard ────────────────────────────────────────────────────────────────

class DashboardBookingSerializer(serializers.ModelSerializer):
    package_name = serializers.CharField(source="package.name", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id", "package_name", "guest_email", "guest_phone",
            "num_rooms", "total_fare", "tbo_confirmation_number",
            "booking_status", "payment_status", "created_at",
        ]
