"""Unit tests for the IsAdmin RBAC permission (job-6 Task 7)."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from core.permissions import IsAdmin

User = get_user_model()


class _AdminOnlyView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        return Response({"ok": True})


class IsAdminPermissionTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.view = _AdminOnlyView.as_view()

    def _user(self, role):
        return User.objects.create_user(
            email=f"{role}@example.com", password="pw123456",
            name=role.title(), role=role,
        )

    def test_is_admin_allows_admin_role(self):
        request = self.factory.get("/x/")
        force_authenticate(request, user=self._user("admin"))
        self.assertEqual(self.view(request).status_code, 200)

    def test_is_admin_rejects_other_roles_and_anonymous(self):
        for role in ("patient", "doctor", "pharmacy"):
            request = self.factory.get("/x/")
            force_authenticate(request, user=self._user(role))
            self.assertEqual(self.view(request).status_code, 403)
        # Anonymous (no credentials) → 401 (ClerkJWTAuthentication challenges).
        request = self.factory.get("/x/")
        self.assertEqual(self.view(request).status_code, 401)
