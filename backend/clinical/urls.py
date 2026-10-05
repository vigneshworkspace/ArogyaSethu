from rest_framework.routers import DefaultRouter

from .views import (
    AllergyViewSet,
    ConsultationViewSet,
    DoctorViewSet,
    HealthRecordViewSet,
    LabResultViewSet,
    MedicationViewSet,
    PainReportViewSet,
    PatientViewSet,
)

router = DefaultRouter()
router.register("patients", PatientViewSet, basename="patient")
router.register("doctors", DoctorViewSet, basename="doctor")
router.register("consultations", ConsultationViewSet, basename="consultation")
router.register("health-records", HealthRecordViewSet, basename="healthrecord")
router.register("medications", MedicationViewSet, basename="medication")
router.register("allergies", AllergyViewSet, basename="allergy")
router.register("lab-results", LabResultViewSet, basename="labresult")
router.register("pain-reports", PainReportViewSet, basename="painreport")

urlpatterns = router.urls
