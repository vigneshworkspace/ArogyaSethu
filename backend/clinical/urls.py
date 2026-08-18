from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    AllergyViewSet,
    AppointmentViewSet,
    ConsultationViewSet,
    DoctorViewSet,
    HealthRecordViewSet,
    LabResultViewSet,
    MedicationViewSet,
    PainReportViewSet,
    PatientViewSet,
    TriageSessionListCreateView,
    XrayScreeningListCreateView,
)

router = DefaultRouter()
router.register("patients", PatientViewSet, basename="patient")
router.register("doctors", DoctorViewSet, basename="doctor")
router.register("consultations", ConsultationViewSet, basename="consultation")
router.register("health-records", HealthRecordViewSet, basename="healthrecord")
router.register("medications", MedicationViewSet, basename="medication")
router.register("allergies", AllergyViewSet, basename="allergy")
router.register("lab-results", LabResultViewSet, basename="labresult")
router.register("appointments", AppointmentViewSet, basename="appointment")
router.register("pain-reports", PainReportViewSet, basename="painreport")

urlpatterns = [
    path("triage-sessions/", TriageSessionListCreateView.as_view(), name="triage-session-list"),
    path("xray-screenings/", XrayScreeningListCreateView.as_view(), name="xray-screening-list"),
    *router.urls,
]
