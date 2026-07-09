"""Pharmacy domain: inventory + prescription queue.

Field names mirror the frontend InventoryItem type (low_stock_threshold ->
lowStockThreshold via the camelCase renderer).
"""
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
