# Job 7 — Pharmacy POS billing on web (Sale/SaleItem, atomic stock decrement, GST bill print)

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` — governing sections: §23 (all), §11.1 (Sale/SaleItem/gst_percent), §11.2 (sales endpoints), §18 stage 7, D11.
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant`
**All paths below are relative to the repo root unless absolute.**

---

## 1. Objective & scope

### Delivers

A working point-of-sale billing flow for the pharmacy role, on the **web SPA** (counter work = desktop surface, PRD §23):

- **Django:** `gst_percent` on `InventoryItem`; new `Sale` + `SaleItem` models with price/name/GST snapshots and `on_delete=PROTECT`; a `create_sale` service function that, in **one** `transaction.atomic()` block, locks rows, validates every line, decrements stock with `F()` expressions, computes `Decimal` totals with `ROUND_HALF_UP` (§23.2), allocates the bill number under lock, and links + fills a prescription when given; `POST /api/sales/`, `GET /api/sales/?date=`, `GET /api/sales/{id}/`, plus an additive `GET /api/sales/summary/?date=` — all scoped to the caller's own pharmacy.
- **Web SPA:** a new `Billing` view in the pharmacy portal (View enum + App.tsx branch + Sidebar entry, per repo conventions in `CLAUDE.md`), with debounced search against DRF `SearchFilter`, a keyboard-first cart, live totals panel, customer / payment / discount inputs, a printable `<Bill/>` component via `react-to-print`, per-line 400 error rendering, a Sales History view with reprint, pharmacy-dashboard revenue cards, and a Prescription-queue "Fill" handoff that pre-loads the billing cart.

### AUTH ASSUMPTION (explicit — read before implementing)

The web SPA still uses **mock login** until Job 8 (Clerk on web, PRD §22 item 1).

- **If Job 8 has landed** when this job is implemented: the API client (Task 6) obtains the token via Clerk's `getToken({ template: 'backend' })` and this section is moot.
- **If Job 8 has NOT landed** (expected): Task 6 builds `services/api.ts` around a **temporary dev token path, clearly marked `// TEMPORARY — remove in Job 8`**: the Bearer token is read from `localStorage.getItem('AS_DEV_TOKEN')`, falling back to `import.meta.env.VITE_DEV_JWT`. The client is *token-source agnostic* — it just sends `Authorization: Bearer <token>`. How the developer obtains the token depends on which backend auth has landed:
  - Django already on Clerk (Stage 1 / Job 1 landed): paste a Clerk JWT for the pharmacy demo user (from the Clerk dashboard session or a small script using `CLERK_SECRET_KEY`).
  - Django still on simplejwt (current repo state): `POST /api/auth/login/` with the seeded pharmacy user and paste the `access` token.
- The Billing view shows a small amber banner "DEV AUTH — token from localStorage" whenever the dev path is active, so it can never be mistaken for the shipped auth.
- Backend tests use `APIClient.force_authenticate(user=...)` so they pass identically under simplejwt and Clerk.

### OUT of scope

- Clerk sign-in on the web SPA (Job 8, §22 item 1).
- Rewiring FindDoctor / HealthRecords / dashboards other than the two pharmacy revenue cards (Job 8, §22 item 2). This job wires **only** what billing needs: inventory search, prescriptions queue read + fill handoff, sales endpoints.
- The mobile app pharmacy screens (`(pharmacy)/index.tsx`, `inventory.tsx`) — mobile is other jobs' scope.
- Any ERP/ledger/accounting features beyond §23 (D11: no Odoo/ERPNext/django-ledger/nexopos).
- Multi-currency, GST-inclusive pricing, HSN codes, e-invoicing — PRD defines flat GST-exclusive % only.
- Barcode-scanner hardware integration (the keyboard-first loop is barcode-*style*; a USB scanner that types + Enter will just work).
- Editing `gst_percent` from the web Inventory modal (Inventory.tsx is still mock-backed until Job 8; GST values come from the seed/default).

---

## 2. Dependencies

### Jobs that must land first

| Dependency | Why | If missing |
|---|---|---|
| Backend job that creates `pharmacy.Pharmacy` and adds `InventoryItem.pharmacy` FK + `Prescription.pharmacy` FK / `prescribed_by` (PRD §11.1, Stage 1/4 scope) | Sales are scoped to "own pharmacy"; line validation requires "item belongs to caller's pharmacy" (§23.3) | **Task 1 contains a guarded fallback**: if `Pharmacy` / the FKs are absent from `backend/pharmacy/models.py` at implementation time, create them in this job's migration exactly per §11.1 (`Pharmacy: name, city, pincode, user OneToOneField(User, null=True)`; `InventoryItem.pharmacy = FK(Pharmacy, null=True)`; `Prescription.pharmacy = FK(Pharmacy, null=True)`), and note it in the job's closing summary so the owning job can reconcile |
| Django auth (simplejwt today, Clerk after Stage 1) | API access | None — tests use `force_authenticate`; web client is token-source agnostic (see Auth Assumption) |
| Job 8 (Clerk on web) | Final web auth | Explicitly NOT required — dev token path above |

### PRD contracts consumed

- §11.1 model shapes (`Sale`, `SaleItem`, `gst_percent`), §11.2 rows `POST sales/`, `GET sales/?date=`, `GET sales/{id}/`, plus `existing prescriptions queue/fill/reject, inventory CRUD` scoping rule ("Inventory queryset scoped to own pharmacy").
- §23.2 totals math, §23.3 request/validation contract, §23.4 UI spec, §23.5 edge cases.
- Global camelCase JSON contract (`djangorestframework-camel-case`, already configured in `backend/config/settings.py`).

### PRD contracts produced

- `GET /api/sales/?date=today` consumed by the pharmacy dashboard cards (§23.4) — and, later, by the mobile pharmacy portal if it ever grows billing views.
- Prescription "fill via sale" behavior consumed by the doctor prescribe flow (prescription lifecycle completes).

---

## 3. Reuse map (PRD D11)

| Need | Existing library / package / OSS used instead of custom code | Used in task # |
|---|---|---|
| Print the bill (iframe printing, page breaks, print-only rendering) | **`react-to-print` v3** — replaces a hand-rolled hidden-iframe / `window.print()` + CSS hack | 9, 10 |
| Inventory typeahead search | **DRF `SearchFilter`** — already globally configured in `REST_FRAMEWORK.DEFAULT_FILTER_BACKENDS` and on `InventoryItemViewSet.search_fields`; frontend is a plain debounced `<input>`, **no search library** (no downshift/algolia/fuse) | 4, 8 |
| Money math | **Python stdlib `decimal.Decimal` + `ROUND_HALF_UP`** — server-authoritative; no money/tax library (single currency, flat GST %) | 2 |
| Client-side totals *preview* | Plain integer-paise arithmetic (`Math.round`), ~15 lines — no `decimal.js`/`big.js` dependency; server values are authoritative and the printed bill uses server strings only | 8 |
| Atomicity / row locking / race-safe decrement | **Django ORM** `transaction.atomic()`, `select_for_update()`, `F()` expressions — no custom locking | 2 |
| REST plumbing (routing, pagination, permissions, camelCase) | **DRF `ModelViewSet` + `DefaultRouter`**, existing `core.permissions.IsPharmacy`, existing `djangorestframework-camel-case` renderer/parser | 4 |
| Phone validation | **Django `RegexValidator`** on the serializer field | 3 |
| Date filtering on sales list | ORM `created_at__date` lookup (5 lines in `get_queryset`) — no extra `django-filter` FilterSet class needed | 4 |
| POS platform | **REJECTED** per §23.1: Odoo POS, ERPNext, django-ledger, nexopos — integration cost far exceeds the ~300-line custom core; the 2 models + 1 service + 1 screen ARE the integration | all |

Flagged tasks where a package replaces custom code: **Task 9 & 10** (`react-to-print`), **Task 4 & 8** (DRF `SearchFilter`), **Task 2** (`Decimal`/ORM primitives).

---

## 4. Task breakdown

> Backend Python: run everything with the project venv — `backend/.venv/Scripts/python.exe` (Windows). Commands below are written from the `backend/` directory as `python manage.py …`; substitute the venv interpreter.
> Frontend: `npm run dev` (Vite, `http://localhost:5173`), Django at `http://localhost:8000`.

---

### Task 1 — Models + migration: `gst_percent`, `Sale`, `SaleItem`

**Files**
- Modify: `backend/pharmacy/models.py`
- Create (generated): `backend/pharmacy/migrations/000X_gst_sale_saleitem.py` (via `makemigrations`)
- Modify: `backend/pharmacy/admin.py` (register `Sale`, `SaleItem` inline — read-only convenience)

**Steps**
1. **Prerequisite guard** (see §2): open `backend/pharmacy/models.py`. If `Pharmacy` / `InventoryItem.pharmacy` / `Prescription.pharmacy` do not exist yet, add them per §11.1 first (nullable FKs so the migration applies over existing rows). If they exist, skip.
2. Add to `InventoryItem`:
   ```python
   gst_percent = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("12.00"))
   ```
   (`from decimal import Decimal` at module top; §11.1: `DecimalField(4,2, default=12.00)`.)
3. Add `PaymentMode(models.TextChoices)`: `CASH = "cash"`, `UPI = "upi"`, `CARD = "card"`.
4. Add `Sale` exactly per §11.1:
   ```python
   class Sale(models.Model):
       pharmacy = models.ForeignKey("Pharmacy", on_delete=models.PROTECT, related_name="sales")
       bill_number = models.CharField(max_length=32, unique=True)   # INV-{pharmacy_id}-{seq:05d}
       prescription = models.ForeignKey(Prescription, null=True, blank=True, on_delete=models.SET_NULL, related_name="sales")
       created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sales_created")
       customer_name = models.CharField(max_length=150, blank=True)
       customer_phone = models.CharField(max_length=10, blank=True)
       payment_mode = models.CharField(max_length=10, choices=PaymentMode.choices, default=PaymentMode.CASH)
       subtotal = models.DecimalField(max_digits=12, decimal_places=2)
       tax_total = models.DecimalField(max_digits=12, decimal_places=2)
       discount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
       grand_total = models.DecimalField(max_digits=12, decimal_places=2)
       created_at = models.DateTimeField(auto_now_add=True)

       class Meta:
           ordering = ["-created_at"]
   ```
   (PRD does not name `on_delete` for `pharmacy`/`created_by`/`prescription`; chosen: PROTECT/PROTECT/SET_NULL — bills are immutable history and must never cascade-delete. Recorded in §Open questions.)
5. Add `SaleItem` per §11.1 — snapshots + PROTECT:
   ```python
   class SaleItem(models.Model):
       sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
       inventory_item = models.ForeignKey(InventoryItem, on_delete=models.PROTECT, related_name="sale_items")
       item_name = models.CharField(max_length=150)     # snapshot — bill survives rename/delete
       qty = models.PositiveIntegerField()
       unit_price = models.DecimalField(max_digits=10, decimal_places=2)   # snapshot
       gst_percent = models.DecimalField(max_digits=4, decimal_places=2)   # snapshot
       line_total = models.DecimalField(max_digits=12, decimal_places=2)   # server-computed
   ```
6. `python manage.py makemigrations pharmacy` then `python manage.py migrate`.
7. Register `Sale` in `admin.py` with a `SaleItem` `TabularInline` (all fields read-only).

**Verification**
```
cd backend
python manage.py makemigrations pharmacy   # exactly one new migration
python manage.py migrate                   # applies cleanly on existing db.sqlite3
python manage.py shell -c "from pharmacy.models import Sale, SaleItem, InventoryItem; print(InventoryItem._meta.get_field('gst_percent'))"
```
Expected: migration applies with no prompts (all new fields have defaults / are nullable); shell prints the `gst_percent` field.

**Edge cases**
- Existing `InventoryItem` rows get `gst_percent = 12.00` via default (no data migration needed).
- `bill_number` `unique=True` is the DB backstop for §23.5 "bill number collision … uniqueness DB-enforced as backstop".
- `SaleItem.inventory_item` PROTECT is the DB half of §23.5 "item deleted after being billed → old bills intact".

---

### Task 2 — `create_sale` service function (the transactional core)

**Files**
- Create: `backend/pharmacy/services.py`

**Steps**
1. Module constants: `TWO_PLACES = Decimal("0.01")`; helper `def money(x): return x.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)` (`from decimal import Decimal, ROUND_HALF_UP`).
2. Define two exception types the view maps to HTTP: `class SaleValidationError(Exception)` carrying `(detail: str, payload: dict, status: int)`.
3. `def create_sale(*, user, pharmacy, items, customer_name="", customer_phone="", payment_mode="cash", discount=Decimal("0"), prescription_id=None) -> Sale:` — `items` is the already-serializer-validated list of `{"inventory_item_id": int, "qty": int}`.
4. Reject duplicate `inventory_item_id`s in the payload with `SaleValidationError("duplicate items", …, 400)` (the cart UI merges duplicates client-side, so a duplicate here means a buggy/forged request).
5. Everything below inside **one** `with transaction.atomic():`
   a. **Lock the pharmacy row first** — `Pharmacy.objects.select_for_update().get(pk=pharmacy.pk)`. This single lock serializes all sales of one pharmacy: it is what makes the bill-number sequence "safe under the same lock" (§23.2) concrete. Lock order (pharmacy → inventory rows ascending id) is fixed everywhere → deadlock-free.
   b. `select_for_update()` all referenced inventory rows **ordered by id** (§23.3 step 1):
      ```python
      ids = sorted({line["inventory_item_id"] for line in items})
      rows = list(InventoryItem.objects.select_for_update()
                  .filter(id__in=ids, pharmacy=pharmacy).order_by("id"))
      by_id = {r.id: r for r in rows}
      ```
   c. **Per-line validation** (§23.3 step 2) — collect ALL failures, then raise once:
      - id not in `by_id` (unknown OR belongs to another pharmacy — indistinguishable on purpose, no existence leak): failure with `available: 0`.
      - `qty < 1`: failure (serializer already blocks this; re-checked here because the service is the security boundary).
      - `row.quantity < qty`: failure with `available: row.quantity`.
      Any failure → `raise SaleValidationError("insufficient stock", {"detail": "insufficient stock", "lines": [{"inventory_item_id": i, "available": a}, …]}, 400)`. The atomic block rolls back ⇒ **nothing decremented** (§23.5 "oversell blocked atomically").
   d. **Totals** (§23.2, per line, 2 places, ROUND_HALF_UP, `Decimal` end-to-end — `qty` is converted with `Decimal(qty)`, never float):
      ```python
      line_net  = money(Decimal(qty) * row.price)
      line_tax  = money(Decimal(qty) * row.price * row.gst_percent / Decimal("100"))
      line_total = money(Decimal(qty) * row.price * (Decimal("1") + row.gst_percent / Decimal("100")))
      subtotal  = sum of line_net;  tax_total = sum of line_tax
      ```
      Validate discount: `discount < 0` or `discount > subtotal + tax_total` → `SaleValidationError("discount exceeds total", {"detail": "discount exceeds total"}, 400)` (§23.3 validation; negative already blocked by serializer, re-checked).
      `grand_total = max(subtotal + tax_total - discount, Decimal("0.00"))`.
   e. **Prescription link + fill** (§23.3 step 3): if `prescription_id`:
      - `Prescription.objects.select_for_update().get(pk=prescription_id, pharmacy=pharmacy)` — `DoesNotExist` → `SaleValidationError("prescription not found", …, 404)`.
      - If `status != PrescriptionStatus.PENDING` → `SaleValidationError("prescription already filled", {"detail": "prescription already filled"}, 409)` (§23.5).
      - Set `status = FILLED`, `filled_by = user`, save.
   f. **F-expression decrement** (§23.3 step 3): per line
      `InventoryItem.objects.filter(pk=row.pk).update(quantity=F("quantity") - qty)` — validated ≥ qty above under lock, so it can never go negative.
   g. **Bill number under lock** (§23.2): `seq = Sale.objects.filter(pharmacy=pharmacy).count() + 1`; `bill_number = f"INV-{pharmacy.id}-{seq:05d}"`. Safe because step (a) serializes this pharmacy's sales; the model's `unique=True` is the backstop.
   h. Create `Sale`, then `SaleItem.objects.bulk_create([...])` with snapshots (`item_name=row.name`, `unit_price=row.price`, `gst_percent=row.gst_percent`, `line_total`).
   i. Return the `Sale` (view serializes it — the response IS the printable bill, §23.3 step 4).

**Verification**
```
cd backend
python manage.py shell -c "
from decimal import Decimal
from django.contrib.auth import get_user_model
from pharmacy.models import Pharmacy, InventoryItem
from pharmacy.services import create_sale
U = get_user_model(); u = U.objects.filter(role='pharmacy').first()
ph = Pharmacy.objects.filter(user=u).first()
it = InventoryItem.objects.filter(pharmacy=ph).first(); q0 = it.quantity
s = create_sale(user=u, pharmacy=ph, items=[{'inventory_item_id': it.id, 'qty': 2}])
it.refresh_from_db()
print(s.bill_number, s.grand_total, q0, '->', it.quantity)"
```
Expected: prints `INV-<id>-00001 <decimal> <q0> -> <q0-2>`. (Full behavior locked down by Task 5 tests.)

**Edge cases (this task)**
- Oversell / unknown item / foreign-pharmacy item → single 400, zero decrements (rollback).
- qty 0 / negative → 400 (defense-in-depth behind the serializer).
- Rounding: e.g. qty 1 × ₹10.01 × 5% GST → tax `0.5005` → `0.50`; qty 3 × ₹33.335 patterns must round HALF_UP per line, not on the aggregate.
- discount == subtotal+tax → grand_total exactly `0.00` (allowed); discount greater → 400.
- Prescription already filled → 409; prescription of another pharmacy → 404.
- Duplicate line ids → 400 "duplicate items".
- Two concurrent sales of the last unit: both block on the pharmacy/inventory locks; loser revalidates against the decremented quantity → per-line 400 (§23.5). Bill numbers can never collide (pharmacy-row lock).

---

### Task 3 — Serializers

**Files**
- Modify: `backend/pharmacy/serializers.py`

**Steps**
1. Add `"gst_percent"` to `InventoryItemSerializer.Meta.fields` (frontend needs it for the cart line and preview; renderer emits `gstPercent`).
2. `SaleItemSerializer(ModelSerializer)` — read-only: `id, inventory_item (PrimaryKeyRelatedField read-only → inventoryItem), item_name, qty, unit_price, gst_percent, line_total`.
3. `SaleSerializer(ModelSerializer)` — read-only bill representation:
   `id, bill_number, pharmacy (pk), pharmacy_name (CharField(source="pharmacy.name")), prescription (pk, may be null), customer_name, customer_phone, payment_mode, subtotal, tax_total, discount, grand_total, created_at, items (SaleItemSerializer(many=True))`.
   **Do not** set `COERCE_DECIMAL_TO_STRING=False` anywhere: DRF's default renders every Decimal as a **string** (`"grandTotal": "112.00"`) — this is the "serializer returns strings" half of the float-artifact edge case.
4. `SaleCreateSerializer(serializers.Serializer)` — input contract of §23.3:
   ```python
   class SaleLineSerializer(serializers.Serializer):
       inventory_item_id = serializers.IntegerField(min_value=1)
       qty = serializers.IntegerField(min_value=1)          # blocks 0 and negatives with a clean 400

   class SaleCreateSerializer(serializers.Serializer):
       items = SaleLineSerializer(many=True, allow_empty=False)   # empty cart → 400 (§23.3)
       customer_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
       customer_phone = serializers.CharField(required=False, allow_blank=True, default="",
           validators=[RegexValidator(r"^\d{10}$", message="phone must be 10 digits")])
       payment_mode = serializers.ChoiceField(choices=["cash", "upi", "card"], default="cash")
       discount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, default=Decimal("0"))
       prescription_id = serializers.IntegerField(required=False, allow_null=True, default=None)
   ```
   Note: `allow_blank=True` + the regex validator conflict on empty string — set the validator inside a `validate_customer_phone` method instead: `if value and not re.fullmatch(r"\d{10}", value): raise ValidationError(...)` (phone is optional; **if present** must match `^\d{10}$`, §23.3).
   The global `CamelCaseJSONParser` converts incoming `inventoryItemId`/`customerPhone`/`prescriptionId` to snake_case automatically — the web client sends camelCase.

**Verification**
```
cd backend && python manage.py test pharmacy -v 1   # existing tests still green
python manage.py shell -c "from pharmacy.serializers import SaleCreateSerializer;
s = SaleCreateSerializer(data={'items': []}); print(s.is_valid(), s.errors)"
```
Expected: `False {'items': [...non_empty...]}`.

**Edge cases**
- `qty: 0`, `qty: -3` → field-level 400 before the service runs.
- `discount: -5` → field-level 400.
- `customerPhone: "12345"` → 400 `phone must be 10 digits`; `""`/absent → OK.
- `items: []` → 400.
- Decimal fields parse from JSON numbers **or** strings; totals in responses are strings.

---

### Task 4 — SaleViewSet, URLs, inventory scoping + in-stock filter

**Files**
- Modify: `backend/pharmacy/views.py`
- Modify: `backend/pharmacy/urls.py`

**Steps**
1. Helper in `views.py`: `def _own_pharmacy(request)` → `Pharmacy.objects.filter(user=request.user).first()`; if `None`, raise `PermissionDenied("no pharmacy linked to this account")` (403).
2. `SaleViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet)` — deliberately no update/delete: **bills are immutable** (§23.2).
   - `permission_classes = [IsPharmacy]` (§23.5 "non-pharmacy role → 403"; `core/permissions.py` already has `IsPharmacy`).
   - `serializer_class = SaleSerializer`.
   - `get_queryset`: `Sale.objects.filter(pharmacy=_own_pharmacy(self.request)).prefetch_related("items").order_by("-created_at")`; then apply `?date=`:
     ```python
     d = self.request.query_params.get("date")
     if d == "today": qs = qs.filter(created_at__date=timezone.localdate())
     elif d: qs = qs.filter(created_at__date=d)   # invalid format → ValidationError → 400
     ```
     Own-pharmacy scoping in the queryset makes cross-pharmacy `GET /api/sales/{id}/` a **404** (never leaks another pharmacy's bill).
   - `create()`: validate with `SaleCreateSerializer`; call `services.create_sale(user=request.user, pharmacy=_own_pharmacy(request), **validated)`; catch `SaleValidationError` → `Response(e.payload, status=e.status)` (the camelCase renderer converts `inventory_item_id` → `inventoryItemId` in the error `lines`); success → `Response(SaleSerializer(sale).data, status=201)`.
   - `@action(detail=False, methods=["get"]) def summary(self, request)`: same queryset+date filter, returns `{"count": qs.count(), "revenue": qs.aggregate(r=Sum("grand_total"))["r"] or Decimal("0.00")}` — additive endpoint for the dashboard cards (avoids the pagination-truncated client-side sum; see Open questions).
3. `InventoryItemViewSet` changes:
   - **Own-pharmacy scoping** (§11.2 "Inventory queryset scoped to own pharmacy"; job edge case "search returns items from another pharmacy (must not)"): override `get_queryset` — pharmacy role → `filter(pharmacy=_own_pharmacy(request))`; doctor role → unfiltered read (doctors check stock across pharmacies per §11.2 `pharmacies/stock/`; keep current read behavior).
   - **In-stock filter** for the POS typeahead: if `self.request.query_params.get("in_stock") == "1"` → `.filter(quantity__gt=0)`. (Query params are not camelized; the web client sends `in_stock=1` literally.)
   - **PROTECT-friendly destroy**: override `destroy()`; wrap `super().destroy()` in `try/except ProtectedError` → `Response({"detail": "item has recorded sales and cannot be deleted"}, status=409)` (turns the §23.5 PROTECT guarantee into a clean API error instead of a 500).
4. `urls.py`: `router.register("sales", SaleViewSet, basename="sale")`. Routes materialize as `POST /api/sales/`, `GET /api/sales/`, `GET /api/sales/{id}/`, `GET /api/sales/summary/` (config/urls.py already mounts `pharmacy.urls` under `/api/`).

**Verification**
```
cd backend && python manage.py runserver
# in another shell, with a pharmacy-user token TOKEN:
curl -s -X POST http://localhost:8000/api/sales/ -H "Authorization: Bearer %TOKEN%" -H "Content-Type: application/json" -d "{\"items\":[{\"inventoryItemId\":1,\"qty\":1}]}"
curl -s "http://localhost:8000/api/sales/?date=today" -H "Authorization: Bearer %TOKEN%"
curl -s "http://localhost:8000/api/inventory/?search=para&in_stock=1" -H "Authorization: Bearer %TOKEN%"
```
Expected: 201 with full camelCase bill JSON (`billNumber`, `items[]`, string decimals); list shows the bill; inventory search returns only in-stock items of the caller's pharmacy. Also: `http://localhost:8000/api/docs/` shows the `sales` tag with 4 operations.

**Edge cases**
- Doctor/patient token on any `/api/sales/*` → 403.
- Pharmacy user without a `Pharmacy` row → 403 with clear detail.
- `GET /api/sales/999/` (another pharmacy's bill) → 404.
- `?date=not-a-date` → 400, not 500.
- Deleting a billed inventory item via `DELETE /api/inventory/{id}/` → 409, bill unaffected.

---

### Task 5 — Backend test suite

**Files**
- Create: `backend/pharmacy/tests_sales.py` (discovered by the default `test*.py` pattern; keeps `tests.py` untouched)

**Steps**
Common `setUp`: two pharmacy users + `Pharmacy` rows (A, B); items in A (`Paracetamol` qty 100 price `10.00` gst `12.00`; `Azithro` qty 1 price `99.99` gst `5.00`), item in B; one pending `Prescription` for pharmacy A. Authenticate with `self.client.force_authenticate(user=...)` (auth-stack agnostic — see §1). Full test list in §6.

Implementation notes:
- The concurrency test uses `TransactionTestCase` + two `threading.Thread`s each posting the last unit, joined, asserting exactly one 201 and one 400; decorate with `@unittest.skipUnless(connection.vendor == "postgresql", "select_for_update needs postgres")` — on the default SQLite dev DB it skips; it runs under docker-compose Postgres (`DATABASE_URL` set). A deterministic sequential variant (sale 1 buys the last unit, sale 2 gets 400 `available: 0`) always runs on both vendors.
- Rounding test uses price `10.01`, gst `5.00`, qty 1 → `tax_total == Decimal("0.50")` (0.5005 → HALF_UP at 2 places → 0.50) and price `10.03`, gst `5.00` → tax `0.5015` → `0.50`; plus a case that half-up actually rounds up: price `10.10`, gst `5.00` → `0.505` → `0.51`.

**Verification**
```
cd backend
python manage.py test pharmacy -v 2
```
Expected: all pre-existing `InventoryTests` still pass + every §6 test passes (concurrency test `skipped` on SQLite, `ok` when run with `DATABASE_URL` pointing at the compose Postgres).

**Edge cases** — the tests ARE the edge cases; see §6 for the complete enumeration.

---

### Task 6 — Web API client (`services/api.ts`) with the explicit auth assumption

**Files**
- Create: `services/api.ts`

**Steps**
1. Base URL: `const API_BASE = import.meta.env.VITE_DJANGO_URL ?? "http://localhost:8000";`
2. Token source (see §1 Auth Assumption), all in one clearly-marked function:
   ```ts
   // TEMPORARY — remove in Job 8 (Clerk on web). Token-source agnostic Bearer.
   export const getAuthToken = (): string | null =>
     localStorage.getItem("AS_DEV_TOKEN") ?? (import.meta.env.VITE_DEV_JWT || null);
   export const devAuthActive = () => true; // flips to !clerkLoaded in Job 8
   ```
3. `async function api<T>(path: string, init?: RequestInit): Promise<T>` — attaches `Authorization: Bearer`, `Content-Type: application/json`, throws a typed `ApiError { status: number; body: any }` on non-2xx (body parsed as JSON when possible) so callers can read the per-line `lines` payload of a 400.
4. Typed helpers used by later tasks:
   `searchInventory(q: string)`, `createSale(payload: SaleCreatePayload)`, `listSales(date?: string)`, `getSale(id: number)`, `salesSummary(date: string)`, `listPendingPrescriptions()`, plus exported TS interfaces `SaleLine`, `SaleCreatePayload`, `ApiSale`, `ApiSaleItem`, `ApiInventoryItem` (with `gstPercent: string`, `price: string` — **strings**, matching the Decimal-as-string contract).

**Verification**
- `npm run build` — compiles clean.
- In the browser console on `npm run dev`: `localStorage.setItem('AS_DEV_TOKEN', '<token>')`, reload, then from the Billing view (after Task 8) a search hits `GET /api/inventory/?search=…` with the Bearer header (check Network tab: 200, not 401).

**Edge cases**
- Missing token → `ApiError(status: 0/401)`; Billing renders "Sign-in token missing — see DEV AUTH note" instead of crashing.
- Non-JSON error bodies (e.g., HTML 500) don't throw during parse (guarded `try`).

---

### Task 7 — View enum, App.tsx branches, Sidebar entries

**Files**
- Modify: `types.ts`
- Modify: `App.tsx`
- Modify: `components/shell/Sidebar.tsx`

**Steps**
1. `types.ts` — extend the `View` enum's Pharmacy block: `Billing = 'billing'`, `SalesHistory = 'sales-history'`; add to `VIEW_LABELS`: `Billing → 'Billing (POS)'`, `SalesHistory → 'Sales History'`.
2. `types.ts` — extend `InventoryItem` with `gstPercent?: string` (optional to avoid breaking mock data), and add `BillingPrefill` type: `{ prescriptionId: number; medication: string; qty: number; patientName?: string }`.
3. `App.tsx` — per the repo's enum-routing convention (CLAUDE.md "Add a New Screen"):
   - `const [billingPrefill, setBillingPrefill] = useState<BillingPrefill | null>(null);`
   - In `renderView()` pharmacy section:
     ```tsx
     case View.Billing:
       return <Billing t={t} prefill={billingPrefill} onPrefillConsumed={() => setBillingPrefill(null)} />;
     case View.SalesHistory:
       return <SalesHistory t={t} />;
     ```
   - Pass to the queue: `<PrescriptionQueue t={t} onFill={(p) => { setBillingPrefill(p); go(View.Billing); }} />`.
4. `components/shell/Sidebar.tsx` — pharmacy nav group (currently `View.Inventory` + `View.PrescriptionQueue` around lines 55–60): add `{ view: View.Billing, icon: 'doc' }` and `{ view: View.SalesHistory, icon: 'records' }` (reuse existing icon names present in the map; verify against `components/ui/Icons.tsx`).

**Verification**
- `npm run build` passes (exhaustive `VIEW_LABELS: Record<View, string>` forces the label entries — a missing one is a compile error, which is the point).
- `npm run dev` → login as pharmacy (mock login) → sidebar shows "Billing (POS)" and "Sales History"; clicking each renders the new views (placeholder until Tasks 8/10).

**Edge cases**
- Non-pharmacy roles never see the entries (sidebar groups are role-keyed).
- Direct enum navigation to `View.Billing` without prefill renders an empty cart (prefill is optional).

---

### Task 8 — `Billing.tsx`: keyboard-first POS screen

**Files**
- Create: `components/pharmacy/Billing.tsx`
- Modify (styles, if needed): `components/styles/roles.css` (reuse existing `card`, `tbl`, `btn`, `search-panel` classes first; add only what's missing)

**Steps**
1. **Layout**: two-column — left: search + cart table; right: sticky totals panel. Reuse `content-inner fade-up`, `page-head`, `card panel`, `tbl` classes from Inventory.tsx for visual consistency.
2. **Search (debounced, DRF SearchFilter)**: autofocused `<input>`; `useEffect` with 200 ms `setTimeout` debounce (§23.4) calling `searchInventory(q)` → `GET /api/inventory/?search=<q>&in_stock=1`. Render a dropdown of ≤8 results (name, brand, qty on hand, price). Empty query → no request.
3. **Keyboard-first loop** (§23.4 "barcode-style fast entry loop back to search"):
   - `Enter` in the search box adds the highlighted (default: top) result; `ArrowDown`/`ArrowUp` move the highlight; `Escape` clears.
   - After add: input clears and **refocuses** — type-Enter-type-Enter never touches the mouse.
   - Adding an item already in the cart increments its qty (clamped to stock) instead of a duplicate row — guarantees the server never sees duplicate `inventoryItemId`s.
4. **Cart table**: columns name / qty (number input) / unit price / GST % / line total / remove (×). Qty input `onChange`: parse int; `NaN`, `0`, or negative → snap to `1`; `> stock` → **clamp to stock and show an inline warning** "only N in stock" (§23.5 "qty edited above stock in UI → clamped + warned"). Stock ceiling = `quantity` from the search result snapshot.
5. **Totals panel** (client **preview only** — server is authoritative): compute in **integer paise** to kill float artifacts:
   ```ts
   const paise = (s: string) => Math.round(parseFloat(s) * 100);         // price string -> int
   lineNet  = qty * paise(price);
   lineTax  = Math.round(lineNet * parseFloat(gstPercent) / 100);        // HALF_UP for positives
   ```
   Sum ints, render with `(v / 100).toFixed(2)`. Under the grand total, a muted note: "final amounts computed by server".
   Inputs: discount (number, min 0), payment mode (`cash | upi | card` select, default cash), customer name (text), customer phone (text, client-checked against `^\d{10}$` when non-empty, error hint inline).
6. **Save & Print** (§23.4):
   - Guard: `const inFlight = useRef(false);` — `if (inFlight.current) return;` + `disabled={saving || cart.length === 0}` on the button; set `inFlight` before the POST, clear in `finally`. This is the **idempotency guard against rapid double-click** — one click, one sale.
   - `createSale({ items: cart.map(l => ({inventoryItemId, qty})), customerName, customerPhone, paymentMode, discount, prescriptionId })`.
   - **201** → store the returned bill JSON in state, switch the screen into "bill saved" mode rendering `<Bill/>` (Task 9) with a Print button auto-triggered once; toast `Bill INV-… saved` (reuse `useToast`). "New sale" button resets the cart.
   - **400 with `lines`** → map `inventoryItemId → available` onto cart rows: red inline message "only {available} available" per failing row, clamp that row's qty to `available` (remove the row if 0); other rows untouched; nothing was decremented server-side. Generic `detail`-only 400s (discount, phone, duplicate) render as a form-level error banner.
   - **409** (prescription already filled) → banner "Prescription was already filled — remove the link or start a new sale", keep cart.
   - Network failure / 401 → banner with the DEV AUTH hint (Task 6).
7. **Prefill consumption** (from Task 12): on mount with `prefill` prop — call `searchInventory(prefill.medication)`, pick a case-insensitive exact name match, else the top result; found → seed the cart with `qty = prefill.qty` (clamped to stock, warned if clamped) and pin `prescriptionId` (shown as a removable chip "Rx #id — {patientName}"); not found/out of stock → amber banner "'{medication}' not found in stock — add manually", `prescriptionId` chip still pinned. Call `onPrefillConsumed()` after applying.
8. DEV AUTH banner per §1 when `devAuthActive()`.

**Verification**
Manual (backend running, seeded, token in localStorage):
1. Pharmacy portal → Billing. Type `para` → dropdown appears after ~200 ms (Network tab: one request per pause, not per keystroke).
2. Press Enter twice on two different searches → 2 cart rows; focus back in search both times; mouse untouched.
3. Set qty of a row above stock → clamps + warning. Type `0` → snaps to 1.
4. Set discount > total preview → Save returns 400 banner "discount exceeds total".
5. Valid sale → Save & Print → print dialog opens with the rendered bill; **cancel the dialog** → bill still on screen with bill number (sale persisted — confirm row in Sales History), Print button re-triggers.
6. Double-click Save rapidly → exactly **one** POST in the Network tab, one bill created.
7. Re-search the sold item → quantity visibly reduced.

**Edge cases**
- Empty cart → Save disabled (and server would 400 anyway).
- qty typed as 0/negative → snapped to 1 client-side; server field validation is the backstop.
- Search results can only ever contain own-pharmacy items (server scoping, Task 4) — the UI adds no pharmacy filtering of its own and must not need to.
- Float artifacts: all preview math in integer paise; printed bill uses server strings verbatim.
- Per-line 400 rendering; print-dialog cancel; double-click — all covered above.

---

### Task 9 — `Bill.tsx` printable component + `react-to-print`

**Files**
- Modify: `package.json` (dependency)
- Create: `components/pharmacy/Bill.tsx`

**Steps**
1. `npm i react-to-print@^3.0.2` (v3 supports React 19; D11 reuse — replaces custom iframe/print CSS plumbing).
2. `Bill.tsx` — pure presentational, props: `{ sale: ApiSale }`, `React.forwardRef<HTMLDivElement>` (react-to-print v3 uses `contentRef`). Renders, from **server strings only** (never client preview values):
   - Header: `sale.pharmacyName`, "TAX INVOICE", `sale.billNumber`, `new Date(sale.createdAt).toLocaleString()`.
   - Customer block: name/phone when present; payment mode; `Rx #` when `prescription` non-null.
   - Line table: item name (snapshot), qty, unit price, GST %, line total.
   - Totals split (§23.2/§23.4): Subtotal / GST / Discount (only when non-zero) / **Grand total**.
   - Footnote (verbatim §23.4): "prices exclusive of GST".
3. Print styling: the bill renders on white with black text regardless of app theme (inline styles / a `bill-print` class + `@media print` rules in the component's own `<style>`), width `80mm`-friendly but fine on A4; numbers in the mono font var.
4. Usage in Billing.tsx (Task 8) and SalesHistory.tsx (Task 10):
   ```tsx
   const billRef = useRef<HTMLDivElement>(null);
   const handlePrint = useReactToPrint({ contentRef: billRef, documentTitle: sale.billNumber });
   ```
   Auto-fire once after a 201; button re-fires for reprint.

**Verification**
- `npm run build` clean.
- Manual: complete a sale → dialog shows pharmacy name, bill number `INV-<pid>-00001` format, per-line GST, totals split matching the server response body (compare with the 201 JSON in the Network tab digit-for-digit), footnote present. Print-to-PDF produces a legible single page.

**Edge cases**
- Print dialog cancelled → component stays mounted; sale already saved (POST happened first) — reprint always available (§ job requirement).
- Discount `0.00` row hidden; customer block hidden when both fields blank.
- Long item names wrap without breaking the totals column.

---

### Task 10 — `SalesHistory.tsx`: today's list, revenue total, reprint

**Files**
- Create: `components/pharmacy/SalesHistory.tsx`

**Steps**
1. On mount: `listSales('today')` + `salesSummary('today')`. Date input (default today, `<input type="date">`) refetches both.
2. Header stat row: "{count} bills — ₹{revenue}" from the summary endpoint (not a client-side page sum — pagination-safe).
3. Table (`tbl` class): bill number, time, customer, payment mode, grand total, items count, Reprint button.
4. Reprint: `getSale(id)` → render `<Bill/>` in a modal (same overlay pattern as `InventoryModal`) → `useReactToPrint`. Fetching fresh via `GET /api/sales/{id}/` proves the §23.5 guarantee "reprint identical after inventory changes" — the response is built from SaleItem snapshots, so it cannot drift.
5. Empty state: "No sales for this date." Pagination: render DRF `results` and a "Load more" using `next` when present (PAGE_SIZE 50).

**Verification**
Manual: make 2 sales in Billing → open Sales History → both rows listed, revenue equals the sum of the two grand totals; rename + reprice the sold inventory item via Django admin (`/admin/`) → Reprint the first bill → identical names/prices/totals as the original print.

**Edge cases**
- Reprint after item rename/price change/deletion attempt → identical bill (snapshots + PROTECT).
- Date with no sales → count 0, revenue `0.00`, empty table.
- 51+ bills in a day → "Load more" works, revenue card still correct (summary endpoint, not page sum).

---

### Task 11 — Pharmacy dashboard revenue cards

**Files**
- Modify: `components/PharmacyDashboard.tsx`

**Steps**
1. `useEffect` on mount: `salesSummary('today')` → local state `{count, revenue}`; on error (no token / API down) render `—` with a muted "connect API" hint instead of breaking the existing mock-driven cards.
2. Extend the existing `stat-grid` with two `StatCard`s (existing component): **"Today's Bills"** (`value = count`, icon `doc`, foot "sales today") and **"Today's Revenue"** (`value = ₹{revenue}`, icon existing currency/activity icon, tone `ok`). Both cards `onClick`/CTA → `setActiveView(View.SalesHistory)`.
3. Change grid class `cols-3` → the existing wider variant (or let it wrap) so 5 cards lay out cleanly.

**Verification**
Manual: after making sales, open the pharmacy dashboard → cards show the same numbers as Sales History header; with the token removed from localStorage → cards degrade to `—` without a console crash.

**Edge cases**
- API unreachable → graceful degrade (dashboard is the pharmacy landing view; it must never white-screen).
- Zero sales → `0` / `₹0.00`, not blank.

---

### Task 12 — Prescription queue "Fill" → prefilled billing cart

**Files**
- Modify: `components/pharmacy/PrescriptionQueue.tsx`
- (Uses `BillingPrefill` + `onFill` prop wired in Task 7.)

**Steps**
1. Add prop `onFill?: (p: BillingPrefill) => void`.
2. **Minimal real-data wiring** (only the slice billing needs; full queue rewiring stays Job 8): on mount try `listPendingPrescriptions()` → `GET /api/prescriptions/?status=pending`; map API rows (`id, patientName, medication, dosage, quantity, doctorName, status`) into the card list. On failure (no token/offline) keep the existing `seed` mock **with a visible banner** "Demo data — billing from queue disabled", and hide the Fill button on mock rows (mock ids aren't real prescription PKs; sending one would 404).
3. Replace the mock status ladder for API-backed rows with the real lifecycle: a **"Fill & Bill"** primary button → `onFill({ prescriptionId: rx.id, medication: rx.medication, qty: rx.quantity, patientName: rx.patientName })` (App.tsx then navigates to Billing with the prefill — Task 7/8); keep "Reject" calling the existing `POST /api/prescriptions/{id}/reject/`.
4. After a sale that carried `prescriptionId` succeeds, the server marks it FILLED (Task 2); returning to the queue refetches, and the row is gone from `status=pending`.

**Verification**
Manual: create a pending prescription (Django admin or shell) for the demo pharmacy → queue shows it → "Fill & Bill" → Billing opens with the medication in the cart at the prescribed qty and an "Rx #id" chip → Save & Print → back to queue → prescription no longer pending; Django admin shows `status=filled`, `filled_by` set, and the Sale row has `prescription` linked.

**Edge cases**
- Prescribed medication not in stock / name unmatched → Billing shows the amber "not found" banner, chip retained, pharmacist resolves manually (Task 8 step 7).
- Second fill attempt of the same prescription (e.g., two tabs) → server 409 "prescription already filled" rendered as a banner (Task 8 step 6).
- Prescribed qty > stock → prefilled qty clamped + warned.

---

### Task 13 — Seed data for demoability

**Files**
- Modify: `backend/accounts/management/commands/seed_demo.py`

**Steps**
1. Guarded additions (idempotent `get_or_create`; do not fight the Stage-1 job's seed v2 if it already landed — check for existing `Pharmacy` rows first):
   - Ensure the demo pharmacy user has a `Pharmacy` row (name "Arogya Pharmacy", city matching the demo patient's city).
   - Link all seeded `InventoryItem`s to it; set varied `gst_percent` values (`5.00`, `12.00`, `18.00`) across items so bills visibly exercise mixed GST rates.
   - One pending `Prescription` linked to that pharmacy whose `medication` exactly matches a stocked item name (drives the Task 12 demo).
2. Print a summary line: pharmacy id, item count, pending-rx id.

**Verification**
```
cd backend && python manage.py seed_demo
python manage.py shell -c "from pharmacy.models import *; print(Pharmacy.objects.count(), InventoryItem.objects.filter(pharmacy__isnull=False).count(), Prescription.objects.filter(status='pending').count())"
```
Expected: ≥1 pharmacy, all items linked, ≥1 pending prescription. Running `seed_demo` twice creates no duplicates.

**Edge cases**
- Re-run idempotency; coexistence with the Stage-1 seed v2 (§11.3) if it landed first.

---

## 5. Edge-case catalog

§23.5 list **verbatim** first, then the job-specific additions.

| # | Case | Expected behavior | Covered by task # |
|---|---|---|---|
| 1 | Oversell blocked atomically (nothing partially decremented) | Single 400 `{"detail":"insufficient stock","lines":[…]}`; transaction rollback ⇒ zero decrements | 2, 5 (T3, T4) |
| 2 | Two concurrent sales of the last unit → exactly one succeeds, other gets per-line 400 | Loser blocks on locks, revalidates, gets 400 with `available` | 2, 5 (T14a/b) |
| 3 | Qty edited above stock in UI → clamped + warned | Cart input clamps to stock, inline "only N in stock" | 8 |
| 4 | Discount > total → 400 | 400 `{"detail":"discount exceeds total"}`; form-level banner in UI | 2, 3, 5 (T9), 8 |
| 5 | Item deleted after being billed → old bills intact (PROTECT + snapshots) | DB PROTECT; API `DELETE` → 409; bill fields come from SaleItem snapshots | 1, 4, 5 (T21, T22), 10 |
| 6 | Reprint identical after inventory changes | `GET /api/sales/{id}/` serializes snapshots only → byte-identical bill | 10, 5 (T21) |
| 7 | Sale while prescription already filled → 409 | 409 `{"detail":"prescription already filled"}`; banner in Billing | 2, 5 (T20), 8, 12 |
| 8 | Non-pharmacy role → 403 | `IsPharmacy` on the whole SaleViewSet | 4, 5 (T18) |
| 9 | Bill number collision under concurrency → impossible by construction (allocated under lock), uniqueness DB-enforced as backstop | Pharmacy-row `select_for_update` serializes numbering; `unique=True` backstop | 1, 2, 5 (T12, T13, T14) |
| 10 | qty typed as 0 or negative | UI snaps to 1; serializer `min_value=1` → 400; service re-checks | 3, 5 (T5, T6), 8 |
| 11 | Search returns items from another pharmacy (must not) | Inventory queryset scoped to own pharmacy for pharmacy role; foreign item in a sale payload → 400 `available: 0`, no existence leak | 4, 5 (T15, T16) |
| 12 | Float artifacts in totals | `Decimal` end-to-end server-side (ROUND_HALF_UP per line); DRF serializes decimals as **strings**; client preview in integer paise; printed bill uses server strings only | 2, 3, 5 (T2, T24), 8, 9 |
| 13 | Printing dialog cancelled | Sale saved BEFORE print fires (POST → 201 → print); bill stays on screen; reprint in history | 8, 9, 10 |
| 14 | Duplicate rapid double-click on Save | `useRef` in-flight guard + disabled button ⇒ one POST; server duplicate-line rejection as extra hardening | 8, 2 |
| 15 | Empty cart | Save disabled in UI; `allow_empty=False` → 400 | 3, 5 (T7), 8 |
| 16 | customerPhone present but not 10 digits | 400 "phone must be 10 digits"; inline hint client-side | 3, 5 (T11), 8 |
| 17 | Duplicate `inventoryItemId` lines in one payload | UI merges into one row; server 400 "duplicate items" | 2, 8 |
| 18 | discount == subtotal+tax | Allowed; `grand_total = 0.00` | 2, 5 (T10) |
| 19 | Cross-pharmacy `GET /api/sales/{id}/` | 404 (queryset scoping) | 4, 5 (T17) |
| 20 | Prefill medication not in stock / name unmatched | Amber banner, Rx chip retained, manual resolution | 8, 12 |
| 21 | API down / token missing on web | Banners + dashboard graceful degrade; no white screen | 6, 8, 11, 12 |
| 22 | >50 sales in a day (pagination) | History "Load more"; revenue from `summary` endpoint, not page sum | 4, 10, 11 |

---

## 6. Test plan

### Unit/integration tests — `backend/pharmacy/tests_sales.py`

Run: `cd backend && python manage.py test pharmacy -v 2` (concurrency test additionally under compose Postgres: set `DATABASE_URL`, re-run).

| # | Test name | Asserts |
|---|---|---|
| T1 | `test_create_sale_happy_path` | 201; stock decremented by qty; response contains `billNumber`, nested `items`, snapshots equal current name/price/gst |
| T2 | `test_totals_rounding_half_up` | price 10.01/gst 5 → tax `"0.50"`; price 10.10/gst 5 → tax `"0.51"` (rounds up); `lineTotal`, `subtotal`, `taxTotal`, `grandTotal` match §23.2 formulas with per-line HALF_UP |
| T3 | `test_oversell_rejected_atomically` | 2-line sale, line 2 over stock → 400; **line 1's stock unchanged** (rollback); response `{"detail":"insufficient stock","lines":[{"inventoryItemId":…,"available":…}]}` |
| T4 | `test_insufficient_stock_response_shape` | 400 body keys are camelCase `inventoryItemId`/`available`; only failing lines listed |
| T5 | `test_qty_zero_rejected` | `qty: 0` → 400 field error; no Sale created; stock unchanged |
| T6 | `test_qty_negative_rejected` | `qty: -3` → 400; no decrement |
| T7 | `test_empty_items_rejected` | `items: []` → 400 |
| T8 | `test_discount_negative_rejected` | `discount: -5` → 400 |
| T9 | `test_discount_exceeds_total_rejected` | discount = total + 0.01 → 400 `"discount exceeds total"` |
| T10 | `test_discount_equal_total_grand_zero` | discount == subtotal+tax → 201, `grandTotal == "0.00"` |
| T11 | `test_customer_phone_validation` | `"12345"` → 400; `"9876543210"` → 201; omitted/blank → 201 |
| T12 | `test_bill_number_format_and_sequence` | first sale `INV-{pid}-00001`, second `INV-{pid}-00002`; other pharmacy restarts at `00001` |
| T13 | `test_bill_number_unique_constraint` | direct ORM duplicate `bill_number` raises `IntegrityError` (DB backstop) |
| T14a | `test_last_unit_sequential` | sale A takes last unit (201); sale B same item → 400 `available: 0` |
| T14b | `test_last_unit_concurrent` *(TransactionTestCase, skipped unless postgres)* | two threads POST simultaneously → exactly one 201, one 400; final stock 0; two distinct bill numbers never issued |
| T15 | `test_cross_pharmacy_item_in_sale_rejected` | pharmacy A sale referencing pharmacy B's item id → 400, `available: 0`, B's stock unchanged |
| T16 | `test_inventory_search_scoped_to_own_pharmacy` | pharmacy A `GET /api/inventory/?search=…` never returns B's items; `in_stock=1` excludes qty-0 items |
| T17 | `test_sales_scoping` | A's list omits B's sales; `GET /api/sales/{B's id}/` as A → 404 |
| T18 | `test_non_pharmacy_role_403` | doctor and patient tokens: POST/GET list/GET detail/summary all → 403 |
| T19 | `test_prescription_link_marks_filled` | sale with `prescriptionId` → 201; prescription `status=filled`, `filled_by=caller`; `sale.prescription` set |
| T20 | `test_prescription_already_filled_409` | second sale with same `prescriptionId` → 409; **no stock decremented** by the failed attempt |
| T20b | `test_prescription_other_pharmacy_404` | `prescriptionId` belonging to pharmacy B → 404; nothing decremented |
| T21 | `test_snapshots_survive_item_changes` | after sale: rename item + change price + gst → `GET /api/sales/{id}/` still returns original `itemName`/`unitPrice`/`gstPercent`/totals |
| T22 | `test_billed_item_delete_protected` | `DELETE /api/inventory/{id}/` on a billed item → 409; item still exists; bill intact |
| T23 | `test_date_filter` | `?date=today` returns today's only; `?date=<yesterday ISO>` returns none; `?date=garbage` → 400 |
| T24 | `test_decimals_serialized_as_strings` | `grandTotal`/`subtotal`/`taxTotal`/`unitPrice` are JSON **strings** in list/detail/create responses |
| T25 | `test_summary_endpoint` | after two sales: `GET /api/sales/summary/?date=today` → `{"count": 2, "revenue": "<exact sum>"}`; scoped per pharmacy |
| T26 | `test_gst_percent_default` | newly created InventoryItem → `gst_percent == Decimal("12.00")`; appears as `gstPercent` in `GET /api/inventory/` |
| T27 | `test_duplicate_line_ids_rejected` | payload with the same `inventoryItemId` twice → 400 "duplicate items"; nothing decremented |
| T28 | `test_sale_immutable_methods` | `PUT/PATCH/DELETE /api/sales/{id}/` → 405 |

(Web SPA has no test harness per CLAUDE.md "No test suite configured yet" — web behavior is locked by the manual script below and `npm run build` type-checking.)

### Manual test script (click-through)

Prereqs: `cd backend && python manage.py migrate && python manage.py seed_demo && python manage.py runserver`; `npm i && npm run dev`; obtain a pharmacy token per §1 and `localStorage.setItem('AS_DEV_TOKEN', '<token>')` in the browser console at `http://localhost:5173`.

1. Log in via the mock login as the pharmacy user → pharmacy dashboard loads; **expect** two new cards "Today's Bills: 0" / "Today's Revenue: ₹0.00".
2. Sidebar → "Billing (POS)"; **expect** autofocused search + DEV AUTH banner.
3. Type `para`; **expect** dropdown ≤ ~400 ms after you stop typing; only in-stock, own-pharmacy items.
4. Press Enter; **expect** item in cart qty 1, search cleared and refocused.
5. Add a second item (different GST %); edit first qty to `3`; **expect** line totals and panel update live; values have exactly 2 decimals.
6. Type qty `0` → snaps to `1`. Type qty `9999` → clamps to stock with warning.
7. Enter phone `123` → inline error; fix to 10 digits → clears.
8. Set discount larger than grand total → Save; **expect** 400 banner "discount exceeds total"; reduce discount.
9. Click **Save & Print** and immediately click again; **expect** ONE request in Network tab, 201, print dialog opens showing pharmacy name, `INV-…-0000N`, per-line GST, subtotal/GST/discount/grand-total split, "prices exclusive of GST" footnote.
10. **Cancel** the print dialog; **expect** bill still on screen with a Print button (sale already saved).
11. Sidebar → Inventory search (or re-search in Billing); **expect** stock visibly reduced by sold qty.
12. Sidebar → "Sales History"; **expect** the bill listed, header revenue = its grand total; click Reprint → identical bill.
13. Django admin: rename + reprice the sold item → Reprint again; **expect** identical to step 12 (snapshots).
14. Set an item's quantity to `1` (admin). Open Billing in two browser tabs, both add that item qty 1, Save in both quickly; **expect** one 201 and one per-line 400 "only 0 available".
15. Sidebar → Prescription Queue; **expect** the seeded pending prescription (real data). Click **Fill & Bill**; **expect** Billing with the medication pre-loaded at prescribed qty + "Rx #id" chip.
16. Save & Print; return to the queue; **expect** the prescription gone from pending (admin shows `filled`, `filled_by` set, Sale linked).
17. Attempt the same fill from a stale second tab; **expect** 409 banner "prescription already filled".
18. Dashboard; **expect** cards now show correct today count/revenue; click a card → lands in Sales History.
19. Log in as doctor (mock login) — no Billing/Sales History in sidebar; `curl POST /api/sales/` with a doctor token → 403.

---

## 7. Done checklist

- [ ] Migration adds `gst_percent`, `Sale`, `SaleItem` (snapshots, `inventory_item` PROTECT, `bill_number` unique) and applies cleanly to an existing DB.
- [ ] `create_sale` is one `transaction.atomic()`; locks pharmacy row then inventory rows ordered by id; per-line validation; `F()` decrement; `Decimal` + `ROUND_HALF_UP` per §23.2; bill number allocated under lock; prescription link+fill; discount/phone/empty-cart validation per §23.3.
- [ ] `POST /api/sales/`, `GET /api/sales/?date=`, `GET /api/sales/{id}/`, `GET /api/sales/summary/` live, `IsPharmacy`-gated, own-pharmacy scoped; sales are immutable (no PUT/PATCH/DELETE).
- [ ] Inventory queryset scoped to own pharmacy for pharmacy role; `in_stock=1` filter; PROTECT delete → 409.
- [ ] All §6 tests pass: `python manage.py test pharmacy -v 2` fully green on SQLite; T14b green under Postgres (docker compose).
- [ ] `View.Billing` + `View.SalesHistory` in `types.ts` (+ `VIEW_LABELS`), App.tsx branches, Sidebar pharmacy entries — per CLAUDE.md routing conventions.
- [ ] Billing screen: 200 ms debounced DRF search, keyboard-first add loop, clamped qty edits, live paise-integer preview, customer/payment/discount inputs, per-line 400 rendering, double-click guard.
- [ ] `react-to-print` bill prints with totals split + "prices exclusive of GST"; print cancel leaves the saved bill reprintable.
- [ ] Sales History lists by date with summary revenue and byte-identical reprints.
- [ ] Pharmacy dashboard shows today's bill count + revenue, degrading gracefully offline.
- [ ] Prescription queue Fill & Bill → prefilled cart → sale marks prescription filled; refill attempt → 409 surfaced.
- [ ] Auth assumption implemented exactly as §1: token-source-agnostic client, `AS_DEV_TOKEN`/`VITE_DEV_JWT` path marked `TEMPORARY — remove in Job 8`, DEV AUTH banner visible.
- [ ] `npm run build` passes with zero TS errors; no new dependency other than `react-to-print`.
- [ ] Full manual script (§6) executed end-to-end, including the two-tab race (step 14) and reprint-after-rename (step 13).
- [ ] Stage-7 test gate (PRD §18) satisfied: stock decrement transaction, oversell 400, race-safe concurrent sales, totals math (GST/discount), bill-number uniqueness — all covered by named tests; manual "search → cart → save → printed bill; stock visibly reduced; reprint works" demonstrated.

---

## 8. Risks & rollback notes

| Risk | Mitigation | Rollback |
|---|---|---|
| `select_for_update` is a no-op on SQLite (default dev DB) → dev-box races undetectable | Race-safety is designed for Postgres (compose/prod); T14b runs under Postgres in CI/compose; sequential T14a still proves the validation logic everywhere | N/A — behavior, not data |
| Pharmacy-row lock serializes all sales of a pharmacy (throughput ceiling) | Acceptable: one counter per pharmacy is the real-world workload; the lock is held for milliseconds | Swap seq allocation to a DB sequence later; no schema change to Sale |
| Prerequisite `Pharmacy`/FKs job not landed → Task 1 fallback creates them, later job may conflict | Fallback uses exact §11.1 shapes; migration names are additive; note in job summary for reconciliation | Django migrations are reversible (`migrate pharmacy <prev>`); no destructive ops |
| Web dev-token path leaks into Job 8 | Single choke point (`services/api.ts::getAuthToken`) marked TEMPORARY; Job 8 replaces one function + deletes the banner | Delete `AS_DEV_TOKEN` handling; grep `TEMPORARY — remove in Job 8` |
| `react-to-print` v3 vs React 19 incompatibility surprises | v3.0+ targets React ≥16.8 incl. 19; if it breaks, fallback is a `window.print()` on a print-only route — the `<Bill/>` component is print-tool agnostic | Remove dependency, keep `Bill.tsx` |
| Bill-number `count()+1` drifts if sales are ever hard-deleted from the DB | Sales are immutable by API (405) and PROTECT-linked; manual DB deletion is out of contract; `unique=True` turns any drift into a loud IntegrityError (500) instead of a silent duplicate | If it ever fires: recompute seq from `max(bill_number)` — service-local change |
| Mock inventory UI (Inventory.tsx) still writes to local state only → stock shown there can disagree with billing reality until Job 8 | Billing/search always read the API; known, accepted display drift documented here | None needed — resolved by Job 8 rewiring |
| Rollback of the whole job | Backend: revert migration + remove `sales` router registration (endpoints vanish, no other app imports pharmacy.services). Frontend: remove the two View enum members (TS compiler then pinpoints every touchpoint), delete 4 new components + `services/api.ts` | Clean — no existing behavior was modified except additive fields/filters |

---

## Open questions (PRD gaps — resolved with stated choices, not silently)

1. **Which lock backs the bill-number sequence?** §23.2 says "allocated inside the sale transaction … safe under the same lock", but the only locks §23.3 names are the inventory rows — two concurrent sales with disjoint items would share no lock. **Plan's choice:** lock the `Pharmacy` row first (Task 2a), which serializes numbering per pharmacy and is also deadlock-safe. Confirm or amend.
2. **Ownership of `Pharmacy` model + `InventoryItem.pharmacy` / `Prescription.pharmacy` FKs** (§11.1) — assumed delivered by an earlier backend job; Task 1 carries a guarded fallback that creates them if absent. Which job actually owns them?
3. **Dashboard revenue source:** §23.4 says the cards read `GET /api/sales/?date=today`, but that list is paginated (PAGE_SIZE 50) — a client-side sum truncates past 50 bills/day. **Plan adds** an additive `GET /api/sales/summary/?date=` action. Acceptable, or must cards strictly page through the list?
4. **`on_delete` for `Sale.pharmacy` / `Sale.created_by` / `Sale.prescription`** is unspecified in §11.1. **Plan's choice:** PROTECT / PROTECT / SET_NULL (bills immutable, never cascade).
5. **Duplicate `inventoryItemId` lines in one request** — PRD silent. **Plan's choice:** UI merges duplicates into one line; server rejects with 400 "duplicate items".
6. **Error shape for foreign/unknown items:** §23.3 mandates one 400 shape (`"insufficient stock"` + `lines`) for *any* line failure. Plan follows it, reporting foreign/unknown items as `available: 0` (no cross-pharmacy existence leak). Confirm this reading.
7. **Prescription "items" plurality:** §23.4 says "cart pre-loaded from prescription items", but the current `Prescription` model is single-medication (`medication` + `quantity`). Prefill therefore loads one line, matched by name search (may not resolve → manual add). Is a multi-item prescription model planned by another job?
8. **`gst_percent` editing UI:** §11.1 adds the field; no PRD section gives the web Inventory modal a GST input (Inventory rewiring is Job 8). This job sets values via seed/default only.
9. **Job numbering nuance in the brief:** the task note says "web SPA still uses mock login until Job 8", while the PRD's §22 labels web wiring "Stage 7, stretch" and §18 shows billing at stage 7 with web wiring at stage 8. Plan follows the brief: billing ships now on the dev-token path; Clerk-on-web is Job 8.
