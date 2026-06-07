from rest_framework import serializers

from .models import InventoryItem, Prescription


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
