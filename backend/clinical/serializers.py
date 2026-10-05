"""Clinical serializers. snake_case model fields -> camelCase JSON globally.

Note: explicit `source=` is NOT needed for camelCasing — the global
djangorestframework-camel-case renderer handles snake->camel. We only declare
the fields; e.g. model field `hospital_name` is emitted as `hospitalName`.
"""
from rest_framework import serializers

from .models import (
    Allergy,
    Consultation,
    Doctor,
    HealthRecord,
    LabResult,
    Medication,
    PainReport,
    Patient,
)


class PatientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Patient
        fields = ["id", "name", "mrn", "age", "gender", "location", "phone", "email"]


class DoctorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Doctor
        # hospital_name -> hospitalName on the wire (camelCase renderer).
        fields = ["id", "name", "speciality", "hospital_name", "city", "latitude", "longitude", "status"]


class PainReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = PainReport
        fields = ["id", "patient_name", "points", "note", "created_at"]
        read_only_fields = ["patient_name", "created_at"]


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
