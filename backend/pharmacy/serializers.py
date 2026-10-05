from decimal import Decimal

from django.db import transaction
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
            "low_stock_threshold",
            "is_low_stock",
        ]


class SaleItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleItem
        fields = ["id", "inventory_item", "name", "quantity", "unit_price", "line_total"]
        read_only_fields = ["name", "unit_price", "line_total"]
        extra_kwargs = {"inventory_item": {"required": True, "allow_null": False}}


class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True)

    class Meta:
        model = Sale
        fields = ["id", "customer_name", "items", "subtotal", "gst_percent", "total", "created_at"]
        read_only_fields = ["subtotal", "total", "created_at"]

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("A sale needs at least one item.")
        return items

    def create(self, validated_data):
        """Price the bill server-side and decrement stock atomically."""
        items_data = validated_data.pop("items")
        request = self.context.get("request")
        with transaction.atomic():
            subtotal = Decimal("0")
            lines = []
            for line in items_data:
                item = InventoryItem.objects.select_for_update().get(pk=line["inventory_item"].pk)
                qty = max(1, int(line.get("quantity") or 1))
                if item.quantity < qty:
                    raise serializers.ValidationError(
                        {"detail": f"Insufficient stock for {item.name} ({item.quantity} left)."}
                    )
                item.quantity -= qty
                item.save(update_fields=["quantity"])
                line_total = item.price * qty
                subtotal += line_total
                lines.append((item, qty, line_total))

            gst_percent = validated_data.get("gst_percent") or Decimal("0")
            total = subtotal + (subtotal * gst_percent / Decimal("100"))
            sale = Sale.objects.create(
                customer_name=validated_data.get("customer_name", ""),
                created_by=getattr(request, "user", None),
                subtotal=subtotal,
                gst_percent=gst_percent,
                total=total.quantize(Decimal("0.01")),
            )
            SaleItem.objects.bulk_create(
                SaleItem(
                    sale=sale,
                    inventory_item=item,
                    name=item.name,
                    quantity=qty,
                    unit_price=item.price,
                    line_total=line_total,
                )
                for item, qty, line_total in lines
            )
        return sale


class PrescriptionSerializer(serializers.ModelSerializer):
    # Live stock context for the linked item (null when free-text medication).
    stock_quantity = serializers.IntegerField(source="inventory_item.quantity", read_only=True, default=None)
    stock_is_low = serializers.BooleanField(source="inventory_item.is_low_stock", read_only=True, default=None)

    class Meta:
        model = Prescription
        fields = [
            "id",
            "patient_name",
            "patient_id",
            "doctor_name",
            "medication",
            "inventory_item",
            "stock_quantity",
            "stock_is_low",
            "dosage",
            "quantity",
            "instructions",
            "status",
            "created_at",
        ]
        read_only_fields = ["created_at"]
        extra_kwargs = {"inventory_item": {"required": False, "allow_null": True}}
