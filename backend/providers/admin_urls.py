"""Admin verification-review routes — mounted under /api/admin/ (IsAdmin)."""
from django.urls import path

from .views import (
    AdminApproveView,
    AdminRejectView,
    AdminSuspendView,
    AdminVerificationDetailView,
    AdminVerificationListView,
)

urlpatterns = [
    path("verifications/", AdminVerificationListView.as_view(), name="admin-verification-list"),
    path(
        "verifications/<str:kind>/<int:pk>/",
        AdminVerificationDetailView.as_view(),
        name="admin-verification-detail",
    ),
    path(
        "verifications/<str:kind>/<int:pk>/approve/",
        AdminApproveView.as_view(),
        name="admin-verification-approve",
    ),
    path(
        "verifications/<str:kind>/<int:pk>/reject/",
        AdminRejectView.as_view(),
        name="admin-verification-reject",
    ),
    path(
        "verifications/<str:kind>/<int:pk>/suspend/",
        AdminSuspendView.as_view(),
        name="admin-verification-suspend",
    ),
]
