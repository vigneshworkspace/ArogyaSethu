"""Transactional point-of-sale core: ``create_sale`` (PRD §23.2 / §23.3).

The whole sale runs in ONE ``transaction.atomic()`` block that:
  1. locks the pharmacy row first (serializes this pharmacy's sales, making the
     bill-number sequence safe and fixing a deadlock-free lock order),
  2. locks the referenced inventory rows ordered by id,
  3. validates every line (collecting all failures, then raising once),
  4. computes ``Decimal`` totals with ROUND_HALF_UP per line,
  5. links + fills a prescription when given,
  6. decrements stock with ``F()`` expressions,
  7. allocates the bill number under the lock, and
  8. writes the Sale + SaleItem snapshots.

Any ``SaleValidationError`` raised inside the block rolls the whole thing back,
so a failed sale decrements nothing.
"""
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import F

from .models import (
    InventoryItem,
    Pharmacy,
    Prescription,
    PrescriptionStatus,
    Sale,
    SaleItem,
)

TWO_PLACES = Decimal("0.01")


def money(x: Decimal) -> Decimal:
    """Quantize to 2 places, rounding half up (§23.2)."""
    return x.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


class SaleValidationError(Exception):
    """A sale that failed validation. Carries the HTTP response payload+status
    the view returns verbatim."""

    def __init__(self, detail, payload=None, status=400):
        super().__init__(detail)
        self.detail = detail
        self.payload = payload if payload is not None else {"detail": detail}
        self.status = status


def create_sale(
    *,
    user,
    pharmacy,
    items,
    customer_name="",
    customer_phone="",
    payment_mode="cash",
    discount=Decimal("0"),
    prescription_id=None,
) -> Sale:
    """Create a Sale. ``items`` is the serializer-validated list of
    ``{"inventory_item_id": int, "qty": int}``. Returns the persisted Sale."""

    # A duplicate id here means a buggy/forged request (the cart UI merges).
    seen = set()
    for line in items:
        iid = line["inventory_item_id"]
        if iid in seen:
            raise SaleValidationError(
                "duplicate items", {"detail": "duplicate items"}, 400
            )
        seen.add(iid)

    discount = Decimal(discount)

    with transaction.atomic():
        # (a) Lock the pharmacy row first — serializes this pharmacy's sales.
        locked_pharmacy = Pharmacy.objects.select_for_update().get(pk=pharmacy.pk)

        # (b) Lock referenced inventory rows, ordered by id (deadlock-free).
        ids = sorted({line["inventory_item_id"] for line in items})
        rows = list(
            InventoryItem.objects.select_for_update()
            .filter(id__in=ids, pharmacy=locked_pharmacy)
            .order_by("id")
        )
        by_id = {r.id: r for r in rows}

        # (c) Per-line validation — collect ALL failures, then raise once.
        failures = []
        for line in items:
            iid = line["inventory_item_id"]
            qty = line["qty"]
            row = by_id.get(iid)
            if row is None:
                # Unknown OR another pharmacy's item — indistinguishable on
                # purpose (no cross-pharmacy existence leak). available: 0.
                failures.append({"inventory_item_id": iid, "available": 0})
                continue
            if qty < 1:
                failures.append({"inventory_item_id": iid, "available": row.quantity})
                continue
            if row.quantity < qty:
                failures.append({"inventory_item_id": iid, "available": row.quantity})
        if failures:
            raise SaleValidationError(
                "insufficient stock",
                {"detail": "insufficient stock", "lines": failures},
                400,
            )

        # (d) Totals — Decimal end-to-end, ROUND_HALF_UP per line (never float).
        subtotal = Decimal("0.00")
        tax_total = Decimal("0.00")
        line_specs = []
        for line in items:
            row = by_id[line["inventory_item_id"]]
            qty = line["qty"]
            qd = Decimal(qty)
            line_net = money(qd * row.price)
            line_tax = money(qd * row.price * row.gst_percent / Decimal("100"))
            line_total = money(
                qd * row.price * (Decimal("1") + row.gst_percent / Decimal("100"))
            )
            subtotal += line_net
            tax_total += line_tax
            line_specs.append((row, qty, line_total))

        if discount < 0 or discount > subtotal + tax_total:
            raise SaleValidationError(
                "discount exceeds total", {"detail": "discount exceeds total"}, 400
            )
        grand_total = max(subtotal + tax_total - discount, Decimal("0.00"))

        # (e) Prescription link + fill (strictly before any decrement so a bad
        #     prescription rolls back with zero stock changes).
        prescription = None
        if prescription_id is not None:
            try:
                prescription = Prescription.objects.select_for_update().get(
                    pk=prescription_id, pharmacy=locked_pharmacy
                )
            except Prescription.DoesNotExist:
                raise SaleValidationError(
                    "prescription not found", {"detail": "prescription not found"}, 404
                )
            if prescription.status != PrescriptionStatus.PENDING:
                raise SaleValidationError(
                    "prescription already filled",
                    {"detail": "prescription already filled"},
                    409,
                )
            prescription.status = PrescriptionStatus.FILLED
            prescription.filled_by = user
            prescription.save(update_fields=["status", "filled_by"])

        # (f) F() decrement — validated >= qty under lock, so never negative.
        for row, qty, _line_total in line_specs:
            InventoryItem.objects.filter(pk=row.pk).update(
                quantity=F("quantity") - qty
            )

        # (g) Bill number under the pharmacy lock (unique=True is the backstop).
        seq = Sale.objects.filter(pharmacy=locked_pharmacy).count() + 1
        bill_number = f"INV-{locked_pharmacy.id}-{seq:05d}"

        # (h) Persist the Sale + snapshotted SaleItems.
        sale = Sale.objects.create(
            pharmacy=locked_pharmacy,
            bill_number=bill_number,
            prescription=prescription,
            created_by=user,
            customer_name=customer_name,
            customer_phone=customer_phone,
            payment_mode=payment_mode,
            subtotal=subtotal,
            tax_total=tax_total,
            discount=discount,
            grand_total=grand_total,
        )
        SaleItem.objects.bulk_create(
            [
                SaleItem(
                    sale=sale,
                    inventory_item=row,
                    item_name=row.name,
                    qty=qty,
                    unit_price=row.price,
                    gst_percent=row.gst_percent,
                    line_total=line_total,
                )
                for row, qty, line_total in line_specs
            ]
        )
    return sale
