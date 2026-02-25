import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="TBOHotelCache",
            fields=[
                ("hotel_code", models.CharField(max_length=50, primary_key=True, serialize=False)),
                ("hotel_name", models.CharField(blank=True, max_length=255)),
                ("city_name", models.CharField(blank=True, max_length=100)),
                ("rating", models.CharField(blank=True, max_length=20)),
                ("address", models.TextField(blank=True)),
                ("map_lat", models.CharField(blank=True, max_length=20)),
                ("map_lng", models.CharField(blank=True, max_length=20)),
                ("images", models.JSONField(default=list)),
                ("facilities", models.JSONField(default=list)),
                ("description", models.TextField(blank=True)),
                ("raw_data", models.JSONField(default=dict)),
                ("last_fetched_at", models.DateTimeField(auto_now=True)),
            ],
        ),
        migrations.CreateModel(
            name="Event",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=255)),
                ("venue_name", models.CharField(blank=True, max_length=255)),
                ("tbo_hotel_code", models.CharField(max_length=50)),
                ("tbo_city_code", models.CharField(max_length=50)),
                ("guest_nationality", models.CharField(default="IN", max_length=2)),
                ("start_date", models.DateField()),
                ("end_date", models.DateField()),
                ("validity_date", models.DateTimeField(help_text="Private link expiry datetime")),
                ("private_link", models.SlugField(default=uuid.uuid4, max_length=64, unique=True)),
                ("status", models.CharField(choices=[("draft", "Draft"), ("live", "Live"), ("expired", "Expired")], default="draft", max_length=10)),
                ("description", models.TextField(blank=True)),
                (
                    "created_by",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="events",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
                "abstract": False,
            },
        ),
        migrations.CreateModel(
            name="Package",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=255)),
                ("num_nights", models.PositiveIntegerField(default=1)),
                ("tbo_booking_code", models.TextField()),
                ("tbo_room_name", models.CharField(blank=True, max_length=255)),
                ("tbo_room_id", models.CharField(blank=True, max_length=100)),
                ("inclusion", models.TextField(blank=True)),
                ("meal_type", models.CharField(blank=True, max_length=50)),
                ("is_refundable", models.BooleanField(default=False)),
                ("base_price", models.DecimalField(decimal_places=2, max_digits=10)),
                ("total_tax", models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ("selling_price", models.DecimalField(decimal_places=2, max_digits=10)),
                ("recommended_selling_rate", models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ("supplements", models.JSONField(blank=True, default=list)),
                ("cancel_policies", models.JSONField(blank=True, default=list)),
                ("max_rooms", models.PositiveIntegerField(default=1)),
                ("booked_rooms", models.PositiveIntegerField(default=0)),
                (
                    "event",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="packages",
                        to="groupsync.event",
                    ),
                ),
            ],
            options={
                "ordering": ["selling_price"],
                "abstract": False,
            },
        ),
        migrations.CreateModel(
            name="Booking",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("tbo_confirmation_number", models.CharField(blank=True, max_length=100)),
                ("tbo_booking_reference_id", models.CharField(blank=True, max_length=100)),
                ("tbo_client_reference_id", models.CharField(blank=True, max_length=100, unique=True)),
                ("tbo_booking_status", models.CharField(blank=True, max_length=50)),
                ("voucher_status", models.BooleanField(default=False)),
                ("guest_details", models.JSONField(default=list)),
                ("guest_email", models.EmailField(max_length=254)),
                ("guest_phone", models.CharField(max_length=20)),
                ("num_rooms", models.PositiveIntegerField(default=1)),
                ("total_fare", models.DecimalField(decimal_places=2, max_digits=10)),
                ("payment_mode", models.CharField(choices=[("Limit", "Limit"), ("SavedCard", "Saved Card"), ("NewCard", "New Card")], default="Limit", max_length=20)),
                ("payment_status", models.CharField(choices=[("pending", "Pending"), ("paid", "Paid"), ("refunded", "Refunded")], default="pending", max_length=20)),
                ("booking_status", models.CharField(choices=[("confirmed", "Confirmed"), ("cancelled", "Cancelled"), ("cancel_pending", "Cancel Pending")], default="confirmed", max_length=20)),
                (
                    "event",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="bookings",
                        to="groupsync.event",
                    ),
                ),
                (
                    "package",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="bookings",
                        to="groupsync.package",
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
                "abstract": False,
            },
        ),
        migrations.CreateModel(
            name="Guest",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=255)),
                ("email", models.EmailField(max_length=254)),
                ("invited_at", models.DateTimeField(auto_now_add=True)),
                ("has_booked", models.BooleanField(default=False)),
                (
                    "event",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="guests",
                        to="groupsync.event",
                    ),
                ),
            ],
            options={
                "unique_together": {("event", "email")},
            },
        ),
    ]
