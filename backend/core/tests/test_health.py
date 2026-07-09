"""Pre-existing smoke tests for the health/schema endpoints.

Moved verbatim from the old `core/tests.py` module when it was split into a
package (see `test_clerk_auth.py` for the Clerk auth suite).
"""
from rest_framework import status
from rest_framework.test import APITestCase


class HealthEndpointTests(APITestCase):
    def test_health_returns_ok(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"status": "ok"})


class SchemaEndpointTests(APITestCase):
    def test_schema_is_served(self):
        response = self.client.get("/api/schema/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
