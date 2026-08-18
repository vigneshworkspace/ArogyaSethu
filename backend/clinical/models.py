"""Clinical domain models.

Field names mirror the frontend contract in types.ts. Models stay snake_case;
the global camelCase renderer translates e.g. hospital_name -> hospitalName,
patient_name -> patientName on the wire.
"""
from datetime import datetime
from datetime import timezone as dt_timezone

from django.conf import settings
from django.db import models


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


class Doctor(models.Model):
    """A searchable doctor directory entry. Optionally linked to a login account."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="doctor_profile",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=150)
    speciality = models.CharField(max_length=120)
    # camelCases to hospitalName for the frontend Doctor type.
    hospital_name = models.CharField(max_length=200)
    city = models.CharField(max_length=120)
    pincode = models.CharField(max_length=10, blank=True)
    rating = models.DecimalField(max_digits=2, decimal_places=1, default=4.0)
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


class SlotStatus(models.TextChoices):
    FREE = "free", "Free"
    BOOKED = "booked", "Booked"


class AvailabilitySlot(models.Model):
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="slots")
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    status = models.CharField(max_length=10, choices=SlotStatus.choices, default=SlotStatus.FREE)

    class Meta:
        unique_together = ("doctor", "date", "start_time")
        ordering = ["date", "start_time"]

    def starts_at(self) -> datetime:
        """UTC-aware instant this slot begins (date + start_time as UTC)."""
        return datetime.combine(self.date, self.start_time, tzinfo=dt_timezone.utc)

    def ends_at(self) -> datetime:
        """UTC-aware instant this slot ends."""
        return datetime.combine(self.date, self.end_time, tzinfo=dt_timezone.utc)

    def __str__(self):
        return f"{self.doctor.name} {self.date} {self.start_time} ({self.status})"


class AppointmentKind(models.TextChoices):
    SCHEDULED = "scheduled", "Scheduled"
    INSTANT_VIDEO = "instant_video", "Instant video"


class AppointmentStatus(models.TextChoices):
    BOOKED = "booked", "Booked"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class Appointment(models.Model):
    """A booked (or instant) consultation between a patient and a doctor.

    ``slot`` is SET_NULL/OneToOne so cancelling detaches the slot (freeing it
    to be re-booked) while the historical appointment row survives. The Agora
    ``channel_name`` is derived deterministically from the pk.
    """

    patient_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="appointments",
    )
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="appointments")
    slot = models.OneToOneField(
        AvailabilitySlot,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="appointment",
    )
    triage_session = models.ForeignKey(
        "clinical.TriageSession",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="appointments",
    )
    kind = models.CharField(max_length=20, choices=AppointmentKind.choices)
    status = models.CharField(
        max_length=20, choices=AppointmentStatus.choices, default=AppointmentStatus.BOOKED
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def channel_name(self) -> str:
        """Deterministic Agora channel for this appointment (§11.2 / D9)."""
        return f"arogya-appt-{self.pk}"

    def __str__(self):
        return f"Appt {self.pk} — {self.doctor.name} ({self.status})"


class UrgencyLevel(models.TextChoices):
    # Mirrors the frontend/gateway UrgencyLevel union (§6).
    RED = "RED", "RED"
    YELLOW = "YELLOW", "YELLOW"
    GREEN = "GREEN", "GREEN"
    BLUE = "BLUE", "BLUE"


class TriageSession(models.Model):
    """A concluded triage session (§11.1). Persisted by the app after a
    conclusion; ``session_uuid`` is the client-generated idempotency key so
    offline-sync retries (§14) upsert rather than duplicate.

    (``Appointment.triage_session`` FK arrives in Job 4; nothing here blocks it.)
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="triage_sessions",
    )
    session_uuid = models.UUIDField(unique=True)  # idempotency key for sync
    level = models.CharField(max_length=6, choices=UrgencyLevel.choices)
    rationale = models.TextField()
    specialty_hint = models.CharField(max_length=64, blank=True)
    layer_used = models.CharField(max_length=16)  # L1|L2|L3|fallback
    red_flag_hit = models.CharField(max_length=64, blank=True)
    used_stub = models.BooleanField(default=False)
    llm_mode = models.CharField(max_length=32)  # gemini|medgemma-local|none
    transcript = models.JSONField(default=list)
    cough_result = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Triage {self.session_uuid} — {self.level}"


class XrayScreening(models.Model):
    """An on-device chest X-ray screening result saved to a patient record.

    On-device inference only (D5): the image bytes NEVER leave the device and
    are NEVER persisted here — only the classifier's metadata (predicted
    ``label`` + ``confidence`` + full ``probabilities`` + ``model_version``).
    ``metadata`` may hold non-image context such as the source filename.

    ``doctor`` is the authenticated clinician who ran the screening (set
    server-side from the request, never accepted from the client); ``patient``
    is an optional link to a directory record. snake_case fields surface as
    camelCase (modelVersion/isStub/createdAt) via the global camelCase renderer.
    """

    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="xray_screenings",
    )
    patient = models.ForeignKey(
        Patient,
        on_delete=models.SET_NULL,
        related_name="xray_screenings",
        null=True,
        blank=True,
    )
    label = models.CharField(max_length=120)
    confidence = models.FloatField(default=0.0)
    probabilities = models.JSONField(default=dict)
    model_version = models.CharField(max_length=64, blank=True)
    is_stub = models.BooleanField(default=False)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Xray {self.label} ({self.confidence:.2f}) — doctor {self.doctor_id}"


class PainReport(models.Model):
    """Patient-reported pain from the 3D body locator (app triage-pain screen).

    Stores ONLY the compact coordinate payload — a list of
    ``{region, levelLabel, level, x, y, z}`` points — never the 3D model
    itself (the GLB stays a static frontend asset) and never a rendered image.

    ``user`` is the authenticated patient who filed the report (stamped
    server-side from the request, never accepted from the client).
    ``patient_name`` is denormalized off that user so a doctor's list needs no
    join. snake_case fields surface as camelCase (patientName/createdAt) via
    the global camelCase renderer.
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
