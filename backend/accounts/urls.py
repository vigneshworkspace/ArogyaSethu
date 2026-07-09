from django.urls import path
from .views import MeView

# Mounted under /api/auth/ in config/urls.py. Clerk owns login/register/refresh (PRD D2).
urlpatterns = [
    path("me/", MeView.as_view(), name="auth-me"),
]
