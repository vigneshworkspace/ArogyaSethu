"""Point-of-sale billing tests (job-7 Task 5 / §6 T1–T28).

Auth uses ``force_authenticate`` so the suite is identical under simplejwt and
Clerk. The concurrency test (T14b) needs real row locking and runs only on
Postgres; every other test runs on SQLite and Postgres alike.
"""
import threading
import unittest
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, connection, transaction
from django.test import TransactionTestCase
from rest_framework.test import APITestCase

from .models import InventoryItem, Pharmacy, Prescription, Sale
from .services import SaleValidationError, create_sale

User = get_user_model()

SALES_URL = "/api/sales/"


class SaleWorldMixin:
    """Builds two pharmacies with stock + a pending prescription for A."""

    def build_world(self):
        self.userA = User.objects.create_user(
            email="pa@x.com", password="pw123456", name="PA", role="pharmacy")
        self.userB = User.objects.create_user(
            email="pb@x.com", password="pw123456", name="PB", role="pharmacy")
        self.pharmA = Pharmacy.objects.create(name="A", city="C", user=self.userA)
        self.pharmB = Pharmacy.objects.create(name="B", city="C", user=self.userB)
        self.para = InventoryItem.objects.create(
            name="Paracetamol", quantity=100, price=Decimal("10.00"),
            gst_percent=Decimal("12.00"), pharmacy=self.pharmA)
        self.azithro = InventoryItem.objects.create(
            name="Azithromycin", quantity=1, price=Decimal("99.99"),
            gst_percent=Decimal("5.00"), pharmacy=self.pharmA)
        self.itemB = InventoryItem.objects.create(
            name="Vitamin", quantity=50, price=Decimal("20.00"),
            gst_percent=Decimal("18.00"), pharmacy=self.pharmB)
        self.rxA = Prescription.objects.create(
            patient_name="Ravi", medication="Paracetamol", quantity=2,
            status="pending", pharmacy=self.pharmA)


class SaleAPITests(SaleWorldMixin, APITestCase):
    def setUp(self):
        self.build_world()
        self.client.force_authenticate(user=self.userA)

    def _post(self, payload):
        return self.client.post(SALES_URL, payload, format="json")

    # -- T1 --------------------------------------------------------------
    def test_create_sale_happy_path(self):
        resp = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 2}]})
        self.assertEqual(resp.status_code, 201)
        data = resp.json()
        self.assertIn("billNumber", data)
        self.assertEqual(len(data["items"]), 1)
        item = data["items"][0]
        self.assertEqual(item["itemName"], "Paracetamol")
        self.assertEqual(item["unitPrice"], "10.00")
        self.assertEqual(item["gstPercent"], "12.00")
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, 98)

    # -- T2 --------------------------------------------------------------
    def test_totals_rounding_half_up(self):
        a = InventoryItem.objects.create(
            name="A1", quantity=10, price=Decimal("10.01"),
            gst_percent=Decimal("5.00"), pharmacy=self.pharmA)
        r = self._post({"items": [{"inventoryItemId": a.id, "qty": 1}]})
        self.assertEqual(r.json()["taxTotal"], "0.50")  # 0.5005 -> 0.50
        b = InventoryItem.objects.create(
            name="B1", quantity=10, price=Decimal("10.10"),
            gst_percent=Decimal("5.00"), pharmacy=self.pharmA)
        r2 = self._post({"items": [{"inventoryItemId": b.id, "qty": 1}]})
        self.assertEqual(r2.json()["taxTotal"], "0.51")  # 0.505 -> 0.51

    # -- T3 / T4 ---------------------------------------------------------
    def test_oversell_rejected_atomically(self):
        r = self._post({"items": [
            {"inventoryItemId": self.para.id, "qty": 5},
            {"inventoryItemId": self.azithro.id, "qty": 2},
        ]})
        self.assertEqual(r.status_code, 400)
        body = r.json()
        self.assertEqual(body["detail"], "insufficient stock")
        self.assertEqual(len(body["lines"]), 1)
        self.assertEqual(body["lines"][0]["inventoryItemId"], self.azithro.id)
        self.assertEqual(body["lines"][0]["available"], 1)
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, 100)  # line 1 rolled back

    # -- T5 / T6 ---------------------------------------------------------
    def test_qty_zero_rejected(self):
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 0}]})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Sale.objects.count(), 0)
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, 100)

    def test_qty_negative_rejected(self):
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": -3}]})
        self.assertEqual(r.status_code, 400)
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, 100)

    # -- T7 --------------------------------------------------------------
    def test_empty_items_rejected(self):
        self.assertEqual(self._post({"items": []}).status_code, 400)

    # -- T8 / T9 / T10 ---------------------------------------------------
    def test_discount_negative_rejected(self):
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "discount": "-5"})
        self.assertEqual(r.status_code, 400)

    def test_discount_exceeds_total_rejected(self):
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "discount": "11.21"})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["detail"], "discount exceeds total")

    def test_discount_equal_total_grand_zero(self):
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "discount": "11.20"})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["grandTotal"], "0.00")

    # -- T11 -------------------------------------------------------------
    def test_customer_phone_validation(self):
        bad = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "customerPhone": "12345"})
        self.assertEqual(bad.status_code, 400)
        ok = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "customerPhone": "9876543210"})
        self.assertEqual(ok.status_code, 201)
        blank = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]})
        self.assertEqual(blank.status_code, 201)

    # -- T12 -------------------------------------------------------------
    def test_bill_number_format_and_sequence(self):
        r1 = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]})
        r2 = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]})
        self.assertEqual(r1.json()["billNumber"], f"INV-{self.pharmA.id}-00001")
        self.assertEqual(r2.json()["billNumber"], f"INV-{self.pharmA.id}-00002")
        # Pharmacy B restarts at 00001.
        self.client.force_authenticate(user=self.userB)
        rb = self.client.post(SALES_URL, {"items": [{"inventoryItemId": self.itemB.id, "qty": 1}]}, format="json")
        self.assertEqual(rb.json()["billNumber"], f"INV-{self.pharmB.id}-00001")

    # -- T13 -------------------------------------------------------------
    def test_bill_number_unique_constraint(self):
        Sale.objects.create(
            pharmacy=self.pharmA, bill_number="INV-DUP", created_by=self.userA,
            subtotal=Decimal("0"), tax_total=Decimal("0"), grand_total=Decimal("0"))
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Sale.objects.create(
                    pharmacy=self.pharmA, bill_number="INV-DUP", created_by=self.userA,
                    subtotal=Decimal("0"), tax_total=Decimal("0"), grand_total=Decimal("0"))

    # -- T14a ------------------------------------------------------------
    def test_last_unit_sequential(self):
        r1 = self._post({"items": [{"inventoryItemId": self.azithro.id, "qty": 1}]})
        self.assertEqual(r1.status_code, 201)
        r2 = self._post({"items": [{"inventoryItemId": self.azithro.id, "qty": 1}]})
        self.assertEqual(r2.status_code, 400)
        self.assertEqual(r2.json()["lines"][0]["available"], 0)

    # -- T15 -------------------------------------------------------------
    def test_cross_pharmacy_item_in_sale_rejected(self):
        r = self._post({"items": [{"inventoryItemId": self.itemB.id, "qty": 1}]})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["lines"][0]["available"], 0)
        self.itemB.refresh_from_db()
        self.assertEqual(self.itemB.quantity, 50)

    # -- T16 -------------------------------------------------------------
    def test_inventory_search_scoped_to_own_pharmacy(self):
        InventoryItem.objects.create(
            name="ZeroStock", quantity=0, price=Decimal("1.00"), pharmacy=self.pharmA)
        names = [i["name"] for i in self.client.get("/api/inventory/").json()["results"]]
        self.assertIn("Paracetamol", names)
        self.assertNotIn("Vitamin", names)  # B's item never leaks
        instock = [i["name"] for i in self.client.get("/api/inventory/?in_stock=1").json()["results"]]
        self.assertNotIn("ZeroStock", instock)

    # -- T17 -------------------------------------------------------------
    def test_sales_scoping(self):
        self.client.force_authenticate(user=self.userB)
        rb = self.client.post(SALES_URL, {"items": [{"inventoryItemId": self.itemB.id, "qty": 1}]}, format="json")
        b_sale_id = rb.json()["id"]
        self.client.force_authenticate(user=self.userA)
        a_list = self.client.get(SALES_URL).json()["results"]
        self.assertEqual(a_list, [])
        self.assertEqual(self.client.get(f"{SALES_URL}{b_sale_id}/").status_code, 404)

    # -- T18 -------------------------------------------------------------
    def test_non_pharmacy_role_403(self):
        doctor = User.objects.create_user(
            email="d@x.com", password="pw123456", name="Doc", role="doctor")
        patient = User.objects.create_user(
            email="pt@x.com", password="pw123456", name="Pt", role="patient")
        sale = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]}).json()
        for user in (doctor, patient):
            self.client.force_authenticate(user=user)
            self.assertEqual(self.client.post(SALES_URL, {"items": [{"inventoryItemId": self.para.id, "qty": 1}]}, format="json").status_code, 403)
            self.assertEqual(self.client.get(SALES_URL).status_code, 403)
            self.assertEqual(self.client.get(f"{SALES_URL}{sale['id']}/").status_code, 403)
            self.assertEqual(self.client.get(f"{SALES_URL}summary/").status_code, 403)

    # -- T19 -------------------------------------------------------------
    def test_prescription_link_marks_filled(self):
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "prescriptionId": self.rxA.id})
        self.assertEqual(r.status_code, 201)
        self.rxA.refresh_from_db()
        self.assertEqual(self.rxA.status, "filled")
        self.assertEqual(self.rxA.filled_by, self.userA)
        self.assertEqual(r.json()["prescription"], self.rxA.id)

    # -- T20 -------------------------------------------------------------
    def test_prescription_already_filled_409(self):
        self.rxA.status = "filled"
        self.rxA.save()
        q0 = self.para.quantity
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "prescriptionId": self.rxA.id})
        self.assertEqual(r.status_code, 409)
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, q0)

    # -- T20b ------------------------------------------------------------
    def test_prescription_other_pharmacy_404(self):
        rxB = Prescription.objects.create(
            patient_name="X", medication="Vitamin", status="pending", pharmacy=self.pharmB)
        q0 = self.para.quantity
        r = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}], "prescriptionId": rxB.id})
        self.assertEqual(r.status_code, 404)
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, q0)

    # -- T21 -------------------------------------------------------------
    def test_snapshots_survive_item_changes(self):
        sale_id = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]}).json()["id"]
        self.para.name = "Renamed"
        self.para.price = Decimal("999.00")
        self.para.gst_percent = Decimal("28.00")
        self.para.save()
        item = self.client.get(f"{SALES_URL}{sale_id}/").json()["items"][0]
        self.assertEqual(item["itemName"], "Paracetamol")
        self.assertEqual(item["unitPrice"], "10.00")
        self.assertEqual(item["gstPercent"], "12.00")

    # -- T22 -------------------------------------------------------------
    def test_billed_item_delete_protected(self):
        self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]})
        resp = self.client.delete(f"/api/inventory/{self.para.id}/")
        self.assertEqual(resp.status_code, 409)
        self.assertTrue(InventoryItem.objects.filter(pk=self.para.id).exists())

    # -- T23 -------------------------------------------------------------
    def test_date_filter(self):
        self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]})
        self.assertEqual(self.client.get(f"{SALES_URL}?date=today").json()["count"], 1)
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        self.assertEqual(self.client.get(f"{SALES_URL}?date={yesterday}").json()["count"], 0)
        self.assertEqual(self.client.get(f"{SALES_URL}?date=garbage").status_code, 400)

    # -- T24 -------------------------------------------------------------
    def test_decimals_serialized_as_strings(self):
        data = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]}).json()
        for key in ("grandTotal", "subtotal", "taxTotal", "discount"):
            self.assertIsInstance(data[key], str)
        self.assertIsInstance(data["items"][0]["unitPrice"], str)

    # -- T25 -------------------------------------------------------------
    def test_summary_endpoint(self):
        r1 = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]})
        r2 = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 2}]})
        expected = (Decimal(r1.json()["grandTotal"]) + Decimal(r2.json()["grandTotal"])).quantize(Decimal("0.01"))
        # A sale for pharmacy B must not count toward A's summary.
        self.client.force_authenticate(user=self.userB)
        self.client.post(SALES_URL, {"items": [{"inventoryItemId": self.itemB.id, "qty": 1}]}, format="json")
        self.client.force_authenticate(user=self.userA)
        summ = self.client.get(f"{SALES_URL}summary/?date=today").json()
        self.assertEqual(summ["count"], 2)
        self.assertEqual(summ["revenue"], str(expected))

    # -- T26 -------------------------------------------------------------
    def test_gst_percent_default(self):
        it = InventoryItem.objects.create(
            name="Default", quantity=5, price=Decimal("1.00"), pharmacy=self.pharmA)
        self.assertEqual(it.gst_percent, Decimal("12.00"))
        rows = self.client.get("/api/inventory/").json()["results"]
        self.assertTrue(all("gstPercent" in row for row in rows))

    # -- T27 -------------------------------------------------------------
    def test_duplicate_line_ids_rejected(self):
        r = self._post({"items": [
            {"inventoryItemId": self.para.id, "qty": 1},
            {"inventoryItemId": self.para.id, "qty": 1},
        ]})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["detail"], "duplicate items")
        self.para.refresh_from_db()
        self.assertEqual(self.para.quantity, 100)

    # -- T28 -------------------------------------------------------------
    def test_sale_immutable_methods(self):
        sid = self._post({"items": [{"inventoryItemId": self.para.id, "qty": 1}]}).json()["id"]
        self.assertEqual(self.client.put(f"{SALES_URL}{sid}/", {}, format="json").status_code, 405)
        self.assertEqual(self.client.patch(f"{SALES_URL}{sid}/", {}, format="json").status_code, 405)
        self.assertEqual(self.client.delete(f"{SALES_URL}{sid}/").status_code, 405)


@unittest.skipUnless(
    connection.vendor == "postgresql", "select_for_update needs postgres")
class LastUnitConcurrentTests(SaleWorldMixin, TransactionTestCase):
    """T14b — two concurrent sales of the last unit: exactly one wins."""

    def setUp(self):
        self.build_world()

    def test_last_unit_concurrent(self):
        results = {}
        barrier = threading.Barrier(2)

        def worker(name):
            barrier.wait()  # maximise contention
            try:
                sale = create_sale(
                    user=self.userA, pharmacy=self.pharmA,
                    items=[{"inventory_item_id": self.azithro.id, "qty": 1}])
                results[name] = ("ok", sale.bill_number)
            except SaleValidationError as exc:
                results[name] = ("err", exc.status)
            except Exception as exc:  # pragma: no cover - surfaced in assert
                results[name] = ("exc", repr(exc))
            finally:
                connection.close()

        t1 = threading.Thread(target=worker, args=("t1",))
        t2 = threading.Thread(target=worker, args=("t2",))
        t1.start()
        t2.start()
        t1.join()
        t2.join()

        outcomes = sorted(v[0] for v in results.values())
        self.assertEqual(outcomes, ["err", "ok"], results)
        self.azithro.refresh_from_db()
        self.assertEqual(self.azithro.quantity, 0)
        self.assertEqual(Sale.objects.filter(pharmacy=self.pharmA).count(), 1)
