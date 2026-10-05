"""Pharmacy domain: inventory + prescription queue.

Field names mirror the frontend InventoryItem type (low_stock_threshold ->
lowStockThreshold via the camelCase renderer).
"""
from django.conf import settings
from django.db import models

from core.models import VerifiableProvider


class Pharmacy(VerifiableProvider):
    """A pharmacy provider account, subject to admin verification.

    Inherits verification fields from core.VerifiableProvider. (Linking
    InventoryItem/Prescription to a Pharmacy FK is intentionally out of scope
    for the verification spec.)
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="pharmacy_profile",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=200)
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=120, blank=True)
    pincode = models.CharField(max_length=12, blank=True)
    phone = models.CharField(max_length=30, blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "pharmacies"

    def __str__(self):
        return self.name


class InventoryItem(models.Model):
    name = models.CharField(max_length=150)
    brand = models.CharField(max_length=120, blank=True)
    category = models.CharField(max_length=120, blank=True)
    quantity = models.PositiveIntegerField(default=0)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    low_stock_threshold = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.brand})"

    @property
    def is_low_stock(self) -> bool:
        """True when on-hand quantity is at or below the reorder threshold."""
        return self.quantity <= self.low_stock_threshold


class Sale(models.Model):
    """A pharmacy point-of-sale bill. Creating a sale atomically decrements
    the stock of every line's inventory item (see SaleSerializer.create)."""

    customer_name = models.CharField(max_length=150, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="sales",
        null=True,
        blank=True,
    )
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=12)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Sale #{self.pk} — ₹{self.total}"


class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.SET_NULL,
        related_name="sale_items",
        null=True,
        blank=True,
    )
    # Denormalized so the receipt survives later inventory edits/deletes.
    name = models.CharField(max_length=150)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    def __str__(self):
        return f"{self.name} × {self.quantity}"


class PrescriptionStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    FILLED = "filled", "Filled"
    REJECTED = "rejected", "Rejected"


class Prescription(models.Model):
    """A prescription entering the pharmacy queue."""

    patient_name = models.CharField(max_length=150)
    # Optional linkage to a clinical patient record (kept loose to avoid a hard
    # cross-app dependency for the demo).
    patient_id = models.CharField(max_length=64, blank=True)
    doctor_name = models.CharField(max_length=150, blank=True)
    medication = models.CharField(max_length=200)
    # Optional link to stock: set when the doctor prescribed from the live
    # inventory picker. Filling then decrements this item's quantity.
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.SET_NULL,
        related_name="prescriptions",
        null=True,
        blank=True,
    )
    dosage = models.CharField(max_length=120, blank=True)
    quantity = models.PositiveIntegerField(default=1)
    instructions = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=PrescriptionStatus.choices,
        default=PrescriptionStatus.PENDING,
    )
    filled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="filled_prescriptions",
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]  # FIFO queue

    def __str__(self):
        return f"{self.medication} for {self.patient_name} ({self.status})"
