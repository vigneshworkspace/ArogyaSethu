"""Clinical serializers. snake_case model fields -> camelCase JSON globally.

Note: explicit `source=` is NOT needed for camelCasing — the global
djangorestframework-camel-case renderer handles snake->camel. We only declare
the fields; e.g. model field `hospital_name` is emitted as `hospitalName`.
"""
import json
import math

from rest_framework import serializers

from .models import (
    Allergy,
    Appointment,
    AvailabilitySlot,
    Consultation,
    Doctor,
    HealthRecord,
    LabResult,
    Medication,
    PainReport,
    Patient,
    TriageSession,
    XrayScreening,
)

# Row-bloat guard: a serialized transcript larger than this is rejected (§ Task 12).
MAX_TRANSCRIPT_BYTES = 100 * 1024


class PatientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Patient
        fields = ["id", "name", "mrn", "age", "gender", "location", "phone", "email"]


class DoctorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Doctor
        # hospital_name -> hospitalName on the wire (camelCase renderer).
        fields = ["id", "name", "speciality", "hospital_name", "city", "pincode", "rating", "status"]


def _iso_z(instant) -> str:
    """UTC ISO-8601 with a trailing ``Z`` (the app relies on the Z suffix)."""
    return instant.isoformat().replace("+00:00", "Z")


class AvailabilitySlotSerializer(serializers.ModelSerializer):
    starts_at = serializers.SerializerMethodField()
    ends_at = serializers.SerializerMethodField()

    class Meta:
        model = AvailabilitySlot
        # startTime/endTime/startsAt/endsAt on the wire (camelCase renderer).
        fields = ["id", "doctor", "date", "start_time", "end_time", "status", "starts_at", "ends_at"]

    def get_starts_at(self, obj) -> str:
        return _iso_z(obj.starts_at())

    def get_ends_at(self, obj) -> str:
        return _iso_z(obj.ends_at())


class DoctorMatchSerializer(DoctorSerializer):
    """Doctor payload for /doctors/match/ — adds ``nextFreeSlot`` from an
    attribute the view pre-attaches (no per-row query).

    ``userId`` (additive, Job 8): the doctor's auth-User pk, so the web SPA can
    ring the doctor's RTM identity for instant video calls (Doctor pk != User
    pk). Read-only, nullable for unlinked seed doctors. Documented for Job 4's
    owner to reconcile.
    """

    next_free_slot = serializers.SerializerMethodField()
    user_id = serializers.IntegerField(read_only=True)

    class Meta(DoctorSerializer.Meta):
        fields = DoctorSerializer.Meta.fields + ["next_free_slot", "user_id"]

    def get_next_free_slot(self, obj):
        slot = getattr(obj, "next_free_slot", None)
        if slot is None:
            return None
        return {
            "slotId": slot.id,
            "startsAt": _iso_z(slot.starts_at()),
            "endsAt": _iso_z(slot.ends_at()),
        }


class AppointmentSerializer(serializers.ModelSerializer):
    channel_name = serializers.ReadOnlyField()
    doctor = DoctorSerializer(read_only=True)
    slot = AvailabilitySlotSerializer(read_only=True)
    patient_name = serializers.CharField(source="patient_user.name", read_only=True)
    triage_summary = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = [
            "id",
            "kind",
            "status",
            "channel_name",
            "created_at",
            "doctor",
            "slot",
            "patient_name",
            "triage_summary",
        ]

    def get_triage_summary(self, obj):
        ts = obj.triage_session
        if ts is None:
            return None
        return {
            "sessionUuid": str(ts.session_uuid),
            "level": ts.level,
            "rationale": ts.rationale,
            "specialtyHint": ts.specialty_hint or None,
            "createdAt": _iso_z(ts.created_at),
        }


class AppointmentDetailSerializer(AppointmentSerializer):
    """Retrieve payload — adds the full triage transcript."""

    triage_transcript = serializers.SerializerMethodField()

    class Meta(AppointmentSerializer.Meta):
        fields = AppointmentSerializer.Meta.fields + ["triage_transcript"]

    def get_triage_transcript(self, obj):
        ts = obj.triage_session
        if ts is None:
            return None
        return ts.transcript


class CreateAppointmentSerializer(serializers.Serializer):
    # Incoming camelCase (doctorId/slotId/triageSessionUuid) is converted to
    # snake_case by the global camel-case parser — declare snake_case only.
    doctor_id = serializers.IntegerField()
    slot_id = serializers.IntegerField(required=False, allow_null=True)
    kind = serializers.ChoiceField(choices=["scheduled", "instant_video"])
    triage_session_uuid = serializers.UUIDField(required=False, allow_null=True)


class ConsultationSerializer(serializers.ModelSerializer):
    # Expose the FK id as patientId (frontend Consultation.patientId).
    patient_id = serializers.PrimaryKeyRelatedField(
        source="patient",
        queryset=Patient.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Consultation
        fields = [
            "id",
            "title",
            "patient_name",
            "patient_id",
            "doctor",
            "date",
            "time",
            "room",
            "status",
            "complaint",
            "notes",
        ]


class MedicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Medication
        fields = [
            "id",
            "patient",
            "name",
            "dosage",
            "frequency",
            "prescribed_by",
            "active",
        ]


class AllergySerializer(serializers.ModelSerializer):
    class Meta:
        model = Allergy
        fields = ["id", "patient", "allergen", "reaction", "severity"]


class LabResultSerializer(serializers.ModelSerializer):
    class Meta:
        model = LabResult
        fields = [
            "id",
            "patient",
            "test_name",
            "value",
            "unit",
            "reference_range",
            "result_date",
            "abnormal",
        ]


class HealthRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = HealthRecord
        fields = [
            "id",
            "patient",
            "visit_date",
            "visit_type",
            "provider",
            "diagnosis",
            "summary",
        ]


class TriageSessionSerializer(serializers.ModelSerializer):
    """§8.5 result <-> §11.1 row. snake_case fields surface as camelCase
    (sessionUuid/specialtyHint/layerUsed/redFlagHit/usedStub/llmMode/
    coughResult/createdAt) via the global camelCase renderer — no hand-mapping.

    The app sends JSON ``null`` for the nullable specialty/red-flag fields
    (§8.5); coerce those to '' so the CharField columns stay blank-not-null.
    """

    # Strip DRF's auto UniqueValidator so a re-POST of the same sessionUuid
    # reaches the view's update_or_create upsert (idempotent sync, §14) instead
    # of failing validation with 400. Uniqueness is still enforced by the DB
    # column + the view's cross-user 409 check.
    session_uuid = serializers.UUIDField(validators=[])

    # user is set server-side from the authenticated request, never accepted.
    specialty_hint = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, default=""
    )
    red_flag_hit = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, default=""
    )

    class Meta:
        model = TriageSession
        fields = [
            "id",
            "session_uuid",
            "level",
            "rationale",
            "specialty_hint",
            "layer_used",
            "red_flag_hit",
            "used_stub",
            "llm_mode",
            "transcript",
            "cough_result",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def to_internal_value(self, data):
        validated = super().to_internal_value(data)
        # JSON null -> '' for the blank-not-null CharFields.
        for key in ("specialty_hint", "red_flag_hit"):
            if validated.get(key) is None:
                validated[key] = ""
        return validated

    def validate_transcript(self, value):
        if len(json.dumps(value)) > MAX_TRANSCRIPT_BYTES:
            raise serializers.ValidationError("transcript exceeds 100 KB limit")
        return value


class XrayScreeningSerializer(serializers.ModelSerializer):
    """§9.2 X-ray result <-> XrayScreening row. snake_case fields surface as
    camelCase (modelVersion/isStub/createdAt) via the global camelCase renderer.

    ``doctor`` is set server-side from request.user (read-only, never accepted).
    ``patientId`` (camelCase in -> patient_id) optionally links a Patient row;
    the app sends JSON ``null`` when there is no linked patient. ``confidence``
    is optional — when omitted it is derived from the predicted label's entry in
    ``probabilities`` so callers that only send probabilities still persist a
    sensible score.
    """

    # camelCase patientId -> snake patient_id via the global parser.
    patient_id = serializers.PrimaryKeyRelatedField(
        source="patient",
        queryset=Patient.objects.all(),
        required=False,
        allow_null=True,
    )
    confidence = serializers.FloatField(required=False)

    class Meta:
        model = XrayScreening
        fields = [
            "id",
            "doctor",
            "patient_id",
            "label",
            "confidence",
            "probabilities",
            "model_version",
            "is_stub",
            "metadata",
            "created_at",
        ]
        read_only_fields = ["id", "doctor", "created_at"]

    def validate_probabilities(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("probabilities must be an object")
        return value

    def validate(self, attrs):
        # Derive confidence from the predicted label's probability if omitted.
        if attrs.get("confidence") is None:
            probs = attrs.get("probabilities") or {}
            label = attrs.get("label")
            try:
                attrs["confidence"] = float(probs.get(label, 0.0))
            except (TypeError, ValueError):
                attrs["confidence"] = 0.0
        return attrs


# 3D pain-locator payload limits. ``points`` is a raw JSONField fed straight
# from an untrusted client, so it is a trust boundary: bounded length, and
# every entry structurally checked before it is stored.
MAX_PAIN_POINTS = 200
PAIN_LEVEL_MIN = 1
PAIN_LEVEL_MAX = 5


def _is_finite_number(value) -> bool:
    """True for a finite int/float. ``bool`` is an int subclass in Python and
    JSON allows the ``NaN``/``Infinity`` literals — both are rejected here so
    only real, renderable coordinates reach the column."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return math.isfinite(value)


class PainReportSerializer(serializers.ModelSerializer):
    """3D pain locator report <-> PainReport row. snake_case fields surface as
    camelCase (patientName/createdAt) via the global camelCase renderer.

    ``user`` / ``patient_name`` / ``created_at`` are derived server-side from
    the authenticated request and are never accepted from the client.

    The global camel-case parser recurses into nested JSON, so a point's
    ``levelLabel`` is stored as ``level_label`` and camelized back to
    ``levelLabel`` on the way out — the wire contract round-trips exactly.
    ``points`` is therefore validated on the *underscoreized* shape; only
    ``region``/``level``/``x``/``y``/``z`` are required, and any extra keys the
    app sends (``levelLabel``) ride along untouched.
    """

    # Declared explicitly so a report can never be filed without coordinates
    # (the model default=list would otherwise make it optional).
    points = serializers.JSONField()

    class Meta:
        model = PainReport
        fields = ["id", "patient_name", "points", "note", "created_at"]
        read_only_fields = ["id", "patient_name", "created_at"]

    def validate_points(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("points must be a list")
        if len(value) > MAX_PAIN_POINTS:
            raise serializers.ValidationError(
                f"points may not exceed {MAX_PAIN_POINTS} entries"
            )
        for index, point in enumerate(value):
            if not isinstance(point, dict):
                raise serializers.ValidationError(f"points[{index}] must be an object")
            region = point.get("region")
            if not isinstance(region, str) or not region.strip():
                raise serializers.ValidationError(
                    f"points[{index}].region must be a non-empty string"
                )
            level = point.get("level")
            if isinstance(level, bool) or not isinstance(level, int):
                raise serializers.ValidationError(
                    f"points[{index}].level must be an integer"
                )
            if not PAIN_LEVEL_MIN <= level <= PAIN_LEVEL_MAX:
                raise serializers.ValidationError(
                    f"points[{index}].level must be between "
                    f"{PAIN_LEVEL_MIN} and {PAIN_LEVEL_MAX}"
                )
            for axis in ("x", "y", "z"):
                if not _is_finite_number(point.get(axis)):
                    raise serializers.ValidationError(
                        f"points[{index}].{axis} must be a finite number"
                    )
        return value
