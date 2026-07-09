# Job 4 — Doctor Match, Slots, Booking, and Agora Video with Real Tokens

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` (single source of truth).
**PRD sections implemented here:** §11.1 (Doctor / AvailabilitySlot / Appointment), §11.2 (`doctors/match/`, `doctors/{id}/slots/`, `appointments/`, `video/token/`), §11.3 (seed slots), §7 (doctors / appointments / call screens), §18 Stage 4, decisions D8 (city+pincode "nearby") and D9 (Agora RN + real token minting).

---

## 1. Objective & scope

### Delivers

1. **Django:** `Doctor` field additions (`pincode`, `rating`; align `user` FK to PRD), new `AvailabilitySlot` and `Appointment` models + migrations, and four API behaviors:
   - `GET /api/doctors/match/` — speciality-exact + city-iexact filter, ranked by soonest free future slot then rating desc, with `nextFreeSlot` in every payload item.
   - `GET /api/doctors/{id}/slots/?from=&to=` — free slots in a date range.
   - `POST /api/appointments/` — booking wrapped in `select_for_update`, 409 on an already-booked slot, `instant_video` without a slot, `triageSessionUuid` linkage.
   - `POST /api/video/token/` — **real** Agora RTC token via `agora-token-builder` (`RtcTokenBuilder.buildTokenWithUid`, uid 0, 1 h expiry), appointment-membership check, 503 when Agora env vars are unset. The stub payload path in `backend/video/services.py` is **deleted**.
2. **Expo app (`app/`):** patient `doctors.tsx` (specialtyHint prefilter from triage), `doctor/[id].tsx` (profile + slot picker + book + "Video call now"), `appointments.tsx` (upcoming/past + join-call window + cancel), `call/[channel].tsx` via `react-native-agora`, doctor portal `index.tsx` (today's appointments with triage summaries) and `appointment/[id].tsx` (triage summary + transcript render + join call).
3. **Seed:** `seed_demo` extended per §11.3 — doctors get pincode + rating + 2 weeks of slots (9:00–17:00, 30-minute).
4. **Tests:** the Stage-4 Django test gate — match ranking, double-book 409, RBAC scoping per role, token membership/503 — plus the manual walkthrough: triage → match → book → doctor sees triage summary → video call connects.

### Explicitly OUT of scope

- Prescriptions / stock-gated prescribe 400 (listed in the §18 Stage-4 gate row, but it belongs to the pharmacy/prescriptions job — see Open questions).
- `TriageSession` model creation and triage chat/voice UI (Job 2/3). This job only **consumes** `clinical.TriageSession` via FK and renders its data.
- Clerk auth plumbing (`ClerkJWTAuthentication`, RoleGate, portal skeletons) — Job 1.
- Web SPA rewiring (Stage 7 / §22), CallInvite/RTM ringing redesign, lat/lng geo, push notifications for instant calls, `pharmacy.*` models.
- On-device models, offline outbox (Stage 5).

---

## 2. Dependencies

| Dependency | Why | Must land first? |
|---|---|---|
| Job 1 (Stage 1): Expo scaffold, expo-router route groups `(patient)/(doctor)/...`, Clerk auth in app + `ClerkJWTAuthentication` in Django, typed API client base in `app/src/api/client.ts`, `seed_demo` v2 base, `react-native-agora` proven in the dev-client build spike | Every screen and endpoint here sits behind Clerk auth; RN Agora native module must already load | **Yes** |
| Job 2 (Stage 2): `clinical.TriageSession` model + `POST /api/triage-sessions/`; triage result card with "Find a doctor" CTA carrying `specialtyHint` | `Appointment.triage_session` FK target; doctor portal renders TriageSession `level/rationale/transcript`; `doctors.tsx` receives `specialtyHint` route param | **Yes** (for FK + transcript render; models/endpoints in Tasks 1–8 could technically start in parallel if the FK migration is sequenced after Job 2's) |
| Job 3 (Stage 3): voice | None directly | No |

**Contracts consumed:** `TriageSession(session_uuid, level, rationale, specialty_hint, transcript, created_at)` (§11.1); Clerk-authenticated `request.user` with `.role` (§5.3); env vars `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` (§13, already declared in `backend/config/settings.py` lines 235–236); app env `EXPO_PUBLIC_AGORA_APP_ID`, `EXPO_PUBLIC_DJANGO_URL`.

**Contracts produced (for later jobs):** `Appointment` rows (admin stats `bookings` count, Job 6); appointment→channel convention `arogya-appt-{id}` (web SPA Stage 7 token switch); `GET /api/appointments/` role-scoped payloads.

---

## 3. Reuse map (PRD D11)

| Need | Existing library / OSS used instead of custom code | Used in task # |
|---|---|---|
| Agora RTC token signing (HMAC + packing of the AccessToken format) | **`agora-token-builder==1.0.0`** (PyPI, Agora's reference Python builder) — do NOT hand-roll the token binary format | 7 |
| Video call transport, capture, rendering on Android | **`react-native-agora`** (official Agora RN SDK, pinned in Job 1 spike) — no custom WebRTC | 14 |
| Row-level locking for booking race | **Django ORM `select_for_update()`** inside `transaction.atomic()` — no custom mutex/queue | 5 |
| speciality/city query filtering plumbing | **DRF + `django-filter`** already configured on `DoctorViewSet` (kept for the generic `/api/doctors/` list); `match/` is a thin `@action` because its ranking is custom by definition | 3 |
| camelCase wire format (`slotId`, `nextFreeSlot`, `startTime`…) | **`djangorestframework-camel-case`** (already global renderer+parser) — write snake_case serializers, get camelCase JSON for free | 2–7 |
| OpenAPI docs for the new endpoints | **`drf-spectacular`** `@extend_schema` (already installed) | 3–7 |
| Local-time display of UTC instants in the app | **built-in `Intl.DateTimeFormat` / `Date.prototype.toLocale*String`** — no date library added (moment/dayjs rejected: zero-dependency formatting suffices) | 11–16 |
| Screen routing / params (`specialtyHint`, `[id]`, `[channel]`) | **`expo-router`** file routes + `useLocalSearchParams` (already the app's router) | 11–16 |
| Connectivity gate for online-only booking buttons | **`expo-network`** (already a pinned app dep per §7) | 12–13 |

Tasks where a package replaces custom code are flagged inline as **[D11 reuse]**.

---

## 4. Task breakdown

> All backend commands are run from the repo root on Windows PowerShell. `PY` below means `backend\.venv\Scripts\python.exe` (the repo's committed venv); substitute your interpreter if you recreate the venv.
> All datetimes are stored/compared in UTC (`TIME_ZONE = "UTC"`, `USE_TZ = True` — already set in `backend/config/settings.py`). Slot `date`/`start_time`/`end_time` columns are **defined to be UTC wall-clock**; serializers expose combined ISO-8601 `Z` instants; only the app converts to device-local time.

---

### Task 1 — Django models: Doctor additions + AvailabilitySlot + Appointment (+ migration)

**Files:**
- Modify `backend/clinical/models.py`
- Create migration `backend/clinical/migrations/000X_*.py` (via `makemigrations`)
- Modify `backend/clinical/admin.py` (register new models for debugging)

**Steps:**
1. In `clinical.Doctor` add (per PRD §11.1):
   ```python
   pincode = models.CharField(max_length=10, blank=True)
   rating = models.DecimalField(max_digits=2, decimal_places=1, default=Decimal("4.0"))
   ```
   The `user` OneToOneField **already exists** (added earlier with `on_delete=CASCADE`); alter it to match the PRD: `on_delete=models.SET_NULL, null=True, blank=True` (keep `related_name="doctor_profile"`).
2. Add `class SlotStatus(models.TextChoices): FREE = "free"; BOOKED = "booked"`.
3. Add `AvailabilitySlot`:
   ```python
   class AvailabilitySlot(models.Model):
       doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="slots")
       date = models.DateField()          # UTC calendar date
       start_time = models.TimeField()    # UTC wall-clock
       end_time = models.TimeField()
       status = models.CharField(max_length=10, choices=SlotStatus.choices, default=SlotStatus.FREE)

       class Meta:
           unique_together = ("doctor", "date", "start_time")
           ordering = ["date", "start_time"]

       def starts_at(self) -> datetime:   # helper used by serializers/ranking
           return datetime.combine(self.date, self.start_time, tzinfo=dt_timezone.utc)
       def ends_at(self) -> datetime:
           return datetime.combine(self.date, self.end_time, tzinfo=dt_timezone.utc)
   ```
4. Add `AppointmentKind (scheduled|instant_video)` and `AppointmentStatus (booked|completed|cancelled)` TextChoices, then:
   ```python
   class Appointment(models.Model):
       patient_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="appointments")
       doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="appointments")
       slot = models.OneToOneField(AvailabilitySlot, on_delete=models.SET_NULL, null=True, blank=True, related_name="appointment")
       triage_session = models.ForeignKey("clinical.TriageSession", on_delete=models.SET_NULL, null=True, blank=True, related_name="appointments")
       kind = models.CharField(max_length=20, choices=AppointmentKind.choices)
       status = models.CharField(max_length=20, choices=AppointmentStatus.choices, default=AppointmentStatus.BOOKED)
       created_at = models.DateTimeField(auto_now_add=True)

       @property
       def channel_name(self) -> str:
           return f"arogya-appt-{self.pk}"   # deterministic Agora channel (see Open questions #1)
   ```
   `slot` uses `SET_NULL` (not PRD-silent CASCADE) so deleting a slot never destroys the historical appointment; PRD specifies `OneToOne(AvailabilitySlot, null=True)` which this satisfies.
5. Register `AvailabilitySlot` and `Appointment` in `backend/clinical/admin.py` with `list_display` for doctor/date/status.
6. Run `makemigrations clinical` + `migrate`. If Job 2's `TriageSession` migration is not merged yet, this migration hard-fails — that is the intended sequencing guard (see §2).

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py makemigrations clinical --check --dry-run   # expect: no *further* changes detected after the real makemigrations
.venv\Scripts\python.exe manage.py migrate
.venv\Scripts\python.exe manage.py shell -c "from clinical.models import AvailabilitySlot, Appointment; print(AvailabilitySlot._meta.unique_together, Appointment(pk=7).channel_name)"
```
Expected: migration applies cleanly; shell prints `(('doctor', 'date', 'start_time'),) arogya-appt-7`.

**Edge cases:** duplicate slot creation for same `(doctor, date, start_time)` → IntegrityError (unique_together); timezone — model helpers always attach `tzinfo=utc`, never naive datetimes; deleting a slot leaves appointment intact (`SET_NULL`).

---

### Task 2 — Serializers: slots, appointments, match payload with `nextFreeSlot`

**Files:**
- Modify `backend/clinical/serializers.py`

**Steps:**
1. `AvailabilitySlotSerializer(ModelSerializer)`: fields `["id", "doctor", "date", "start_time", "end_time", "status"]` **plus** computed `starts_at = serializers.SerializerMethodField()` and `ends_at` returning `slot.starts_at().isoformat().replace("+00:00", "Z")`. Wire output (camelCase renderer): `startTime`, `endTime`, `startsAt`, `endsAt`. **[D11 reuse: camel-case renderer — no manual key mapping]**
2. Extend `DoctorSerializer.Meta.fields` with `"pincode", "rating"` (existing list at `backend/clinical/serializers.py:30`).
3. `DoctorMatchSerializer(DoctorSerializer)`: adds `next_free_slot = serializers.SerializerMethodField()` → `{"slotId", "startsAt", "endsAt"}` or `null`; reads a `next_free_slot` attribute pre-attached by the view (no per-row query). Wire key: `nextFreeSlot`.
4. `AppointmentSerializer(ModelSerializer)`: fields `id`, `kind`, `status`, `created_at`, `channel_name` (ReadOnlyField from the model property), nested read-only `doctor = DoctorSerializer()`, nested `slot = AvailabilitySlotSerializer()`, `patient_name = serializers.CharField(source="patient_user.name", read_only=True)`, and a nested `triage_summary = SerializerMethodField()` returning `{"sessionUuid", "level", "rationale", "specialtyHint", "createdAt"}` or `null` (summary only — NOT the transcript, to keep list payloads small).
5. `AppointmentDetailSerializer(AppointmentSerializer)`: adds `triage_transcript = SerializerMethodField()` → `triage_session.transcript` (the `[{role, text}]` JSON list) or `null`. Used by the retrieve endpoint only.
6. `CreateAppointmentSerializer(Serializer)`: `doctor_id = IntegerField()`, `slot_id = IntegerField(required=False, allow_null=True)`, `kind = ChoiceField(choices=["scheduled", "instant_video"])`, `triage_session_uuid = UUIDField(required=False, allow_null=True)`. Incoming camelCase (`doctorId`, `slotId`, `triageSessionUuid`) is converted by the global camel-case **parser** — write snake_case only.

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py shell -c "from clinical.serializers import AvailabilitySlotSerializer, AppointmentSerializer, CreateAppointmentSerializer; print('ok')"
.venv\Scripts\python.exe manage.py spectacular --file ..\docs\superpowers\plans\.tmp-schema.yaml
```
Expected: imports succeed; schema generation succeeds without serializer errors (delete the tmp file afterwards). Full behavior is asserted by Task 9 tests.

**Edge cases:** slot `null` on instant_video appointments (nested slot serializer must tolerate `None`); `triage_session` null → `triageSummary: null`; UTC `Z` suffix always present on `startsAt`/`endsAt` (timezone edge case — the app relies on it).

---

### Task 3 — `GET /api/doctors/match/` with ranking

**Files:**
- Modify `backend/clinical/views.py` (add `@action` to `DoctorViewSet`)

**Steps:**
1. Add to `DoctorViewSet`:
   ```python
   @extend_schema(parameters=[...speciality, city, pincode...], responses=DoctorMatchSerializer(many=True))
   @action(detail=False, methods=["get"], url_path="match")
   def match(self, request):
   ```
   Route resolves to `GET /api/doctors/match/` under the existing router registration (`backend/clinical/urls.py:15`).
2. Filtering: start from `Doctor.objects.all()`; if `speciality` param present → `.filter(speciality=speciality)` (**exact**, case-sensitive, per §11.2); if `city` present → `.filter(city__iexact=city)`; if `pincode` present → `.filter(pincode=pincode)` (D8; see Open questions #4).
3. Compute next free slot **in Python, one extra query** (DB-agnostic; avoids Postgres-only `date + time` arithmetic):
   ```python
   now = timezone.now()  # UTC
   slots = AvailabilitySlot.objects.filter(
       doctor__in=doctors, status=SlotStatus.FREE
   ).filter(
       Q(date__gt=now.date()) | Q(date=now.date(), start_time__gt=now.time())
   ).order_by("date", "start_time")
   next_free = {}
   for s in slots:
       next_free.setdefault(s.doctor_id, s)   # first seen = soonest
   ```
4. Attach `doc.next_free_slot = next_free.get(doc.id)` to each doctor, then sort in Python:
   ```python
   ranked = sorted(doctors, key=lambda d: (
       d.next_free_slot is None,                                    # has-slot doctors first
       d.next_free_slot.starts_at() if d.next_free_slot else datetime.max.replace(tzinfo=utc),  # soonest first
       -d.rating,                                                   # rating desc as tiebreak
   ))
   ```
   This implements the PRD rank literally: *has free future slot (soonest first) → rating desc*, and guarantees a zero-slot doctor ranks below any doctor with a slot.
5. Return `Response(DoctorMatchSerializer(ranked, many=True).data)`. Permission: `IsAuthenticated` (patient-facing per §11.2; do not add a role gate stricter than the PRD — doctors may also browse).

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py test clinical.tests.MatchEndpointTests -v 2
```
Expected: all Task-9 `MatchEndpointTests` pass. Manual: `curl -H "Authorization: Bearer <token>" "http://localhost:8000/api/doctors/match/?speciality=Cardiologist&city=nabha"` returns JSON array where item 0 has the soonest `nextFreeSlot` and any `nextFreeSlot: null` doctors are last.

**Edge cases:** doctor with **zero** slots (or only past / only booked slots) → `nextFreeSlot: null`, ranked after every doctor with a slot, ordered among themselves by rating desc; city case mismatch (`?city=NABHA` vs stored `Nabha`) still matches (iexact); slot exactly at `now` is **not** future (`start_time__gt`); empty result → `200 []`, never 404; booked slots never surface as `nextFreeSlot`.

---

### Task 4 — `GET /api/doctors/{id}/slots/?from=&to=` range endpoint

**Files:**
- Modify `backend/clinical/views.py` (second `@action` on `DoctorViewSet`)

**Steps:**
1. ```python
   @action(detail=True, methods=["get"], url_path="slots")
   def slots(self, request, pk=None):
   ```
   → `GET /api/doctors/{id}/slots/`.
2. Parse `from`/`to` as `YYYY-MM-DD` via `datetime.date.fromisoformat`; defaults: `from = today (UTC)`, `to = from + 14 days`. Malformed date → 400 `{"detail": "invalid date format, expected YYYY-MM-DD"}`. `to < from` → 400 `{"detail": "'to' must be on or after 'from'"}`.
3. Queryset: `self.get_object().slots.filter(status=SlotStatus.FREE, date__gte=from_, date__lte=to_)` and additionally exclude already-started today's slots: `.exclude(date=now.date(), start_time__lte=now.time())`.
4. Return `AvailabilitySlotSerializer(qs, many=True).data` ordered by `(date, start_time)` (model Meta ordering).

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py test clinical.tests.SlotsEndpointTests -v 2
```
Expected pass. Manual: `curl ".../api/doctors/1/slots/?from=2026-07-07&to=2026-07-09"` → only `status: "free"` items within range, none in the past, each with `startsAt`/`endsAt` ending in `Z`.

**Edge cases:** past slots excluded even when `from` is in the past; booked slots excluded; unknown doctor id → 404 (from `get_object`); range fully in the past → `200 []`; timezone — "today/now" is UTC on the server, so a client at UTC+5:30 asking at 00:30 local still gets a coherent list (its `from` default is computed client-side from device date; the server never trusts client "now" for the past-exclusion rule).

---

### Task 5 — `POST /api/appointments/` booking with `select_for_update` + 409

**Files:**
- Modify `backend/clinical/views.py` (new `AppointmentViewSet`)
- Modify `backend/clinical/urls.py` (register `appointments`)

**Steps:**
1. Create `AppointmentViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet)`; register `router.register("appointments", AppointmentViewSet, basename="appointment")` → `POST/GET /api/appointments/`, `GET /api/appointments/{id}/`.
2. `create()` validates with `CreateAppointmentSerializer`, then:
   ```python
   doctor = get_object_or_404(Doctor, pk=data["doctor_id"])
   if data["kind"] == "instant_video":
       if data.get("slot_id"):
           return 400 {"detail": "slotId not allowed for instant_video"}
       appt = Appointment.objects.create(patient_user=request.user, doctor=doctor,
                                         kind="instant_video", triage_session=ts)
   else:  # scheduled
       if not data.get("slot_id"):
           return 400 {"detail": "slotId is required for scheduled appointments"}
       with transaction.atomic():
           slot = (AvailabilitySlot.objects.select_for_update()
                   .filter(pk=data["slot_id"], doctor=doctor).first())   # [D11 reuse: ORM row lock]
           if slot is None:
               return 400 {"detail": "slot not found for this doctor"}
           if slot.status == SlotStatus.BOOKED:
               return 409 {"detail": "slot already booked"}              # exact PRD body
           if slot.starts_at() <= timezone.now():
               return 400 {"detail": "slot is in the past"}
           slot.status = SlotStatus.BOOKED
           slot.save(update_fields=["status"])
           appt = Appointment.objects.create(patient_user=request.user, doctor=doctor,
                                             slot=slot, kind="scheduled", triage_session=ts)
   return Response(AppointmentSerializer(appt).data, status=201)
   ```
3. `triageSessionUuid` resolution (before the branch above): if provided, `ts = TriageSession.objects.filter(session_uuid=uuid, user=request.user).first()`; not found or not owned → 400 `{"detail": "unknown triageSessionUuid"}`. If omitted → `ts = None`.
4. Only `role == "patient"` may create (403 otherwise) — §11.2 "Who: patient".
5. The past-slot check happens **inside** the lock so a slot can't be booked by a stale clock race either.

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py test clinical.tests.BookingTests -v 2
```
Expected pass, including the sequential double-book test returning exactly `409 {"detail": "slot already booked"}`. Manual: book the same `slotId` twice via curl → first 201, second 409.

**Edge cases:**
- **Two patients race for the same slot:** both requests reach `select_for_update`; the second blocks until the first commits, then reads `status == booked` → 409. Nothing partially written (single atomic block). On SQLite dev DBs `select_for_update` is a no-op but the sequential status check still yields 409 (true concurrency test in Task 9 is Postgres-gated).
- **Booking with a stale slot list:** identical server path — stale client sends a `slotId` that is now booked → 409; UI handles it (Task 12).
- **`instant_video` without slot:** 201, `slot: null`, `channelName` present.
- **Slot in the past:** 400 `{"detail": "slot is in the past"}` — slot stays `free`.
- **Slot belongs to a different doctor than `doctorId`:** 400 (prevents cross-doctor slot hijack).
- **Doctor role calling POST:** 403.

---

### Task 6 — `GET /api/appointments/` role-scoped list, detail, and cancel (frees slot)

**Files:**
- Modify `backend/clinical/views.py` (same `AppointmentViewSet`)

**Steps:**
1. `get_queryset()` (mirror the RBAC style of `ConsultationViewSet` at `backend/clinical/views.py:100`):
   - `swagger_fake_view` → `none()`.
   - `role == "patient"` → `Appointment.objects.filter(patient_user=user)`.
   - `role == "doctor"` → `Appointment.objects.filter(doctor__user=user)`.
   - else → `none()`.
   Order `-created_at`; `select_related("doctor", "slot", "triage_session", "patient_user")` to avoid N+1.
2. `list` uses `AppointmentSerializer`; `retrieve` uses `AppointmentDetailSerializer` (includes `triageTranscript` for the doctor detail screen). Override `get_serializer_class()` on `self.action`.
3. Add cancel (needed by the "cancelled appointment frees slot" edge case; endpoint itself is a PRD gap — see Open questions #2):
   ```python
   @action(detail=True, methods=["post"])
   def cancel(self, request, pk=None):
       with transaction.atomic():
           appt = (Appointment.objects.select_for_update()
                   .filter(pk=pk).first())
           # membership via get_queryset() semantics:
           if appt is None or appt not in visible-to-user set: return 404
           if appt.status != AppointmentStatus.BOOKED:
               return 409 {"detail": "appointment is not cancellable"}
           appt.status = AppointmentStatus.CANCELLED
           appt.save(update_fields=["status"])
           if appt.slot_id:
               AvailabilitySlot.objects.filter(pk=appt.slot_id).update(status=SlotStatus.FREE)
       return Response(AppointmentSerializer(appt).data)
   ```
   Route: `POST /api/appointments/{id}/cancel/`. Both the patient owner and the appointment's doctor may cancel.

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py test clinical.tests.AppointmentScopingTests clinical.tests.CancelTests -v 2
```
Expected pass. Manual: as patient A, `GET /api/appointments/` shows only A's rows; as the doctor, the same call shows only that doctor's rows; `POST /api/appointments/{id}/cancel/` then `GET /api/doctors/{doc}/slots/` shows the slot free again.

**Edge cases:** **cancelled appointment frees slot** — and because `Appointment.slot` is a `OneToOneField`, cancel MUST also **detach** the slot, otherwise re-booking the freed slot would violate the OneToOne constraint while the cancelled appointment still points at it. Implement inside the atomic block: `appt.slot = None; appt.save(update_fields=["status", "slot"])`, then flip the slot to `free`. The cancelled row shows `slot: null` and the app labels it "Cancelled" (PRD defines no snapshot fields, so no times are preserved on the cancelled row). Test `test_cancel_then_rebook_same_slot` covers this. Other cases: cancel twice → 409; pharmacy/admin role cancel → 404 (not in queryset); cancel of `instant_video` (no slot) → status change only.

---

### Task 7 — Real Agora token minting (delete the stub)

**Files:**
- Modify `backend/video/services.py` (rewrite — remove stub)
- Modify `backend/video/views.py` (`AgoraTokenView`)
- Modify `backend/video/serializers.py` (`TokenRequestSerializer`, `TokenResponseSerializer`)
- Modify `backend/requirements.txt` (add dependency)

**Steps:**
1. `backend/requirements.txt`: add `agora-token-builder==1.0.0` **[D11 reuse: replaces any hand-written token packing]**. Install: `.venv\Scripts\pip.exe install agora-token-builder==1.0.0`.
2. Rewrite `backend/video/services.py`:
   ```python
   import time
   from django.conf import settings
   from agora_token_builder import RtcTokenBuilder

   ROLE_PUBLISHER = 1

   class AgoraNotConfigured(Exception):
       pass

   def build_rtc_token(channel_name: str, uid: int = 0, expire_seconds: int = 3600) -> dict:
       app_id = settings.AGORA_APP_ID
       cert = settings.AGORA_APP_CERTIFICATE
       if not app_id or not cert:
           raise AgoraNotConfigured
       expire_at = int(time.time()) + expire_seconds
       token = RtcTokenBuilder.buildTokenWithUid(app_id, cert, channel_name, uid, ROLE_PUBLISHER, expire_at)
       return {"app_id": app_id, "channel_name": channel_name, "uid": uid, "token": token, "expire_at": expire_at}
   ```
   The entire stub block (old lines 36–51, `token = None`, `"stub": True`) is **deleted**. No code path returns a null token.
3. `backend/video/serializers.py`: change `TokenRequestSerializer` to a single field `channel = serializers.CharField()` (PRD body is `{channel}`; drop client-supplied `uid` — server always mints uid 0). Update `TokenResponseSerializer`: remove `stub`; `token = serializers.CharField()` (no `allow_null`).
4. `backend/video/views.py` `AgoraTokenView.post`:
   ```python
   channel = serializer.validated_data["channel"]
   if not settings.AGORA_APP_ID or not settings.AGORA_APP_CERTIFICATE:
       return Response({"detail": "video not configured"}, status=503)   # exact PRD body
   if not _is_channel_member(request.user, channel):
       return Response({"detail": "not a member of this channel"}, status=403)
   return Response(build_rtc_token(channel_name=channel, uid=0))
   ```
5. Membership helper `_is_channel_member(user, channel)` in `backend/video/views.py` (or `services.py`):
   - If `channel` matches `^arogya-appt-(\d+)$` → load `clinical.Appointment` by id; member iff appointment exists, `status != "cancelled"`, and `user == appointment.patient_user or (appointment.doctor.user_id == user.id)`.
   - Else if a `CallInvite` with `channel_name == channel` exists → member iff `user in (caller, callee)` (keeps the existing web invite flow working — see Open questions #7).
   - Else → not a member (403).
6. Keep `permission_classes = [IsAuthenticated]`; roles patient/doctor per §11.2 (pharmacy/admin will fail membership anyway).
7. Update the module/view docstrings — no references to "STUB" remain anywhere in `backend/video/`.

**Verification:**
```powershell
cd backend
.venv\Scripts\pip.exe install agora-token-builder==1.0.0
.venv\Scripts\python.exe manage.py test video -v 2
Select-String -Path video\*.py -Pattern "stub" -CaseSensitive:$false   # expect: no matches
```
Expected: `VideoTokenTests` (Task 9) pass; grep returns nothing. Manual with real creds in `backend/.env`: `curl -X POST .../api/video/token/ -d '{"channel":"arogya-appt-1"}'` as the appointment's patient → 200 with a ~130+ char token string and `expireAt ≈ now+3600`.

**Edge cases:**
- **Token request for a channel the user is not a member of** → 403 `{"detail": "not a member of this channel"}` (asserted for: another patient's appointment, an unrelated random channel name, and a pharmacy-role user).
- **Agora env unset** → 503 `{"detail": "video not configured"}` — checked *before* membership so ops misconfiguration is always visible; UI explains it (Task 14).
- **Cancelled appointment channel** → 403 (membership requires non-cancelled).
- **uid:** always 0 (Agora assigns) per §11.2 — a client-sent uid is ignored.
- Malformed body (`{}`) → 400 from serializer.

---

### Task 8 — `seed_demo` v2 additions: pincode, rating, 2 weeks of slots

**Files:**
- Modify `backend/accounts/management/commands/seed_demo.py`

**Steps:**
1. For every seeded `Doctor`, set `pincode` (give at least two doctors the demo patient's city AND pincode, one same-city-different-pincode, one different city) and distinct `rating` values (e.g. 4.8 / 4.5 / 4.2 / 4.0) so ranking is observable.
2. Generate slots per §11.3: for each doctor, for `day in range(14)` starting **tomorrow (UTC)**, create 30-minute slots 09:00–17:00 (`09:00–09:30 … 16:30–17:00`) with `get_or_create(doctor=…, date=…, start_time=…, defaults={"end_time": …, "status": "free"})` — idempotent re-runs, unique_together-safe.
3. Leave exactly one seeded doctor with **zero** slots (named e.g. "Dr. Noslots") to demo/test the ranks-last rule.
4. Do not seed appointments (booked live in the demo).

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py seed_demo
.venv\Scripts\python.exe manage.py seed_demo   # second run: must not error (idempotent)
.venv\Scripts\python.exe manage.py shell -c "from clinical.models import AvailabilitySlot; print(AvailabilitySlot.objects.count())"
```
Expected: second run clean; count = (doctors with slots) x 14 days x 16 slots/day.

**Edge cases:** idempotency (unique_together + get_or_create); slots start tomorrow so none are instantly "past"; ratings distinct so rating-desc tiebreak is visible in the demo.

---

### Task 9 — Django test suite (Stage-4 gate)

**Files:**
- Modify `backend/clinical/tests.py` (currently near-empty)
- Modify `backend/video/tests.py`

**Steps:** implement every test listed in §6 below. Shared helpers: a `_make_doctor(city, pincode, rating)` factory, `_make_slot(doctor, days_ahead, hh, mm, status="free")`, and an authenticated `APIClient` per role (reuse whatever Clerk-auth test override Job 1 established — e.g. `force_authenticate` with a `User(role=...)`; do NOT hit real Clerk). For video tests use `@override_settings(AGORA_APP_ID="testid", AGORA_APP_CERTIFICATE="testcert")` and, for the 503 case, `@override_settings(AGORA_APP_ID="", AGORA_APP_CERTIFICATE="")`. The true-concurrency booking test uses two threads + `connections.close_all()` and is decorated `@skipUnless(connection.vendor == "postgresql", "row locks need postgres")`.

**Verification:**
```powershell
cd backend
.venv\Scripts\python.exe manage.py test clinical video -v 2
```
Expected: all tests pass (0 failures, 0 errors); the Postgres-only test is skipped on SQLite and passes on the docker-compose Postgres.

**Edge cases:** the tests ARE the edge-case net — see §6 for the one-to-one mapping.

---

### Task 10 — App API clients: doctors, appointments, video token

**Files:**
- Create `app/src/api/doctors.ts`
- Create `app/src/api/appointments.ts`
- Create `app/src/api/video.ts`
- Modify `app/src/api/types.ts` (or create if Job 1 didn't)

**Steps:**
1. Types (mirror wire shapes exactly):
   ```ts
   export interface SlotDto { id: number; date: string; startTime: string; endTime: string; startsAt: string; endsAt: string; status: 'free' | 'booked'; }
   export interface DoctorMatchDto { id: number; name: string; speciality: string; hospitalName: string; city: string; pincode: string; rating: string; status: string; nextFreeSlot: { slotId: number; startsAt: string; endsAt: string } | null; }
   export interface AppointmentDto { id: number; kind: 'scheduled' | 'instant_video'; status: 'booked' | 'completed' | 'cancelled'; channelName: string; createdAt: string; doctor: DoctorMatchDto | DoctorDto; slot: SlotDto | null; patientName: string; triageSummary: { sessionUuid: string; level: 'RED'|'YELLOW'|'GREEN'|'BLUE'; rationale: string; specialtyHint: string | null; createdAt: string } | null; triageTranscript?: { role: 'patient'|'assistant'; text: string }[] | null; }
   export interface VideoTokenDto { appId: string; channelName: string; uid: number; token: string; expireAt: number; }
   ```
2. Functions (all through Job 1's authed fetch wrapper `app/src/api/client.ts`, base `EXPO_PUBLIC_DJANGO_URL`):
   - `matchDoctors({speciality?, city?, pincode?})` → `GET /api/doctors/match/?...` (URL-encode params, omit empties).
   - `getDoctor(id)` → `GET /api/doctors/{id}/`; `getSlots(id, from, to)` → `GET /api/doctors/{id}/slots/?from=&to=`.
   - `bookAppointment({doctorId, slotId?, kind, triageSessionUuid?})` → `POST /api/appointments/`; throw a typed `ApiError` carrying `status` and parsed `detail` so screens can branch on 409/400.
   - `listAppointments()` → `GET /api/appointments/`; `getAppointment(id)`; `cancelAppointment(id)` → `POST /api/appointments/{id}/cancel/`.
   - `getVideoToken(channel)` → `POST /api/video/token/` body `{channel}`; surface 503 and 403 as distinct `ApiError.status`.
3. Add a small util `app/src/api/time.ts`: `formatLocal(iso: string)` → `new Date(iso).toLocaleString(undefined, {weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'})` and `isWithinJoinWindow(appt)` (shared by Tasks 13/16): scheduled → `now >= startsAt - 10min && now <= endsAt`; instant_video → `status === 'booked'`. **[D11 reuse: Intl/Date — no date lib]**

**Verification:**
```powershell
cd app
npx tsc --noEmit
```
Expected: typecheck clean. Runtime behavior verified by the screens (Tasks 11–16) against the seeded backend.

**Edge cases:** 409/400/403/503 mapped to typed errors (not generic throws); `slot: null` and `nextFreeSlot: null` in types (forces null-handling in screens); all ISO strings parsed as UTC (backend always sends `Z` — Task 2).

---

### Task 11 — Patient `doctors.tsx`: match list with specialtyHint prefilter

**Files:**
- Create (or replace skeleton) `app/app/(patient)/doctors.tsx`

**Steps:**
1. Read route params via `useLocalSearchParams<{ specialtyHint?: string; triageSessionUuid?: string }>()` — the triage result card (Job 2) navigates with `router.push({pathname: '/(patient)/doctors', params: {specialtyHint, triageSessionUuid}})`.
2. Filter bar: speciality chip row (the 10 §8.4 specialties + "All"), preselected to `specialtyHint` when present; `city` and `pincode` text inputs (prefilled from the last-used values persisted in AsyncStorage/SQLite cache; empty on first run — see Open questions #5).
3. On mount + on filter change: `matchDoctors({speciality, city, pincode})`. Preserve server order — do NOT re-sort client-side (ranking is a server contract).
4. Card per doctor (per §7): name, speciality, hospital, city, rating (star + number), and `nextFreeSlot` rendered as `Next free: {formatLocal(startsAt)}` or `"No slots available"` when null. Tap → `router.push('/(patient)/doctor/' + id + '?triageSessionUuid=...')` (forward the uuid for booking linkage).
5. States: loading spinner; empty → "No doctors found for these filters"; error → retry button. Offline (`expo-network`) → banner "You're offline — doctor search needs internet" and disabled fetch (booking is online-only per §14).

**Verification:** `cd app; npx tsc --noEmit` clean, then manual on the Android emulator against seeded data: open from a GREEN triage result → speciality chip pre-selected to the hint; the zero-slot seeded doctor appears last with "No slots available"; times shown in device-local timezone (change emulator TZ to verify the same slot renders shifted).

**Edge cases:** `nextFreeSlot: null` rendering (zero-slot doctor); no `specialtyHint` (direct nav from home) → "All"; specialtyHint value not in chip list → show as a custom active chip (don't drop the filter); UTC→local display.

---

### Task 12 — Patient `doctor/[id].tsx`: profile + slot picker + Book + Video call now

**Files:**
- Create `app/app/(patient)/doctor/[id].tsx`

**Steps:**
1. Fetch `getDoctor(id)` + `getSlots(id, today, today+13d)` (dates computed from device clock, formatted `YYYY-MM-DD` in UTC to match server semantics).
2. Header: name, speciality, hospital, city, rating. Slot picker: horizontal day selector (14 days, built by grouping slots on the **local** date of `startsAt`), then a grid of time chips (`formatLocal` time part). Selecting a chip arms the "Book appointment" button.
3. Book: `bookAppointment({doctorId: id, slotId, kind: 'scheduled', triageSessionUuid})`.
   - 201 → success toast + `router.replace('/(patient)/appointments')`.
   - **409** (`slot already booked`) → toast "That slot was just taken — pick another", then **refetch slots** and clear selection (stale-slot-list edge case).
   - 400 `slot is in the past` → same refetch path (device clock skew / list left open overnight).
4. "Video call now" button (per §7): `bookAppointment({doctorId: id, kind: 'instant_video', triageSessionUuid})` → on 201 `router.push('/call/' + appt.channelName)`. Disabled with hint when offline.
5. All booking buttons disabled when `expo-network` reports offline (§14: booking is online-only).

**Verification:** manual two-device/two-account test: patient A and patient B both open the same doctor, A books 09:00, B (stale list) taps 09:00 → B sees the "just taken" toast and the refreshed grid without 09:00. Then B taps "Video call now" → lands on the call screen with channel `arogya-appt-{id}`.

**Edge cases:** **stale slot list → 409 → refetch** (primary); doctor with zero free slots → picker shows "No available slots — try Video call now"; past-slot 400 handled like 409; instant_video requires no slot selection; offline → buttons disabled.

---

### Task 13 — Patient `appointments.tsx`: upcoming/past + join window + cancel

**Files:**
- Create `app/app/(patient)/appointments.tsx`

**Steps:**
1. `listAppointments()` on focus (`useFocusEffect`) so a fresh booking appears immediately.
2. Partition: **Upcoming** = `status === 'booked'` AND (instant_video OR `endsAt` in the future); **Past** = everything else (completed, cancelled, or ended window). Cancelled rows get a struck-through "Cancelled" badge.
3. Row: doctor name + speciality, `formatLocal(slot.startsAt)` (or "Instant video" for slotless), status chip, and:
   - **Join call** button — enabled iff `isWithinJoinWindow(appt)` (scheduled: from 10 min before `startsAt` until `endsAt`; instant_video: while `booked`) → `router.push('/call/' + appt.channelName)`. Outside the window show disabled state with subtitle `Opens {formatLocal(startsAt − 10min)}`. Re-evaluate on a 30 s interval timer so the button flips live.
   - **Cancel** button on upcoming booked rows → confirm dialog → `cancelAppointment(id)` → refetch. Explain "The slot will be released for other patients."
4. Empty state: "No appointments yet — find a doctor" linking to `doctors.tsx`.

**Verification:** manual: book a seeded slot ≥ tomorrow → Join disabled with the "Opens …" subtitle; book a slot and adjust the seed (or use a test slot 5 min ahead) → Join enables within the window; cancel an appointment → row moves to Past as Cancelled and the slot reappears in the doctor's `slots/` picker (re-check Task 12 screen).

**Edge cases:** join-window logic (before window / in window / after end); **cancelled appointment frees slot** — verified end-to-end from the UI; instant_video rows have no times (render "Instant video"); timezone — window math uses epoch comparison of the UTC `startsAt`, never string/date-part comparison.

---

### Task 14 — `call/[channel].tsx`: Agora video call screen (all roles)

**Files:**
- Create `app/app/call/[channel].tsx`
- Create `app/src/video/useAgoraCall.ts`

**Steps:**
1. `useAgoraCall(channel)` hook **[D11 reuse: react-native-agora]**:
   - Request `CAMERA` + `RECORD_AUDIO` Android permissions (`PermissionsAndroid.requestMultiple`); denied → state `permission-denied`.
   - `getVideoToken(channel)` → on 503 set state `unconfigured`; on 403 set state `forbidden`; on success:
   - `const engine = createAgoraRtcEngine(); engine.initialize({ appId: token.appId }); engine.enableVideo(); engine.startPreview();`
   - `engine.joinChannel(token.token, channel, 0, { clientRoleType: ClientRoleType.ClientRoleBroadcaster, channelProfile: ChannelProfileType.ChannelProfileCommunication })` — uid 0 (server minted for uid 0; Agora assigns).
   - Event handlers: `onJoinChannelSuccess` → `joined`; `onUserJoined(uid)` → store `remoteUid`; `onUserOffline` → clear; `onError` → `error` state; `onTokenPrivilegeWillExpire` → re-call `getVideoToken` and `engine.renewToken(newToken)` (1 h expiry, so only long calls hit this).
   - Controls: `muteLocalAudioStream`, `switchCamera`, `leaveChannel`. Cleanup on unmount: `leaveChannel(); engine.release()`.
2. Screen: full-bleed remote video (`<RtcSurfaceView canvas={{uid: remoteUid}} />`), local preview PiP (`canvas={{uid: 0}}`), mute / flip / end buttons; "Waiting for the other participant…" overlay while `remoteUid == null`.
3. Distinct error screens:
   - `unconfigured` (503): "Video calling isn't configured on the server yet (Agora credentials missing). Ask the administrator to set AGORA_APP_ID and AGORA_APP_CERTIFICATE." + Back button. **This is the required UI surface for the env-unset edge case.**
   - `forbidden` (403): "You're not a participant of this call."
   - `permission-denied`: link to system settings.
4. End button → leave + `router.back()`.

**Verification:** with real Agora creds in `backend/.env`: patient joins from `appointments.tsx`, doctor joins the same channel from the doctor portal (Task 16) → both see and hear each other on two devices/emulator+device. Then blank the env vars, restart Django, tap Join → the "not configured" explainer renders (no crash, no silent test-mode join). Third check: sign in as an unrelated patient and deep-link to `/call/arogya-appt-{id}` → forbidden screen.

**Edge cases:** **503 surfaced with explanatory UI**; **403 non-member**; token expiry renewal; permissions denied; unmount mid-call releases the engine (no background camera/mic); `remoteUid` never arriving (other party no-show) → screen stays in waiting state with a working End button.

---

### Task 15 — Doctor portal home `(doctor)/index.tsx`: today's appointments + urgency

**Files:**
- Create (or replace skeleton) `app/app/(doctor)/index.tsx`

**Steps:**
1. `listAppointments()` (server already scopes to this doctor) on focus + poll every 30 s while focused (so a patient's *instant_video* booking shows up without push infra — see Open questions #6).
2. Filter client-side to **today** (local date of `startsAt`, or `createdAt` for instant_video) and `status === 'booked'`; a secondary collapsed section lists "Later this week".
3. Row per §7: time (`formatLocal`), patient name, **urgency chip** colored by `triageSummary.level` (RED/YELLOW/GREEN/BLUE token colors; gray "No triage" when null), one-line `triageSummary.rationale`, kind badge for instant video. Tap → `/(doctor)/appointment/{id}`.
4. Join shortcut on rows within the join window (same `isWithinJoinWindow`).

**Verification:** manual: after the Task-12 booking (with `triageSessionUuid` from a Job-2 triage), sign in as the seeded doctor → today's list shows the appointment with the correct urgency color and rationale; book an instant_video as the patient → it appears on the doctor home within 30 s.

**Edge cases:** appointment without triage session (chip "No triage", no crash); cancelled appointments excluded from today's list; timezone — "today" bucketing uses local dates.

---

### Task 16 — Doctor `appointment/[id].tsx`: triage summary + transcript render + actions

**Files:**
- Create `app/app/(doctor)/appointment/[id].tsx`

**Steps:**
1. `getAppointment(id)` (detail serializer → includes `triageTranscript`).
2. Layout: patient header (name, appointment time local, kind, status); **triage summary card** — full-width level-colored card matching the patient-side urgency card style (§8.5 UI): level word, rationale, specialtyHint, `usedStub`-style DEMO badge is Job 2's card component — reuse that component from `app/src/components/` rather than rebuilding **[D11-style internal reuse]**.
3. **Transcript render:** chat-bubble list of `triageTranscript` (`role: 'patient'` right-aligned, `'assistant'` left-aligned), scrollable, monospace-free, with the §17.3 persistent disclaimer line "AI guidance, not diagnosis — consult clinical judgment." If transcript null/empty → "No triage conversation attached."
4. Actions row: **Video call** (join-window gated → `/call/{channelName}`), **Cancel** (frees slot, Task 6), and a disabled "Prescribe" placeholder button labeled for the prescriptions job.
5. 404/not-owned → error state (server queryset already hides foreign appointments).

**Verification:** manual: doctor opens the booked appointment → sees the same level/rationale the patient got, full transcript bubbles in order, and can join the call in-window (completing the Stage-4 manual gate: *triage → match → book → doctor sees triage summary → video call connects*).

**Edge cases:** null triage session (booking made without triage) → summary card replaced by "No triage attached"; long transcripts scroll (FlatList); cancelled appointment → actions hidden, status banner shown.

---

## 5. Edge-case catalog

| # | Case | Expected behavior | Covered by task # |
|---|---|---|---|
| 1 | Two patients race for the same slot | `select_for_update` serializes; exactly one 201; the other 409 `{"detail": "slot already booked"}`; nothing partially written | 5, 9 (threaded PG test), 12 (UI toast) |
| 2 | Booking with a stale slot list | Server 409; app toasts "just taken", refetches slots, clears selection | 5, 12 |
| 3 | `instant_video` without slot | 201 with `slot: null`; `slotId` alongside `instant_video` → 400; channel usable immediately | 5, 12, 13 |
| 4 | Token request for a channel the user is not a member of | 403 `{"detail": "not a member of this channel"}`; app shows forbidden screen | 7, 9, 14 |
| 5 | Agora env unset | `POST /api/video/token/` → 503 `{"detail": "video not configured"}` (stub path deleted); call screen renders explanatory "video unconfigured" UI | 7, 9, 14 |
| 6 | Slot in the past | Booking → 400 `{"detail": "slot is in the past"}` (checked inside the lock); `slots/` and `match/` never list past slots | 3, 4, 5, 9 |
| 7 | Doctor with zero slots vs doctor with slots | Zero-slot doctor has `nextFreeSlot: null` and sorts after ALL doctors with slots (then rating desc among themselves) | 3, 8 (seed fixture), 9, 11 |
| 8 | Timezone handling | Store/compare UTC (`USE_TZ=True`); wire format ISO-8601 `Z` (`startsAt`/`endsAt`); app displays via `toLocaleString`; join-window math on epoch values | 1, 2, 10, 11–16 |
| 9 | Cancelled appointment frees slot | `cancel` action: status→cancelled, slot detached + set `free` atomically; slot re-bookable (OneToOne freed); cancelled channel → token 403 | 6, 7, 9, 13 |
| 10 | Slot belongs to a different doctor than `doctorId` | 400, no state change | 5, 9 |
| 11 | Unknown/foreign `triageSessionUuid` | 400 `{"detail": "unknown triageSessionUuid"}` | 5, 9 |
| 12 | Cancel twice / cancel completed | 409 `{"detail": "appointment is not cancellable"}` | 6, 9 |
| 13 | RBAC: patient sees only own appointments; doctor only own; pharmacy none; only patients book | Scoped querysets; POST by non-patient → 403 | 5, 6, 9 |
| 14 | Token expiry during a long call | `onTokenPrivilegeWillExpire` → renew via a fresh `POST /api/video/token/` | 14 |
| 15 | Offline device | Booking/search buttons disabled with hint (§14 online-only actions) | 11, 12 |

---

## 6. Test plan

### Unit / integration tests (Django)

`backend/clinical/tests.py`:

| Test class.name | Asserts |
|---|---|
| `MatchEndpointTests.test_filters_speciality_exact` | `?speciality=Cardiologist` returns only exact-speciality doctors; `cardiologist` (lowercase) returns none of them |
| `MatchEndpointTests.test_filters_city_iexact` | `?city=NABHA` matches stored `Nabha`; other cities excluded |
| `MatchEndpointTests.test_filters_pincode_exact` | `?pincode=147201` restricts to that pincode |
| `MatchEndpointTests.test_ranks_soonest_slot_first` | Doctor with tomorrow-09:00 free slot precedes doctor with day-after slot regardless of rating |
| `MatchEndpointTests.test_zero_slot_doctor_ranks_last` | Doctor with no slots (and one with only booked slots, and one with only past slots) all rank after any doctor with a free future slot |
| `MatchEndpointTests.test_tie_broken_by_rating_desc` | Two doctors, same soonest slot instant → higher rating first; among slotless doctors rating desc |
| `MatchEndpointTests.test_payload_includes_next_free_slot` | Item has `nextFreeSlot.slotId/startsAt/endsAt` (ISO, `Z` suffix) and `null` for slotless doctor; booked slots never chosen |
| `SlotsEndpointTests.test_returns_free_slots_in_range` | Only `free` slots with `from <= date <= to`; ordered by date+time |
| `SlotsEndpointTests.test_excludes_past_and_booked` | Today's already-started slot and booked slots absent |
| `SlotsEndpointTests.test_defaults_and_bad_params` | No params → today..+14d; `from=garbage` → 400; `to < from` → 400; unknown doctor → 404 |
| `BookingTests.test_book_success` | 201; slot flips `booked`; response has `channelName == f"arogya-appt-{id}"`, nested slot times |
| `BookingTests.test_double_book_returns_409` | Second POST for same slot → 409 exact body `{"detail": "slot already booked"}`; only one Appointment row exists |
| `BookingTests.test_concurrent_booking_race` *(skipUnless postgres)* | Two threads POST same slot simultaneously → exactly one 201, one 409 |
| `BookingTests.test_past_slot_rejected` | Slot dated yesterday → 400 `slot is in the past`; slot stays free |
| `BookingTests.test_instant_video_without_slot` | kind=instant_video, no slotId → 201, `slot: null` |
| `BookingTests.test_instant_video_with_slot_rejected` | slotId + instant_video → 400 |
| `BookingTests.test_scheduled_requires_slot` | kind=scheduled, no slotId → 400 |
| `BookingTests.test_slot_doctor_mismatch` | slot of doctor B with `doctorId=A` → 400 |
| `BookingTests.test_triage_session_linked` | Valid own `triageSessionUuid` → appointment FK set; response `triageSummary.level` correct |
| `BookingTests.test_unknown_or_foreign_triage_uuid` | Random uuid → 400; another user's session uuid → 400 |
| `BookingTests.test_only_patient_can_book` | doctor-role POST → 403 |
| `AppointmentScopingTests.test_patient_sees_only_own` | Patient A's GET excludes patient B's appointments |
| `AppointmentScopingTests.test_doctor_sees_only_own` | Doctor GET returns only appointments where `doctor.user == user`, includes `triageSummary` |
| `AppointmentScopingTests.test_pharmacy_sees_none` | pharmacy role → empty list |
| `AppointmentScopingTests.test_detail_includes_transcript` | `GET /api/appointments/{id}/` as the doctor → `triageTranscript` equals the session's transcript JSON |
| `CancelTests.test_cancel_frees_slot` | POST cancel → 200, status cancelled, slot back to `free`, `slot` detached (null on the appointment) |
| `CancelTests.test_cancel_then_rebook_same_slot` | Freed slot bookable again → new 201 appointment (OneToOne not violated) |
| `CancelTests.test_cancel_twice_conflict` | Second cancel → 409 |
| `CancelTests.test_cancel_only_members` | Unrelated patient/doctor → 404; owning doctor may cancel |

`backend/video/tests.py` (all with `override_settings` for Agora creds unless noted):

| Test class.name | Asserts |
|---|---|
| `VideoTokenTests.test_mints_real_token_for_member` | Patient member of `arogya-appt-{id}` → 200; `token` is a non-empty string ≠ null; `uid == 0`; `expireAt` within ±60 s of now+3600; `appId` echoed |
| `VideoTokenTests.test_doctor_member_allowed` | The appointment's doctor user gets 200 |
| `VideoTokenTests.test_non_member_403` | Unrelated patient → 403 `{"detail": "not a member of this channel"}`; garbage channel name → 403 |
| `VideoTokenTests.test_cancelled_appointment_403` | Channel of a cancelled appointment → 403 |
| `VideoTokenTests.test_env_unset_503` *(override empty creds)* | → 503 exact body `{"detail": "video not configured"}` |
| `VideoTokenTests.test_no_stub_field_in_response` | Response JSON contains no `stub` key |
| `VideoTokenTests.test_callinvite_member_allowed` | Caller/callee of a `CallInvite` channel gets 200 (legacy web flow preserved) |

Run gate:
```powershell
cd backend
.venv\Scripts\python.exe manage.py test clinical video -v 2
```

### Manual test script (Stage-4 gate walkthrough)

Prereqs: `docker compose up db` (or SQLite dev), Django on :8000 with real `AGORA_APP_ID`/`AGORA_APP_CERTIFICATE` in `backend/.env`, `seed_demo` run, dev-client build on an Android emulator + one physical device (two Clerk accounts: demo patient, demo doctor).

1. Sign in as **patient**, run a chat triage that concludes YELLOW/GREEN (Job 2) → tap **Find a doctor**. Expect: `doctors.tsx` opens with the speciality chip pre-set to the triage `specialtyHint`.
2. Inspect the list. Expect: server order — soonest `nextFreeSlot` first; "Dr. Noslots" last with "No slots available"; times in device-local format.
3. Change emulator timezone (Settings → Date & time), reopen. Expect: same slots shown shifted to the new local time (UTC storage verified).
4. Open the top doctor → slot picker shows 14 days of 30-min slots starting tomorrow. Pick one → **Book**. Expect: success, redirect to `appointments.tsx`, appointment listed with local time, Join disabled with "Opens …" subtitle.
5. On the second device (same doctor's page, list loaded BEFORE step 4), tap the same slot → Book. Expect: toast "That slot was just taken", grid refreshes without that slot.
6. Sign in as **doctor** → home shows today's/upcoming appointment with the urgency color chip + rationale. Tap it → detail shows the full triage transcript bubbles + disclaimer.
7. Adjust for a joinable window (book a seeded slot ≤10 min ahead, or temporarily create one via admin). Both patient and doctor tap **Join call**. Expect: both render remote video/audio (real minted token; check Django logs show 200 on `/api/video/token/`).
8. Patient: back on the doctor page, tap **Video call now**. Expect: instant appointment, call screen opens immediately; doctor home shows it within 30 s poll and can join.
9. Patient cancels an upcoming appointment. Expect: confirmation, row moves to Past/Cancelled, and the slot re-appears in the doctor's slot picker; requesting a token for that cancelled channel (retap old Join) → forbidden screen.
10. Stop Django, blank both Agora env vars, restart, tap Join on a valid appointment. Expect: "Video calling isn't configured on the server" explainer — no crash, no silent join.
11. Enable airplane mode on the patient device, open `doctors.tsx`/`doctor/[id]`. Expect: offline banner, Book/Video-now disabled.

All 11 steps passing = Stage-4 manual gate cleared (PRD §18 row 4 + acceptance criterion 4).

---

## 7. Done checklist

- [ ] Migration adds `Doctor.pincode`, `Doctor.rating`, aligns `Doctor.user` to `SET_NULL`; creates `AvailabilitySlot` (unique_together doctor/date/start_time) and `Appointment` exactly per §11.1
- [ ] `GET /api/doctors/match/` filters speciality exact + city iexact (+ pincode), ranks soonest-free-slot → rating desc, includes `nextFreeSlot` (null-last for slotless doctors)
- [ ] `GET /api/doctors/{id}/slots/?from=&to=` returns only free, non-past slots in range with UTC `startsAt`/`endsAt`
- [ ] `POST /api/appointments/` uses `select_for_update`; double-book → 409 `{"detail": "slot already booked"}`; past slot → 400; `instant_video` needs no slot; `triageSessionUuid` links the session
- [ ] `POST /api/appointments/{id}/cancel/` frees + detaches the slot atomically; freed slot is re-bookable
- [ ] `GET /api/appointments/` role-scoped (patient own / doctor own / others none); detail includes triage transcript
- [ ] `POST /api/video/token/` mints a real `RtcTokenBuilder.buildTokenWithUid` token (uid 0, 1 h); membership check (appointment or CallInvite) → 403; missing env → 503 `{"detail": "video not configured"}`; **no `stub` field or null-token path remains in `backend/video/`**
- [ ] `agora-token-builder==1.0.0` added to `backend/requirements.txt`
- [ ] `seed_demo` seeds pincode, distinct ratings, 14 days × 16 slots/doctor, one zero-slot doctor; idempotent
- [ ] All tests in §6 pass: `manage.py test clinical video` → 0 failures (concurrency test passes on Postgres)
- [ ] App screens exist and typecheck (`npx tsc --noEmit`): `(patient)/doctors.tsx`, `(patient)/doctor/[id].tsx`, `(patient)/appointments.tsx`, `call/[channel].tsx`, `(doctor)/index.tsx`, `(doctor)/appointment/[id].tsx`
- [ ] specialtyHint prefilter works from a triage conclusion; join-call window logic (T−10 min → end) verified; cancelled flow verified from UI
- [ ] Call screen: two participants connect with a real token; 503 renders the "video unconfigured" explanation; 403 renders forbidden
- [ ] All times stored UTC and displayed device-local (manual step 3 passed)
- [ ] Manual script §6 steps 1–11 all pass (Stage-4 gate)

---

## 8. Risks & rollback notes

| Risk | Mitigation | Rollback |
|---|---|---|
| `select_for_update` is a no-op on SQLite dev DBs → race only truly guarded on Postgres | Status-recheck inside the transaction still catches sequential doubles; the threaded test runs on the docker-compose Postgres; demo runs on Postgres | N/A (logic is strictly additive) |
| Deleting the token stub breaks the existing web SPA video flow (it currently joins with a null token in Agora "testing" mode) | Web SPA doesn't call `POST /api/video/token/` in cert mode today; membership check also honors CallInvite channels so Stage-7 rewiring is a drop-in. If the Agora project is switched to certificate mode before web Stage 7, web video is expected-broken per D1 (web never blocks mobile) | Re-enable the Agora project's "testing mode" (App-ID-only) console-side; do NOT restore the stub code |
| `react-native-agora` native build friction | Job 1's Stage-1 spike already proved the module loads in the dev client; pin that version | Ship booking without the call screen (booking endpoints are independent); call screen behind a feature flag |
| `Doctor.user` on_delete change (CASCADE→SET_NULL) migration on existing data | Pure `AlterField`, no data change; nullable already | `migrate clinical <previous>` reverses cleanly |
| Cancel semantics (detach slot) surprises later jobs expecting `appt.slot` on cancelled rows | Documented here + serializer keeps historical `createdAt`; if snapshot times are later required, add `starts_at_snapshot` columns in a follow-up migration | Additive column later; no destructive change now |
| Token renewal path rarely exercised (1 h calls) | Unit-level: mock `onTokenPrivilegeWillExpire` handler; acceptable residual risk for v3 demo | — |
| Clock skew between device and server for the join window / past-slot check | Server is authoritative for booking (400 path); join window is UX-only (Agora token, not the window, is the security boundary) | — |

**General rollback:** all backend changes land as one migration set + view/serializer edits behind new routes (`match/`, `slots/`, `appointments/`, changed `video/token/`). Reverting = `git revert` of the job's commits + `manage.py migrate clinical <prev>`; no existing endpoint contracts are modified except `POST /api/video/token/` (request key `channelName`→`channel`, response loses `stub`/null-token) — which is the PRD-mandated break.

---

## Open questions (PRD gaps found — resolved with stated choices, flag for review)

1. **Agora channel naming for appointments** — §11.2 requires "appointment membership in that channel" but never defines how a channel maps to an appointment. **Chosen:** deterministic `arogya-appt-{appointmentId}` derived property (no schema change), exposed as `channelName` in appointment payloads.
2. **No cancel endpoint in §11.2**, yet `Appointment.status` includes `cancelled` and the required edge case is "cancelled appointment frees slot". **Chosen:** `POST /api/appointments/{id}/cancel/` (patient owner or appointment doctor), which also **detaches** the slot — necessary because `slot` is OneToOne and a freed slot must be re-bookable.
3. **Join-call window duration unspecified** (§7 just says "join-call button when in window"). **Chosen:** 10 minutes before `startsAt` until `endsAt`; `instant_video` joinable while status is `booked`.
4. **`pincode` semantics in `match/`** — D8 says "city + pincode matching" but the §11.2 rank spec only mentions speciality/city/slots/rating. **Chosen:** `pincode` is an optional exact-match *filter* when provided; it does not alter rank order.
5. **Source of the patient's city/pincode for the match query** — `clinical.Patient.location` is free-form and the PRD never defines a structured patient address. **Chosen:** editable city/pincode inputs on `doctors.tsx`, persisted locally as last-used values.
6. **Doctor-side notification for `instant_video`** — no ring/push mechanism is specified for the RN app (the old web RTM signaling is out of scope). **Chosen:** 30 s poll of `GET /api/appointments/` on the doctor home while focused.
7. **Legacy `CallInvite` channels vs the appointment-membership rule** — strict appointment-only membership would dead-end the existing web invite flow at Stage 7. **Chosen:** membership passes for appointment channels OR CallInvite caller/callee; flagged in case reviewers want strict appointment-only.
8. **`Doctor.user` already exists with `on_delete=CASCADE`** while §11.1 lists it as a new field with `SET_NULL`. **Chosen:** AlterField to `SET_NULL` to match the PRD.
9. **Stage-4 test-gate row lists "stock-gated prescribe 400"** (§18), but prescriptions/stock belong to the pharmacy job per §11.2 — assumed a PRD table artifact; NOT implemented here.
10. **Booking response shape is unspecified** in §11.2. **Chosen:** full `AppointmentSerializer` payload (201) including `channelName`, nested doctor/slot, and `triageSummary`.
11. **`instant_video` + `slotId` together** is undefined. **Chosen:** 400 `{"detail": "slotId not allowed for instant_video"}` (explicit beats silent ignore).
