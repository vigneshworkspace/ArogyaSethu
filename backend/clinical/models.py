"""Clinical domain models.

Field names mirror the frontend contract in types.ts. Models stay snake_case;
the global camelCase renderer translates e.g. hospital_name -> hospitalName,
patient_name -> patientName on the wire.
"""
from django.conf import settings
from django.db import models

from core.models import VerifiableProvider


class Patient(models.Model):
    """A patient directory record. Optionally linked to a login account."""

    # One-to-one to the auth user so a logged-in patient maps to their record.
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="patient_profile",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=150)
    mrn = models.CharField("medical record number", max_length=50, unique=True)
    age = models.PositiveIntegerField()
    gender = models.CharField(max_length=20)
    location = models.CharField(max_length=255, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.mrn})"


class DoctorStatus(models.TextChoices):
    # Mirrors the frontend DoctorStatus enum string values.
    FREE = "free", "Free"
    BUSY = "busy", "Busy"
    UNAVAILABLE = "unavailable", "Unavailable"


class Doctor(VerifiableProvider):
    """A searchable doctor directory entry. Optionally linked to a login account.

    Inherits the verification fields (verification_status, credential_*, review
    audit trail) from core.VerifiableProvider.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="doctor_profile",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=150)
    speciality = models.CharField(max_length=120)
    # camelCases to hospitalName for the frontend Doctor type.
    hospital_name = models.CharField(max_length=200)
    city = models.CharField(max_length=120)
    # Credential context surfaced during verification.
    qualification = models.CharField(max_length=200, blank=True)
    registration_council = models.CharField(max_length=120, blank=True)
    # Clinic coordinates for the map / "near me" search. Null = not geocoded.
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=DoctorStatus.choices,
        default=DoctorStatus.FREE,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} — {self.speciality} ({self.city})"


class PainReport(models.Model):
    """Patient-reported pain from the 3D body locator.

    Stores ONLY the compact coordinate payload — a list of
    {region, level, levelLabel, x, y, z} points — never the 3D model itself
    (the GLB stays a static frontend asset).
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="pain_reports",
    )
    # Denormalized display name so the doctor list needs no join.
    patient_name = models.CharField(max_length=150, blank=True)
    points = models.JSONField(default=list)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"PainReport({self.patient_name}, {len(self.points)} points)"


class ConsultationStatus(models.TextChoices):
    # Mirrors the frontend ConsultationStatus enum string values.
    COMPLETED = "completed", "Completed"
    PLANNED = "planned", "Planned"
    IN_PROGRESS = "in-progress", "In progress"


class Consultation(models.Model):
    """A scheduled or completed consultation between a patient and a doctor."""

    title = models.CharField(max_length=200)
    # patient_name kept denormalized to match the frontend Consultation type.
    patient_name = models.CharField(max_length=150)
    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name="consultations",
        null=True,
        blank=True,
    )
    # The frontend `doctor` field is a plain display name string; we also keep
    # an optional FK to the Doctor directory for richer RBAC/queries.
    doctor = models.CharField(max_length=150)
    doctor_ref = models.ForeignKey(
        Doctor,
        on_delete=models.SET_NULL,
        related_name="consultations",
        null=True,
        blank=True,
    )
    date = models.CharField(max_length=60)  # free-form display date (e.g. "July 20, 2024")
    time = models.CharField(max_length=40)  # free-form display time (e.g. "10:00 AM")
    room = models.CharField(max_length=80, blank=True)
    status = models.CharField(
        max_length=20,
        choices=ConsultationStatus.choices,
        default=ConsultationStatus.PLANNED,
    )
    complaint = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.title} — {self.patient_name}"


# ---------------------------------------------------------------------------
# Health Records (new entities the Health Records screen needs)
# ---------------------------------------------------------------------------
class HealthRecord(models.Model):
    """A visit / encounter entry in a patient's history."""

    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name="health_records",
    )
    visit_date = models.DateField()
    visit_type = models.CharField(max_length=120, blank=True)  # e.g. "Follow-up"
    provider = models.CharField(max_length=150, blank=True)  # doctor / clinic name
    diagnosis = models.CharField(max_length=255, blank=True)
    summary = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-visit_date"]

    def __str__(self):
        return f"Visit {self.visit_date} — {self.patient.name}"


class Medication(models.Model):
    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name="medications",
    )
    name = models.CharField(max_length=150)
    dosage = models.CharField(max_length=120, blank=True)
    frequency = models.CharField(max_length=120, blank=True)
    prescribed_by = models.CharField(max_length=150, blank=True)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} ({self.dosage})"


class AllergySeverity(models.TextChoices):
    MILD = "mild", "Mild"
    MODERATE = "moderate", "Moderate"
    SEVERE = "severe", "Severe"


class Allergy(models.Model):
    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name="allergies",
    )
    allergen = models.CharField(max_length=150)
    reaction = models.CharField(max_length=255, blank=True)
    severity = models.CharField(
        max_length=20,
        choices=AllergySeverity.choices,
        default=AllergySeverity.MILD,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["allergen"]
        verbose_name_plural = "allergies"

    def __str__(self):
        return f"{self.allergen} ({self.severity})"


class LabResult(models.Model):
    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name="lab_results",
    )
    test_name = models.CharField(max_length=150)
    value = models.CharField(max_length=120, blank=True)
    unit = models.CharField(max_length=40, blank=True)
    reference_range = models.CharField(max_length=120, blank=True)
    result_date = models.DateField()
    abnormal = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-result_date"]

    def __str__(self):
        return f"{self.test_name}: {self.value}{self.unit}"
