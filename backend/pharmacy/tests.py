from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from core.test_support import ClerkAuthTestMixin

from .models import InventoryItem, Pharmacy

User = get_user_model()


class InventoryTests(ClerkAuthTestMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.pharma = User.objects.create_user(
            email="ph@example.com", password="pw123456", name="Pharma User", role="pharmacy"
        )
        # Inventory is scoped to the caller's own pharmacy — link one.
        self.pharmacy = Pharmacy.objects.create(name="Test Pharmacy", city="Testville", user=self.pharma)
        InventoryItem.objects.create(
            name="Paracetamol", quantity=150, price=5.99, low_stock_threshold=50,
            pharmacy=self.pharmacy)
        InventoryItem.objects.create(
            name="Azithromycin", quantity=5, price=19.99, low_stock_threshold=10,
            pharmacy=self.pharmacy)

    def _auth(self, email):
        user = User.objects.get(email=email)
        self.auth_as(user)

    def test_low_stock_filter(self):
        self._auth("ph@example.com")
        resp = self.client.get("/api/inventory/low-stock/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        names = [i["name"] for i in resp.json()["results"]]
        self.assertIn("Azithromycin", names)
        self.assertNotIn("Paracetamol", names)

    def test_is_low_stock_flag_camelcase(self):
        self._auth("ph@example.com")
        resp = self.client.get("/api/inventory/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        # camelCase contract: lowStockThreshold + isLowStock keys present.
        item = resp.json()["results"][0]
        self.assertIn("lowStockThreshold", item)
        self.assertIn("isLowStock", item)

    def test_patient_cannot_access_inventory(self):
        User.objects.create_user(email="pt@example.com", password="pw123456", name="Pt", role="patient")
        self._auth("pt@example.com")
        resp = self.client.get("/api/inventory/")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
