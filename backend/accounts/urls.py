from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import LoginView, MeView, RegisterView, SetRoleView

# Mounted under /api/auth/ in config/urls.py.
# login/register/refresh are deprecated simplejwt endpoints, left mounted but
# unused now that Clerk owns identity (their Bearer tokens no longer authenticate).
urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("set-role/", SetRoleView.as_view(), name="auth-set-role"),
]
