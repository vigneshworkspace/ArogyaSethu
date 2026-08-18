import decimal

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("pharmacy", "0002_pharmacy_inventoryitem_pharmacy"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="inventoryitem",
            name="gst_percent",
            field=models.DecimalField(decimal_places=2, default=decimal.Decimal("12.00"), max_digits=4),
        ),
        migrations.AddField(
            model_name="prescription",
            name="pharmacy",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="prescriptions", to="pharmacy.pharmacy"),
        ),
        migrations.CreateModel(
            name="Sale",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("bill_number", models.CharField(max_length=32, unique=True)),
                ("customer_name", models.CharField(blank=True, max_length=150)),
                ("customer_phone", models.CharField(blank=True, max_length=10)),
                ("payment_mode", models.CharField(choices=[("cash", "Cash"), ("upi", "UPI"), ("card", "Card")], default="cash", max_length=10)),
                ("subtotal", models.DecimalField(decimal_places=2, max_digits=12)),
                ("tax_total", models.DecimalField(decimal_places=2, max_digits=12)),
                ("discount", models.DecimalField(decimal_places=2, default=decimal.Decimal("0.00"), max_digits=12)),
                ("grand_total", models.DecimalField(decimal_places=2, max_digits=12)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="sales_created", to=settings.AUTH_USER_MODEL)),
                ("pharmacy", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="sales", to="pharmacy.pharmacy")),
                ("prescription", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="sales", to="pharmacy.prescription")),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="SaleItem",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("item_name", models.CharField(max_length=150)),
                ("qty", models.PositiveIntegerField()),
                ("unit_price", models.DecimalField(decimal_places=2, max_digits=10)),
                ("gst_percent", models.DecimalField(decimal_places=2, max_digits=4)),
                ("line_total", models.DecimalField(decimal_places=2, max_digits=12)),
                ("inventory_item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="sale_items", to="pharmacy.inventoryitem")),
                ("sale", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="pharmacy.sale")),
            ],
            options={},
        ),
    ]
