"""Pharmacy domain: inventory + prescription queue + point-of-sale billing.

Field names mirror the frontend InventoryItem type (low_stock_threshold ->
lowStockThreshold via the camelCase renderer).
"""
from decimal import Decimal

from django.conf import settings
from django.db import models


class Pharmacy(models.Model):
    name = models.CharField(max_length=150)
    city = models.CharField(max_length=120)
    pincode = models.CharField(max_length=10, blank=True)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name="pharmacy_profile")

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "pharmacies"

    def __str__(self):
        return f"{self.name} ({self.city})"


class InventoryItem(models.Model):
    name = models.CharField(max_length=150)
    brand = models.CharField(max_length=120, blank=True)
    category = models.CharField(max_length=120, blank=True)
    quantity = models.PositiveIntegerField(default=0)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    low_stock_threshold = models.PositiveIntegerField(default=0)
    # Flat GST-exclusive tax rate (§11.1 / §23.2). Snapshotted onto each SaleItem.
    gst_percent = models.DecimalField(
        max_digits=4, decimal_places=2, default=Decimal("12.00"))
    created_at = models.DateTimeField(auto_now_add=True)
    pharmacy = models.ForeignKey(
        Pharmacy, on_delete=models.CASCADE, related_name="inventory",
        null=True, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.brand})"

    @property
    def is_low_stock(self) -> bool:
        """True when on-hand quantity is at or below the reorder threshold."""
        return self.quantity <= self.low_stock_threshold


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
    # Which pharmacy this prescription is queued at (scopes the fill-via-sale
    # flow to the caller's own pharmacy — §11.1 / §23.3).
    pharmacy = models.ForeignKey(
        Pharmacy, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="prescriptions")
    doctor_name = models.CharField(max_length=150, blank=True)
    medication = models.CharField(max_length=200)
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


class PaymentMode(models.TextChoices):
    CASH = "cash", "Cash"
    UPI = "upi", "UPI"
    CARD = "card", "Card"


class Sale(models.Model):
    """An immutable point-of-sale bill (§11.1 / §23.2).

    Bills are history: ``pharmacy``/``created_by`` are PROTECT so a bill can
    never be cascade-deleted, ``prescription`` is SET_NULL so detaching a
    prescription keeps the bill. The bill number is allocated under the
    pharmacy-row lock in ``services.create_sale`` (unique=True is the DB
    backstop against any drift).
    """

    pharmacy = models.ForeignKey(
        Pharmacy, on_delete=models.PROTECT, related_name="sales")
    bill_number = models.CharField(max_length=32, unique=True)  # INV-{pid}-{seq:05d}
    prescription = models.ForeignKey(
        Prescription, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="sales")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
        related_name="sales_created")
    customer_name = models.CharField(max_length=150, blank=True)
    customer_phone = models.CharField(max_length=10, blank=True)
    payment_mode = models.CharField(
        max_length=10, choices=PaymentMode.choices, default=PaymentMode.CASH)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    tax_total = models.DecimalField(max_digits=12, decimal_places=2)
    discount = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00"))
    grand_total = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.bill_number} ({self.grand_total})"


class SaleItem(models.Model):
    """A single billed line. Name/price/GST are snapshotted so a bill survives
    an inventory item rename, reprice, or (PROTECT-guarded) delete attempt."""

    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    inventory_item = models.ForeignKey(
        InventoryItem, on_delete=models.PROTECT, related_name="sale_items")
    item_name = models.CharField(max_length=150)  # snapshot
    qty = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)  # snapshot
    gst_percent = models.DecimalField(max_digits=4, decimal_places=2)  # snapshot
    line_total = models.DecimalField(max_digits=12, decimal_places=2)  # server-computed

    def __str__(self):
        return f"{self.item_name} x{self.qty} ({self.line_total})"
