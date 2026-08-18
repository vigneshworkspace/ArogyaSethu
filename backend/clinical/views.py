"""Clinical ViewSets with role-based access control.

RBAC summary:
- Patient: sees only their own Patient record, consultations, and health records.
- Doctor: sees the patient directory + consultations they are attached to
  (their patients); can read the full doctor directory.
- Pharmacy: restricted — read-only access to the doctor directory only
  (needed to display prescribers); no patient/clinical data.
"""
from datetime import date as date_cls
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import filters, generics, mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import (
    Allergy,
    Appointment,
    AppointmentStatus,
    AvailabilitySlot,
    Consultation,
    Doctor,
    HealthRecord,
    LabResult,
    Medication,
    PainReport,
    Patient,
    SlotStatus,
    TriageSession,
    XrayScreening,
)
from .serializers import (
    AllergySerializer,
    AppointmentDetailSerializer,
    AppointmentSerializer,
    AvailabilitySlotSerializer,
    ConsultationSerializer,
    CreateAppointmentSerializer,
    DoctorMatchSerializer,
    DoctorSerializer,
    HealthRecordSerializer,
    LabResultSerializer,
    MedicationSerializer,
    PainReportSerializer,
    PatientSerializer,
    TriageSessionSerializer,
    XrayScreeningSerializer,
)


def _patient_ids_for(user):
    """Patient ids this user is allowed to see."""
    if user.role == "patient":
        return Patient.objects.filter(user=user).values_list("id", flat=True)
    if user.role == "doctor":
        # Doctor sees patients they have at least one consultation with.
        doctor_profile = getattr(user, "doctor_profile", None)
        qs = Consultation.objects.filter(doctor_ref=doctor_profile) if doctor_profile else Consultation.objects.none()
        # Also match by display name as a fallback (seed data uses names).
        qs = qs | Consultation.objects.filter(doctor=user.name)
        return qs.values_list("patient_id", flat=True)
    return Patient.objects.none().values_list("id", flat=True)


@extend_schema(tags=["clinical"])
class PatientViewSet(viewsets.ModelViewSet):
    serializer_class = PatientSerializer
    permission_classes = [permissions.IsAuthenticated]
    search_fields = ["name", "mrn", "location"]

    def get_queryset(self):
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

    def get_permissions(self):
        # All roles may read the directory; only doctors may mutate it.
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        from core.permissions import IsDoctor

        return [IsDoctor()]

    @extend_schema(
        parameters=[
            OpenApiParameter("speciality", str, description="exact speciality match"),
            OpenApiParameter("city", str, description="case-insensitive city match"),
            OpenApiParameter("pincode", str, description="exact pincode match"),
        ],
        responses=DoctorMatchSerializer(many=True),
    )
    @action(detail=False, methods=["get"], url_path="match")
    def match(self, request):
        """Rank doctors by soonest free future slot, then rating desc (§11.2)."""
        doctors = Doctor.objects.all()
        speciality = request.query_params.get("speciality")
        city = request.query_params.get("city")
        pincode = request.query_params.get("pincode")
        if speciality:
            doctors = doctors.filter(speciality=speciality)  # exact (§11.2)
        if city:
            doctors = doctors.filter(city__iexact=city)  # D8
        if pincode:
            doctors = doctors.filter(pincode=pincode)  # D8
        doctors = list(doctors)

        now = timezone.now()  # UTC
        slots = (
            AvailabilitySlot.objects.filter(doctor__in=doctors, status=SlotStatus.FREE)
            .filter(Q(date__gt=now.date()) | Q(date=now.date(), start_time__gt=now.time()))
            .order_by("date", "start_time")
        )
        next_free = {}
        for s in slots:
            next_free.setdefault(s.doctor_id, s)  # first seen = soonest

        for doc in doctors:
            doc.next_free_slot = next_free.get(doc.id)

        far_future = datetime.max.replace(tzinfo=dt_timezone.utc)
        ranked = sorted(
            doctors,
            key=lambda d: (
                d.next_free_slot is None,  # has-slot doctors first
                d.next_free_slot.starts_at() if d.next_free_slot else far_future,
                -d.rating,  # rating desc tiebreak
            ),
        )
        return Response(DoctorMatchSerializer(ranked, many=True).data)

    @extend_schema(
        parameters=[
            OpenApiParameter("from", str, description="range start YYYY-MM-DD (default today UTC)"),
            OpenApiParameter("to", str, description="range end YYYY-MM-DD (default from+14d)"),
        ],
        responses=AvailabilitySlotSerializer(many=True),
    )
    @action(detail=True, methods=["get"], url_path="slots")
    def slots(self, request, pk=None):
        """Free, non-past slots for a doctor within [from, to] (§11.2)."""
        now = timezone.now()
        from_raw = request.query_params.get("from")
        to_raw = request.query_params.get("to")
        try:
            from_ = date_cls.fromisoformat(from_raw) if from_raw else now.date()
        except ValueError:
            return Response({"detail": "invalid date format, expected YYYY-MM-DD"}, status=400)
        try:
            to_ = date_cls.fromisoformat(to_raw) if to_raw else from_ + timedelta(days=14)
        except ValueError:
            return Response({"detail": "invalid date format, expected YYYY-MM-DD"}, status=400)
        if to_ < from_:
            return Response({"detail": "'to' must be on or after 'from'"}, status=400)

        doctor = self.get_object()
        qs = (
            doctor.slots.filter(status=SlotStatus.FREE, date__gte=from_, date__lte=to_)
            .exclude(date=now.date(), start_time__lte=now.time())
        )
        return Response(AvailabilitySlotSerializer(qs, many=True).data)


@extend_schema(tags=["clinical"])
class ConsultationViewSet(viewsets.ModelViewSet):
    serializer_class = ConsultationSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["status"]
    search_fields = ["title", "patient_name", "doctor", "complaint"]

    def get_queryset(self):
        user = self.request.user
        qs = Consultation.objects.all()
        if user.role == "patient":
            return qs.filter(patient__user=user)
        if user.role == "doctor":
            doctor_profile = getattr(user, "doctor_profile", None)
            return qs.filter(doctor_ref=doctor_profile) | qs.filter(doctor=user.name)
        # pharmacy: no consultation access
        return Consultation.objects.none()


class _PatientScopedHealthViewSet(viewsets.ModelViewSet):
    """Base for health-record sub-entities — scoped to the user's patient(s).

    Patient sees their own; doctor sees their patients'; pharmacy sees none.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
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


@extend_schema(tags=["clinical"])
class TriageSessionListCreateView(generics.ListCreateAPIView):
    """`POST /api/triage-sessions/` — idempotent upsert by `sessionUuid`
    (§11.2). Re-POSTing the same session (offline-sync retry, §14) returns 200
    with a single row; a different user claiming an existing uuid gets 409.

    `GET` is role-scoped: patient -> own; admin -> all; doctor -> empty (until
    Job 4 wires appointment linkage); pharmacy -> 403.
    """

    serializer_class = TriageSessionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role == "patient":
            return TriageSession.objects.filter(user=user)
        if user.role == "admin":
            return TriageSession.objects.all()
        if user.role == "doctor":
            # A doctor sees triage sessions linked to their own appointments.
            return TriageSession.objects.filter(appointments__doctor__user=user).distinct()
        # pharmacy (or any other role) has no access to triage data.
        raise PermissionDenied("Pharmacy accounts cannot access triage sessions.")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data
        session_uuid = validated["session_uuid"]

        try:
            with transaction.atomic():
                existing = (
                    TriageSession.objects.select_for_update()
                    .filter(session_uuid=session_uuid)
                    .first()
                )
                if existing and existing.user_id != request.user.id:
                    return Response(
                        {"detail": "sessionUuid belongs to another user"}, status=409
                    )
                obj, created = TriageSession.objects.update_or_create(
                    session_uuid=session_uuid,
                    defaults={**validated, "user": request.user},
                )
        except IntegrityError:
            # Lost a concurrent insert race: the unique constraint fired. The
            # winner's row exists now — re-fetch and treat as an idempotent 200.
            obj = TriageSession.objects.filter(session_uuid=session_uuid).first()
            if obj is None:
                raise
            if obj.user_id != request.user.id:
                return Response(
                    {"detail": "sessionUuid belongs to another user"}, status=409
                )
            created = False

        return Response(
            TriageSessionSerializer(obj).data, status=201 if created else 200
        )


@extend_schema(tags=["clinical"])
class XrayScreeningListCreateView(generics.ListCreateAPIView):
    """`POST /api/xray-screenings/` — persist an on-device X-ray screening's
    metadata (§9.2, D5: image bytes never sent). `GET` lists the caller's own
    screenings, most recent first.

    Doctor-only: patient / pharmacy / admin accounts are forbidden (403);
    unauthenticated requests get 401. The ``doctor`` FK is stamped from the
    authenticated user, so a doctor only ever sees and creates their own rows.
    """

    serializer_class = XrayScreeningSerializer

    def get_permissions(self):
        from core.permissions import IsDoctor

        return [IsDoctor()]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return XrayScreening.objects.none()
        return XrayScreening.objects.filter(doctor=self.request.user)

    def perform_create(self, serializer):
        serializer.save(doctor=self.request.user)


@extend_schema(tags=["clinical"])
class AppointmentViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """Book / list / retrieve / cancel appointments (§11.2).

    RBAC: patients see & book their own; doctors see their own; others none.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return AppointmentDetailSerializer
        return AppointmentSerializer

    def get_queryset(self):
        user = self.request.user
        if getattr(self, "swagger_fake_view", False):
            return Appointment.objects.none()
        base = Appointment.objects.select_related(
            "doctor", "slot", "triage_session", "patient_user"
        )
        role = getattr(user, "role", None)
        if role == "patient":
            return base.filter(patient_user=user)
        if role == "doctor":
            return base.filter(doctor__user=user)
        return Appointment.objects.none()

    def create(self, request, *args, **kwargs):
        if getattr(request.user, "role", None) != "patient":
            return Response({"detail": "only patients may book"}, status=403)

        serializer = CreateAppointmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        doctor = get_object_or_404(Doctor, pk=data["doctor_id"])

        # Resolve an optional, owned triage session.
        ts = None
        uuid_val = data.get("triage_session_uuid")
        if uuid_val:
            ts = TriageSession.objects.filter(
                session_uuid=uuid_val, user=request.user
            ).first()
            if ts is None:
                return Response({"detail": "unknown triageSessionUuid"}, status=400)

        if data["kind"] == "instant_video":
            if data.get("slot_id"):
                return Response(
                    {"detail": "slotId not allowed for instant_video"}, status=400
                )
            appt = Appointment.objects.create(
                patient_user=request.user,
                doctor=doctor,
                kind="instant_video",
                triage_session=ts,
            )
            return Response(AppointmentSerializer(appt).data, status=201)

        # scheduled
        if not data.get("slot_id"):
            return Response(
                {"detail": "slotId is required for scheduled appointments"}, status=400
            )
        with transaction.atomic():
            slot = (
                AvailabilitySlot.objects.select_for_update()
                .filter(pk=data["slot_id"], doctor=doctor)
                .first()
            )
            if slot is None:
                return Response({"detail": "slot not found for this doctor"}, status=400)
            if slot.status == SlotStatus.BOOKED:
                return Response({"detail": "slot already booked"}, status=409)
            if slot.starts_at() <= timezone.now():
                return Response({"detail": "slot is in the past"}, status=400)
            slot.status = SlotStatus.BOOKED
            slot.save(update_fields=["status"])
            appt = Appointment.objects.create(
                patient_user=request.user,
                doctor=doctor,
                slot=slot,
                kind="scheduled",
                triage_session=ts,
            )
        return Response(AppointmentSerializer(appt).data, status=201)

    @extend_schema(responses=AppointmentSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Cancel an appointment; detaches + frees the slot atomically."""
        visible_ids = set(self.get_queryset().values_list("id", flat=True))
        with transaction.atomic():
            appt = Appointment.objects.select_for_update().filter(pk=pk).first()
            if appt is None or appt.id not in visible_ids:
                return Response({"detail": "not found"}, status=404)
            if appt.status != AppointmentStatus.BOOKED:
                return Response({"detail": "appointment is not cancellable"}, status=409)
            slot_id = appt.slot_id
            appt.status = AppointmentStatus.CANCELLED
            # Detach the slot first (OneToOne) so it can be re-booked.
            appt.slot = None
            appt.save(update_fields=["status", "slot"])
            if slot_id:
                AvailabilitySlot.objects.filter(pk=slot_id).update(status=SlotStatus.FREE)
        return Response(AppointmentSerializer(appt).data)


def _doctor_is_approved(user) -> bool:
    """True when a doctor account is an approved, listed provider.

    This tree has no provider-verification workflow — there is no
    ``verification_status`` column anywhere and ``core.permissions`` only
    knows roles — so "approved" means the doctor account is linked to a row in
    the ``Doctor`` directory. A doctor account with no directory profile is
    not yet a listed provider and sees nothing. If a ``verification_status``
    field lands on ``Doctor`` later it is honoured here automatically, no
    call-site change needed.
    """
    profile = getattr(user, "doctor_profile", None)
    if profile is None:
        return False
    verification = getattr(profile, "verification_status", None)
    return verification is None or verification == "approved"


@extend_schema(tags=["clinical"])
class PainReportViewSet(viewsets.ModelViewSet):
    """3D pain locator reports (`/api/pain-reports/`).

    The app persists body-map points on-device; this is where they land so a
    clinician can actually see them. Patients create and read their own;
    admins read all; an approved doctor reads all (demo-scale visibility);
    every other account gets an empty list.

    No PUT/PATCH: a report is an immutable snapshot of what the patient tapped,
    so it is corrected by deleting and re-posting, never edited in place.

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
        role = getattr(user, "role", None)
        if role == "patient":
            return PainReport.objects.filter(user=user)
        if role == "admin":
            return PainReport.objects.all()
        if role == "doctor" and _doctor_is_approved(user):
            return PainReport.objects.all()
        # pharmacy, or a doctor who is not a listed provider: nothing.
        return PainReport.objects.none()

    def perform_create(self, serializer):
        # Owner + display name are stamped from the authenticated request;
        # both are read-only on the serializer so a client cannot spoof them.
        serializer.save(user=self.request.user, patient_name=self.request.user.name)
