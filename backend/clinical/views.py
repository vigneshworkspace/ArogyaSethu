"""Clinical ViewSets with role-based access control.

RBAC summary:
- Patient: sees only their own Patient record, consultations, and health records.
- Doctor: sees the patient directory + consultations they are attached to
  (their patients); can read the full doctor directory.
- Pharmacy: restricted — read-only access to the doctor directory only
  (needed to display prescribers); no patient/clinical data.
"""
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters, permissions, viewsets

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
from .serializers import (
    AllergySerializer,
    ConsultationSerializer,
    DoctorSerializer,
    HealthRecordSerializer,
    LabResultSerializer,
    MedicationSerializer,
    PainReportSerializer,
    PatientSerializer,
)


@extend_schema(tags=["clinical"])
class PainReportViewSet(viewsets.ModelViewSet):
    """3D pain locator reports. Patients create/read their own; approved
    doctors read all recent reports (demo-scale visibility).

    # ponytail: doctor sees all reports; scope to their consulted patients
    # when the doctor-patient relationship matters.
    """

    serializer_class = PainReportSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return PainReport.objects.none()
        user = self.request.user
        if user.role == "patient":
            return PainReport.objects.filter(user=user)
        if user.role == "admin":
            return PainReport.objects.all()
        if user.role == "doctor":
            profile = getattr(user, "doctor_profile", None)
            if profile and profile.verification_status == "approved":
                return PainReport.objects.all()
        return PainReport.objects.none()

    def perform_create(self, serializer):
        serializer.save(user=self.request.user, patient_name=self.request.user.name)


def _doctor_consultations(user):
    """Consultations a doctor is attached to — by FK, with a name fallback
    for seed data that only stores the doctor's display name."""
    profile = getattr(user, "doctor_profile", None)
    by_ref = Consultation.objects.filter(doctor_ref=profile) if profile else Consultation.objects.none()
    return by_ref | Consultation.objects.filter(doctor=user.name)


def _patient_ids_for(user):
    """Patient ids this user is allowed to see."""
    if user.role == "patient":
        return Patient.objects.filter(user=user).values_list("id", flat=True)
    if user.role == "doctor":
        # Doctor sees patients they have at least one consultation with.
        return _doctor_consultations(user).values_list("patient_id", flat=True)
    return Patient.objects.none().values_list("id", flat=True)


@extend_schema(tags=["clinical"])
class PatientViewSet(viewsets.ModelViewSet):
    serializer_class = PatientSerializer
    permission_classes = [permissions.IsAuthenticated]
    search_fields = ["name", "mrn", "location"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Patient.objects.none()  # schema-gen has no real user
        user = self.request.user
        if user.role == "patient":
            return Patient.objects.filter(user=user)
        if user.role == "doctor":
            ids = _patient_ids_for(user)
            return Patient.objects.filter(id__in=ids)
        # pharmacy: no access to patient directory
        return Patient.objects.none()


@extend_schema(tags=["clinical"])
class DoctorViewSet(viewsets.ModelViewSet):
    """Doctor directory — searchable/filterable by speciality & city."""

    queryset = Doctor.objects.all()
    serializer_class = DoctorSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["speciality", "city", "status"]
    search_fields = ["name", "speciality", "city", "hospital_name"]
    ordering_fields = ["name", "speciality", "city"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Doctor.objects.none()  # schema-gen has no real user
        qs = Doctor.objects.all()
        # Doctors and admins may see the full directory (admins review
        # applicants; a doctor listing their own entry is harmless). Everyone
        # else (patients, pharmacy) only sees approved providers.
        if self.request.user.role in ("doctor", "admin"):
            return qs
        return qs.filter(verification_status="approved")

    def get_permissions(self):
        # All roles may read the directory; only doctors may mutate it.
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        from core.permissions import IsDoctor

        return [IsDoctor()]


@extend_schema(tags=["clinical"])
class ConsultationViewSet(viewsets.ModelViewSet):
    serializer_class = ConsultationSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["status"]
    search_fields = ["title", "patient_name", "doctor", "complaint"]

    def get_permissions(self):
        # Reads stay scoped by get_queryset (patient sees own, doctor sees
        # theirs). Writes (the consult capability) require an APPROVED doctor —
        # a pending/rejected doctor, or any patient/pharmacy, must not create or
        # modify consultations server-side (spec §5 server-side gating).
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        from core.permissions import IsApprovedDoctor

        return [IsApprovedDoctor()]

    # Object-level ownership is enforced by get_queryset: for a doctor it
    # returns only their own consultations, so get_object() 404s on anything
    # outside that scope — a doctor cannot mutate another doctor's consultation.

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Consultation.objects.none()  # schema-gen has no real user
        user = self.request.user
        qs = Consultation.objects.all()
        if user.role == "patient":
            return qs.filter(patient__user=user)
        if user.role == "doctor":
            return _doctor_consultations(user)
        # pharmacy: no consultation access
        return Consultation.objects.none()


class _PatientScopedHealthViewSet(viewsets.ModelViewSet):
    """Base for health-record sub-entities — scoped to the user's patient(s).

    Patient sees their own; doctor sees their patients'; pharmacy sees none.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset.none()  # schema-gen has no real user
        user = self.request.user
        model = self.queryset.model
        if user.role == "patient":
            return model.objects.filter(patient__user=user)
        if user.role == "doctor":
            ids = _patient_ids_for(user)
            return model.objects.filter(patient_id__in=ids)
        return model.objects.none()


@extend_schema(tags=["clinical"])
class HealthRecordViewSet(_PatientScopedHealthViewSet):
    queryset = HealthRecord.objects.all()
    serializer_class = HealthRecordSerializer
    filterset_fields = ["patient"]


@extend_schema(tags=["clinical"])
class MedicationViewSet(_PatientScopedHealthViewSet):
    queryset = Medication.objects.all()
    serializer_class = MedicationSerializer
    filterset_fields = ["patient", "active"]


@extend_schema(tags=["clinical"])
class AllergyViewSet(_PatientScopedHealthViewSet):
    queryset = Allergy.objects.all()
    serializer_class = AllergySerializer
    filterset_fields = ["patient", "severity"]


@extend_schema(tags=["clinical"])
class LabResultViewSet(_PatientScopedHealthViewSet):
    queryset = LabResult.objects.all()
    serializer_class = LabResultSerializer
    filterset_fields = ["patient", "abnormal"]
