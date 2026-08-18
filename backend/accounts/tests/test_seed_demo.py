"""Stage-1 test gate for the Task 9 `seed_demo` v2 management command.

Verifies the demo-data facts the frontend and the rest of the backend rely
on: four demo accounts, three pharmacies (two sharing the patient's city),
exactly one pharmacy stocking the demo prescription's medicine, doctors with
a full two-week availability grid, idempotency, and env-var Clerk-id linking.
"""
import os
from datetime import date, time as dtime, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from clinical.models import AvailabilitySlot, Doctor
from pharmacy.models import InventoryItem, Pharmacy

User = get_user_model()


def _counts():
    return {
        "users": User.objects.count(),
        "pharmacies": Pharmacy.objects.count(),
        "doctors": Doctor.objects.count(),
        "inventory": InventoryItem.objects.count(),
        "slots": AvailabilitySlot.objects.count(),
    }


class SeedDemoTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo")

    def test_seed_creates_four_demo_accounts(self):
        demo_users = User.objects.filter(email__endswith="@arogya.test")
        roles = set(demo_users.values_list("role", flat=True))
        self.assertEqual(roles, {"patient", "doctor", "pharmacy", "admin"})
        for role in roles:
            self.assertEqual(demo_users.filter(role=role).count(), 1)

    def test_seed_idempotent(self):
        before = _counts()
        call_command("seed_demo")
        after = _counts()
        self.assertEqual(before, after)

    def test_three_pharmacies_two_in_patient_city(self):
        self.assertEqual(Pharmacy.objects.count(), 3)
        self.assertEqual(Pharmacy.objects.filter(city="Metropolis").count(), 2)

    def test_exactly_one_pharmacy_stocks_demo_medicine(self):
        items = InventoryItem.objects.filter(
            name="Amoxicillin 500mg", quantity__gt=0
        )
        self.assertEqual(items.count(), 1)
        self.assertEqual(items.get().pharmacy.name, "Central Pharmacy")

    def test_doctors_have_pincode_rating_and_14_days_of_slots(self):
        doctors = list(Doctor.objects.all())
        # 8 directory doctors + the linked demo doctor = 9, each with 14 days of slots.
        self.assertEqual(len(doctors), 9)

        today = date.today()
        last_day = today + timedelta(days=13)
        expected_starts = [dtime(9 + h // 2, 30 * (h % 2)) for h in range(16)]

        for doctor in doctors:
            self.assertTrue(doctor.pincode)
            self.assertGreater(doctor.rating, 0)

            for day in (today, last_day):
                slots = AvailabilitySlot.objects.filter(doctor=doctor, date=day)
                self.assertGreaterEqual(slots.count(), 16, (doctor.name, day))
                starts = sorted(slots.values_list("start_time", flat=True))
                self.assertEqual(starts, expected_starts, (doctor.name, day))
                self.assertEqual(starts[0], dtime(9, 0))
                self.assertEqual(starts[-1], dtime(16, 30))

    def test_seed_clerk_ids_from_env(self):
        with mock.patch.dict(os.environ, {"SEED_CLERK_ID_PATIENT": "user_x"}):
            call_command("seed_demo")
        patient = User.objects.get(email="patient@arogya.test")
        self.assertEqual(patient.clerk_id, "user_x")
