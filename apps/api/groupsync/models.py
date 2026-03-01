"""
GroupSync — Core Data Models
Event, Package, Booking, Guest, TBOHotelCache
"""
import uuid

from django.contrib.auth import get_user_model
from django.db import models

from core.models import TimeStampedModel

User = get_user_model()


class Event(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        LIVE = "live", "Live"
        EXPIRED = "expired", "Expired"

    name = models.CharField(max_length=255)
    venue_name = models.CharField(max_length=255, blank=True)
    tbo_hotel_code = models.CharField(max_length=50)
    tbo_city_code = models.CharField(max_length=50)
    guest_nationality = models.CharField(max_length=2, default="IN")  # ISO alpha-2
    start_date = models.DateField()
    end_date = models.DateField()
    validity_date = models.DateTimeField(help_text="Private link expiry datetime")
    private_link = models.SlugField(unique=True, default=uuid.uuid4, max_length=64)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name="events")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    description = models.TextField(blank=True)
    primary_color = models.CharField(max_length=7, default="#6d28d9", help_text="Hex color for guest microsite branding")
    secondary_color = models.CharField(max_length=7, default="#4c1d95", help_text="Hex secondary color")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name

    @property
    def is_expired(self):
        from django.utils import timezone
        return self.validity_date < timezone.now() or self.status == self.Status.EXPIRED


class Package(TimeStampedModel):
    class MealType(models.TextChoices):
        ALL = "All_Inclusive_All_Meal", "All Inclusive"
        FULL_BOARD = "Full_Board", "Full Board"
        HALF_BOARD = "Half_Board", "Half Board"
        ROOM_ONLY = "Room_Only", "Room Only"
        BREAKFAST = "BreakFast", "Breakfast"
        LUNCH = "Lunch", "Lunch"
        DINNER = "Dinner", "Dinner"

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="packages")
    name = models.CharField(max_length=255)
    num_nights = models.PositiveIntegerField(default=1)

    # TBO-specific fields
    tbo_booking_code = models.TextField()  # BookingCode from TBO Search
    tbo_room_name = models.CharField(max_length=255, blank=True)
    tbo_room_id = models.CharField(max_length=100, blank=True)
    inclusion = models.TextField(blank=True)
    meal_type = models.CharField(max_length=50, blank=True)
    is_refundable = models.BooleanField(default=False)

    # Pricing
    base_price = models.DecimalField(max_digits=10, decimal_places=2)  # TBO TotalFare
    total_tax = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    selling_price = models.DecimalField(max_digits=10, decimal_places=2)
    recommended_selling_rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    # TBO JSON fields
    supplements = models.JSONField(default=list, blank=True)
    cancel_policies = models.JSONField(default=list, blank=True)

    # Inventory
    max_rooms = models.PositiveIntegerField(default=1)
    max_rooms_per_guest = models.PositiveSmallIntegerField(
        default=0,
        help_text="Max rooms a single guest can book (0 = unlimited)"
    )
    max_adults = models.PositiveSmallIntegerField(default=2, help_text="Max adults per room (from TBO)")
    max_children = models.PositiveSmallIntegerField(default=2, help_text="Max children per room (from TBO)")
    max_child_age = models.PositiveSmallIntegerField(default=12, help_text="Max age for a child guest (from TBO)")
    booked_rooms = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["selling_price"]

    def __str__(self):
        return f"{self.event.name} — {self.name}"

    @property
    def available_rooms(self):
        return max(0, self.max_rooms - self.booked_rooms)

    @property
    def is_sold_out(self):
        return self.booked_rooms >= self.max_rooms


class Booking(TimeStampedModel):
    class PaymentMode(models.TextChoices):
        LIMIT = "Limit", "Limit"
        SAVED_CARD = "SavedCard", "Saved Card"
        NEW_CARD = "NewCard", "New Card"

    class PaymentStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        REFUNDED = "refunded", "Refunded"

    class BookingStatus(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"
        CANCEL_PENDING = "cancel_pending", "Cancel Pending"

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="bookings")
    package = models.ForeignKey(Package, on_delete=models.CASCADE, related_name="bookings")

    # TBO references
    tbo_confirmation_number = models.CharField(max_length=100, blank=True)
    tbo_booking_reference_id = models.CharField(max_length=100, blank=True)
    tbo_client_reference_id = models.CharField(max_length=100, blank=True, unique=True)
    tbo_booking_status = models.CharField(max_length=50, blank=True)
    voucher_status = models.BooleanField(default=False)

    # Guest details
    guest_details = models.JSONField(default=list)  # [{Title, FirstName, LastName, Type}]
    guest_email = models.EmailField()
    guest_phone = models.CharField(max_length=20)
    num_rooms = models.PositiveIntegerField(default=1)

    # Financials
    total_fare = models.DecimalField(max_digits=10, decimal_places=2)
    payment_mode = models.CharField(max_length=20, choices=PaymentMode.choices, default=PaymentMode.LIMIT)
    payment_status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    booking_status = models.CharField(max_length=20, choices=BookingStatus.choices, default=BookingStatus.CONFIRMED)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Booking {self.tbo_confirmation_number or self.id} — {self.guest_email}"


class Guest(TimeStampedModel):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="guests")
    name = models.CharField(max_length=255)
    email = models.EmailField()
    invited_at = models.DateTimeField(auto_now_add=True)
    has_booked = models.BooleanField(default=False)

    class Meta:
        unique_together = [["event", "email"]]

    def __str__(self):
        return f"{self.name} <{self.email}>"


class InventoryLedger(TimeStampedModel):
    class Action(models.TextChoices):
        BOOK = "book", "Book"
        CANCEL = "cancel", "Cancel"

    package = models.ForeignKey(Package, on_delete=models.CASCADE, related_name="ledger_entries")
    booking = models.ForeignKey(
        "Booking", on_delete=models.SET_NULL, null=True, blank=True, related_name="ledger_entries"
    )
    action = models.CharField(max_length=10, choices=Action.choices)
    rooms_delta = models.IntegerField()  # +N for booking, -N for cancellation
    note = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action} {self.rooms_delta:+d} rooms on package {self.package_id}"


class TBOHotelCache(models.Model):
    """Cache for TBO hotel metadata to avoid repeated API calls."""
    hotel_code = models.CharField(max_length=50, primary_key=True)
    hotel_name = models.CharField(max_length=255, blank=True)
    city_name = models.CharField(max_length=100, blank=True)
    rating = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    map_lat = models.CharField(max_length=20, blank=True)
    map_lng = models.CharField(max_length=20, blank=True)
    images = models.JSONField(default=list)
    facilities = models.JSONField(default=list)
    description = models.TextField(blank=True)
    raw_data = models.JSONField(default=dict)
    last_fetched_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.hotel_name} ({self.hotel_code})"
