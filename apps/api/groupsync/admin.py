from django.contrib import admin

from .models import Booking, Event, Guest, Package, TBOHotelCache


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ["name", "venue_name", "start_date", "end_date", "status", "created_by", "created_at"]
    list_filter = ["status", "created_at"]
    search_fields = ["name", "venue_name", "tbo_hotel_code"]
    readonly_fields = ["private_link", "created_at", "updated_at"]


@admin.register(Package)
class PackageAdmin(admin.ModelAdmin):
    list_display = ["name", "event", "selling_price", "max_rooms", "booked_rooms", "is_refundable"]
    list_filter = ["is_refundable", "event"]
    search_fields = ["name", "event__name"]


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = [
        "tbo_confirmation_number", "event", "package", "guest_email",
        "num_rooms", "total_fare", "booking_status", "created_at",
    ]
    list_filter = ["booking_status", "payment_status", "created_at"]
    search_fields = ["guest_email", "tbo_confirmation_number", "guest_phone"]
    readonly_fields = ["tbo_client_reference_id", "tbo_booking_reference_id", "created_at"]


@admin.register(Guest)
class GuestAdmin(admin.ModelAdmin):
    list_display = ["name", "email", "event", "has_booked", "invited_at"]
    list_filter = ["has_booked", "event"]
    search_fields = ["name", "email"]


@admin.register(TBOHotelCache)
class TBOHotelCacheAdmin(admin.ModelAdmin):
    list_display = ["hotel_code", "hotel_name", "city_name", "rating", "last_fetched_at"]
    search_fields = ["hotel_code", "hotel_name", "city_name"]
