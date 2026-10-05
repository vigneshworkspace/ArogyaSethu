"""Provider self-service routes — mounted under /api/providers/."""
from django.urls import path

from .views import DoctorApplyView, PharmacyApplyView, ProviderMeView

urlpatterns = [
    path("doctor/apply/", DoctorApplyView.as_view(), name="provider-doctor-apply"),
    path("pharmacy/apply/", PharmacyApplyView.as_view(), name="provider-pharmacy-apply"),
    path("me/", ProviderMeView.as_view(), name="provider-me"),
]
