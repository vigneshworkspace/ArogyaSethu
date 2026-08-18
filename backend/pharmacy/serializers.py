import re
from decimal import Decimal

from rest_framework import serializers

from .models import InventoryItem, Prescription, Sale, SaleItem


class InventoryItemSerializer(serializers.ModelSerializer):
    # Read-only computed flag — emitted as isLowStock (camelCase).
    is_low_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = InventoryItem
        fields = [
            "id",
            "name",
            "brand",
            "category",
            "quantity",
            "price",
            "gst_percent",
            "low_stock_threshold",
            "is_low_stock",
        ]


class PrescriptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Prescription
        fields = [
            "id",
            "patient_name",
            "patient_id",
            "doctor_name",
            "medication",
            "dosage",
            "quantity",
            "instructions",
            "status",
            "created_at",
        ]
        read_only_fields = ["created_at"]


# ---------------------------------------------------------------------------
# Point-of-sale billing (§11.2 / §23.3)
# ---------------------------------------------------------------------------
class SaleItemSerializer(serializers.ModelSerializer):
    """A billed line, read-only. Decimals render as strings (DRF default)."""

    class Meta:
        model = SaleItem
        fields = [
            "id",
            "inventory_item",
            "item_name",
            "qty",
            "unit_price",
            "gst_percent",
            "line_total",
        ]
        read_only_fields = fields


class SaleSerializer(serializers.ModelSerializer):
    """The printable bill representation, read-only. DRF renders every Decimal
    as a STRING (e.g. ``"grandTotal": "112.00"``) — do NOT change that."""

    pharmacy_name = serializers.CharField(source="pharmacy.name", read_only=True)
    items = SaleItemSerializer(many=True, read_only=True)

    class Meta:
        model = Sale
        fields = [
            "id",
            "bill_number",
            "pharmacy",
            "pharmacy_name",
            "prescription",
            "customer_name",
            "customer_phone",
            "payment_mode",
            "subtotal",
            "tax_total",
            "discount",
            "grand_total",
            "created_at",
            "items",
        ]
        read_only_fields = fields


class SaleLineSerializer(serializers.Serializer):
    inventory_item_id = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1)  # blocks 0 and negatives (clean 400)


class SaleCreateSerializer(serializers.Serializer):
    """Input contract of §23.3. Incoming camelCase (inventoryItemId,
    customerPhone, prescriptionId) is underscoreized by the global parser."""

    items = SaleLineSerializer(many=True, allow_empty=False)  # empty cart → 400
    customer_name = serializers.CharField(
        max_length=150, required=False, allow_blank=True, default=""
    )
    customer_phone = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    payment_mode = serializers.ChoiceField(
        choices=["cash", "upi", "card"], default="cash"
    )
    discount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0"),
        required=False,
        default=Decimal("0"),
    )
    prescription_id = serializers.IntegerField(
        required=False, allow_null=True, default=None
    )

    def validate_customer_phone(self, value):
        # Optional; if present must be exactly 10 digits (§23.3).
        if value and not re.fullmatch(r"\d{10}", value):
            raise serializers.ValidationError("phone must be 10 digits")
        return value
