"""Root URL configuration — mounts every app router under /api/."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    # --- API docs ---
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path(
        "api/redoc/",
        SpectacularRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
    # --- App routers (all pre-wired so apps plug in cleanly) ---
    path("api/", include("core.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("clinical.urls")),
    path("api/", include("pharmacy.urls")),
    path("api/ai/", include("ai.urls")),
    path("api/video/", include("video.urls")),
]
