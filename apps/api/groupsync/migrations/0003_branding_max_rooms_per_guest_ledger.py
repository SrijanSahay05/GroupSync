import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("groupsync", "0002_add_pax_limits_to_package"),
    ]

    operations = [
        # Branding fields on Event
        migrations.AddField(
            model_name="event",
            name="primary_color",
            field=models.CharField(
                default="#6d28d9",
                help_text="Hex color for guest microsite branding",
                max_length=7,
            ),
        ),
        migrations.AddField(
            model_name="event",
            name="secondary_color",
            field=models.CharField(
                default="#4c1d95",
                help_text="Hex secondary color",
                max_length=7,
            ),
        ),
        # Per-guest room limit on Package
        migrations.AddField(
            model_name="package",
            name="max_rooms_per_guest",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Max rooms a single guest can book (0 = unlimited)",
            ),
        ),
        # InventoryLedger table
        migrations.CreateModel(
            name="InventoryLedger",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "package",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="ledger_entries",
                        to="groupsync.package",
                    ),
                ),
                (
                    "booking",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="ledger_entries",
                        to="groupsync.booking",
                    ),
                ),
                (
                    "action",
                    models.CharField(
                        choices=[("book", "Book"), ("cancel", "Cancel")],
                        max_length=10,
                    ),
                ),
                ("rooms_delta", models.IntegerField()),
                ("note", models.TextField(blank=True)),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
    ]
