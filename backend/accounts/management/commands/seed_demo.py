"""Seed demo data mirroring the frontend data/mockData.ts.

Creates:
  * 4 demo accounts (doctor / patient / pharmacy / admin).
  * 6 patients, 9 doctors (8 directory entries + the demo doctor) with
    pincode/rating and 2 weeks of 30-minute availability slots.
  * 3 pharmacies with per-pharmacy inventory (overlapping stock; exactly one
    pharmacy stocks the demo prescription's medicine).
  * 4 consultations.
  * Sample health records (visits + medications + allergies + lab results)
    for the demo patient, and a sample prescription in the pharmacy queue.

Idempotent: safe to run repeatedly (uses get_or_create / update_or_create /
bulk_create(ignore_conflicts=True)).

Demo accounts (documented in backend/README.md). Auth is Clerk-only (PRD D2)
— these Django passwords no longer log into the API, they only unlock
Django admin for convenience:
  doctor@arogya.test   / Demo@1234   (role=doctor)
  patient@arogya.test  / Demo@1234   (role=patient)
  pharmacy@arogya.test / Demo@1234   (role=pharmacy)
  admin@arogya.test    / Demo@1234   (role=admin)

Set SEED_CLERK_ID_<ROLE> (e.g. SEED_CLERK_ID_DOCTOR) in the environment to
attach a real Clerk user id to a demo account on seed. Leaving it unset is
fine — first Clerk sign-in auto-links the account by matching email.
"""
import os
from datetime import date, time, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import IntegrityError, transaction

from clinical.models import (
    Allergy,
    AvailabilitySlot,
    Consultation,
    Doctor,
    HealthRecord,
    LabResult,
    Medication,
    Patient,
)
from pharmacy.models import InventoryItem, Pharmacy, Prescription

User = get_user_model()

DEMO_PASSWORD = "Demo@1234"

DEMO_ACCOUNTS = [
    {"email": "doctor@arogya.test", "name": "Dr. Emily Carter", "role": "doctor"},
    {"email": "patient@arogya.test", "name": "John Doe", "role": "patient"},
    {"email": "pharmacy@arogya.test", "name": "Central Pharmacy", "role": "pharmacy"},
    {"email": "admin@arogya.test", "name": "Arogya Admin", "role": "admin"},
]

PATIENTS = [
    {"id": "p1", "name": "John Doe", "mrn": "MRN001", "age": 45, "gender": "Male", "location": "Metropolis", "phone": "555-0101", "email": "john.doe@example.com"},
    {"id": "p2", "name": "Jane Smith", "mrn": "MRN002", "age": 32, "gender": "Female", "location": "Los Angeles, CA", "phone": "555-0102", "email": "jane.smith@example.com"},
    {"id": "p3", "name": "Robert Johnson", "mrn": "MRN003", "age": 58, "gender": "Male", "location": "Chicago, IL", "phone": "555-0103", "email": "robert.j@example.com"},
    {"id": "p4", "name": "Maria Garcia", "mrn": "MRN004", "age": 29, "gender": "Female", "location": "Houston, TX", "phone": "555-0104", "email": "maria.g@example.com"},
    {"id": "p5", "name": "David Lee", "mrn": "MRN005", "age": 67, "gender": "Male", "location": "Phoenix, AZ", "phone": "555-0105", "email": "david.lee@example.com"},
    {"id": "p6", "name": "Emily White", "mrn": "MRN006", "age": 41, "gender": "Female", "location": "Philadelphia, PA", "phone": "555-0106", "email": "emily.w@example.com"},
]

DOCTORS = [
    {"name": "Dr. Sarah Chen", "speciality": "Cardiologist", "hospital_name": "Metropolis General", "city": "Metropolis", "pincode": "500001", "rating": "4.8", "status": "free"},
    {"name": "Dr. Michael Ramirez", "speciality": "Neurologist", "hospital_name": "Metropolis General", "city": "Metropolis", "pincode": "500001", "rating": "4.5", "status": "busy"},
    {"name": "Dr. Jessica Patel", "speciality": "Pediatrician", "hospital_name": "City Children's Hospital", "city": "Metropolis", "pincode": "500001", "rating": "4.9", "status": "free"},
    {"name": "Dr. David Rodriguez", "speciality": "Orthopedic Surgeon", "hospital_name": "Metropolis General", "city": "Metropolis", "pincode": "500001", "rating": "4.2", "status": "unavailable"},
    {"name": "Dr. Linda Harris", "speciality": "Dermatologist", "hospital_name": "Central City Medical", "city": "Central City", "pincode": "500201", "rating": "4.4", "status": "free"},
    {"name": "Dr. Kevin Lee", "speciality": "General Practitioner", "hospital_name": "Northtown Clinic", "city": "Northtown", "pincode": "500301", "rating": "4.1", "status": "busy"},
    {"name": "Dr. Olivia Martinez", "speciality": "Oncologist", "hospital_name": "St. Jude's Medical Center", "city": "Central City", "pincode": "500201", "rating": "4.7", "status": "free"},
    {"name": "Dr. Ben Carter", "speciality": "Gastroenterologist", "hospital_name": "Bayview Hospital", "city": "Bayview", "pincode": "500101", "rating": "3.9", "status": "unavailable"},
]

CONSULTATIONS = [
    {"title": "Follow-up Checkup", "patient_mrn": "MRN001", "patient_name": "John Doe", "doctor": "Emily Carter", "date": "July 20, 2024", "time": "10:00 AM", "room": "Clinic Room A", "status": "completed", "complaint": "Persistent cough and fatigue.", "notes": "Prescribed new medication. Follow up in 2 weeks."},
    {"title": "Annual Physical Exam", "patient_mrn": "MRN002", "patient_name": "Jane Smith", "doctor": "Emily Carter", "date": "July 22, 2024", "time": "02:30 PM", "room": "Clinic Room B", "status": "planned", "complaint": "General wellness check.", "notes": ""},
    {"title": "Consultation for Knee Pain", "patient_mrn": "MRN003", "patient_name": "Robert Johnson", "doctor": "Emily Carter", "date": "July 21, 2024", "time": "11:00 AM", "room": "Clinic Room A", "status": "in-progress", "complaint": "Sharp pain in the right knee after a fall.", "notes": "X-ray ordered."},
    {"title": "Dermatology Consultation", "patient_mrn": "MRN004", "patient_name": "Maria Garcia", "doctor": "Emily Carter", "date": "July 25, 2024", "time": "09:00 AM", "room": "Clinic Room C", "status": "planned", "complaint": "Unusual skin rash on arms.", "notes": ""},
]

INVENTORY = [
    {"name": "Paracetamol", "brand": "Generic", "category": "Analgesic", "quantity": 150, "price": "5.99", "low_stock_threshold": 50},
    {"name": "Ibuprofen 200mg", "brand": "Advil", "category": "NSAID", "quantity": 80, "price": "8.50", "low_stock_threshold": 40},
    {"name": "Amoxicillin 500mg", "brand": "Generic", "category": "Antibiotic", "quantity": 45, "price": "12.75", "low_stock_threshold": 30},
    {"name": "Lisinopril 10mg", "brand": "Zestril", "category": "Antihypertensive", "quantity": 120, "price": "15.20", "low_stock_threshold": 50},
    {"name": "Metformin 500mg", "brand": "Glucophage", "category": "Antidiabetic", "quantity": 200, "price": "10.00", "low_stock_threshold": 100},
    {"name": "Atorvastatin 20mg", "brand": "Lipitor", "category": "Statin", "quantity": 90, "price": "25.50", "low_stock_threshold": 40},
    {"name": "Cetirizine 10mg", "brand": "Zyrtec", "category": "Antihistamine", "quantity": 180, "price": "14.99", "low_stock_threshold": 60},
    {"name": "Omeprazole 20mg", "brand": "Prilosec", "category": "PPI", "quantity": 60, "price": "22.00", "low_stock_threshold": 30},
    {"name": "Aspirin 81mg", "brand": "Bayer", "category": "Analgesic", "quantity": 300, "price": "6.25", "low_stock_threshold": 100},
    {"name": "Losartan 50mg", "brand": "Cozaar", "category": "Antihypertensive", "quantity": 70, "price": "18.90", "low_stock_threshold": 30},
    {"name": "Gabapentin 300mg", "brand": "Neurontin", "category": "Anticonvulsant", "quantity": 55, "price": "30.10", "low_stock_threshold": 25},
    {"name": "Hydrochlorothiazide 25mg", "brand": "Microzide", "category": "Diuretic", "quantity": 110, "price": "9.70", "low_stock_threshold": 50},
    {"name": "Sertraline 50mg", "brand": "Zoloft", "category": "Antidepressant", "quantity": 35, "price": "28.00", "low_stock_threshold": 20},
    {"name": "Furosemide 40mg", "brand": "Lasix", "category": "Diuretic", "quantity": 25, "price": "11.50", "low_stock_threshold": 30},
    {"name": "Tylenol Extra Strength", "brand": "Tylenol", "category": "Analgesic", "quantity": 250, "price": "11.99", "low_stock_threshold": 80},
    {"name": "Azithromycin 250mg", "brand": "Z-Pak", "category": "Antibiotic", "quantity": 15, "price": "19.99", "low_stock_threshold": 10},
    {"name": "Montelukast 10mg", "brand": "Singulair", "category": "Antiasthmatic", "quantity": 65, "price": "35.40", "low_stock_threshold": 30},
    {"name": "Meloxicam 15mg", "brand": "Mobic", "category": "NSAID", "quantity": 40, "price": "24.80", "low_stock_threshold": 20},
    {"name": "Clopidogrel 75mg", "brand": "Plavix", "category": "Antiplatelet", "quantity": 85, "price": "40.00", "low_stock_threshold": 40},
    {"name": "Pantoprazole 40mg", "brand": "Protonix", "category": "PPI", "quantity": 75, "price": "21.30", "low_stock_threshold": 30},
    {"name": "Warfarin 5mg", "brand": "Coumadin", "category": "Anticoagulant", "quantity": 20, "price": "13.60", "low_stock_threshold": 15},
    {"name": "Prednisone 10mg", "brand": "Generic", "category": "Corticosteroid", "quantity": 50, "price": "7.80", "low_stock_threshold": 20},
    {"name": "Tramadol 50mg", "brand": "Ultram", "category": "Opioid Analgesic", "quantity": 30, "price": "16.25", "low_stock_threshold": 20},
    {"name": "Levothyroxine 50mcg", "brand": "Synthroid", "category": "Thyroid Hormone", "quantity": 140, "price": "17.00", "low_stock_threshold": 70},
    {"name": "Alprazolam 0.5mg", "brand": "Xanax", "category": "Anxiolytic", "quantity": 18, "price": "29.50", "low_stock_threshold": 10},
    {"name": "Simvastatin 40mg", "brand": "Zocor", "category": "Statin", "quantity": 100, "price": "23.10", "low_stock_threshold": 50},
    {"name": "Amlodipine 5mg", "brand": "Norvasc", "category": "Antihypertensive", "quantity": 160, "price": "14.50", "low_stock_threshold": 80},
    {"name": "Zolpidem 10mg", "brand": "Ambien", "category": "Hypnotic", "quantity": 22, "price": "33.00", "low_stock_threshold": 15},
    {"name": "Citalopram 20mg", "brand": "Celexa", "category": "Antidepressant", "quantity": 48, "price": "26.70", "low_stock_threshold": 25},
    {"name": "Benadryl Allergy", "brand": "Benadryl", "category": "Antihistamine", "quantity": 95, "price": "9.99", "low_stock_threshold": 40},
]

# 3 pharmacies. Only Central is linked to the demo pharmacy login account.
PHARMACIES = [
    {"name": "Central Pharmacy", "city": "Metropolis", "pincode": "500001", "user_role": "pharmacy"},
    {"name": "HealthPlus Pharmacy", "city": "Metropolis", "pincode": "500002", "user_role": None},
    {"name": "Bayview Chemists", "city": "Bayview", "pincode": "500101", "user_role": None},
]


class Command(BaseCommand):
    help = "Seed demo accounts and mock data (idempotent)."

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write("Seeding demo accounts...")
        accounts = {}
        for acc in DEMO_ACCOUNTS:
            user, created = User.objects.get_or_create(
                email=acc["email"],
                defaults={"name": acc["name"], "role": acc["role"]},
            )
            # Always (re)set name/role/password. Note: this Django password is
            # for /admin/ convenience only — Clerk is the only API auth system.
            user.name = acc["name"]
            user.role = acc["role"]
            user.set_password(DEMO_PASSWORD)
            user.save()

            clerk_id = os.environ.get(f"SEED_CLERK_ID_{acc['role'].upper()}", "").strip()
            if clerk_id and user.clerk_id != clerk_id:
                try:
                    with transaction.atomic():
                        user.clerk_id = clerk_id
                        user.save(update_fields=["clerk_id"])
                except IntegrityError:
                    # clerk_id is unique; another row already claims this id.
                    # Don't abort the whole seed over a bad env var.
                    user.refresh_from_db()
                    self.stdout.write(self.style.WARNING(
                        f"  WARNING: SEED_CLERK_ID_{acc['role'].upper()} "
                        f"({clerk_id!r}) is already attached to a different "
                        f"user; leaving clerk_id unset for {acc['email']}."
                    ))

            accounts[acc["role"]] = user
            self.stdout.write(f"  {'created' if created else 'updated'}: {acc['email']}")

        self.stdout.write("Seeding patients...")
        patient_by_mrn = {}
        for p in PATIENTS:
            patient, _ = Patient.objects.update_or_create(
                mrn=p["mrn"],
                defaults={
                    "name": p["name"],
                    "age": p["age"],
                    "gender": p["gender"],
                    "location": p["location"],
                    "phone": p["phone"],
                    "email": p["email"],
                },
            )
            patient_by_mrn[p["mrn"]] = patient

        # Link the demo patient account to John Doe (MRN001).
        demo_patient_record = patient_by_mrn["MRN001"]
        demo_patient_record.user = accounts["patient"]
        demo_patient_record.save(update_fields=["user"])

        self.stdout.write("Seeding doctors...")
        doctor_objs = []
        for d in DOCTORS:
            doctor, _ = Doctor.objects.update_or_create(
                name=d["name"],
                defaults={
                    "speciality": d["speciality"],
                    "hospital_name": d["hospital_name"],
                    "city": d["city"],
                    "pincode": d["pincode"],
                    "rating": d["rating"],
                    "status": d["status"],
                },
            )
            doctor_objs.append(doctor)
        # Link the demo doctor account to a directory entry (Dr. Emily Carter).
        demo_doctor_dir, _ = Doctor.objects.update_or_create(
            name="Dr. Emily Carter",
            defaults={
                "speciality": "General Practitioner",
                "hospital_name": "Arogya Telehealth",
                "city": "Metropolis",
                "pincode": "500001",
                "rating": "4.6",
                "status": "free",
                "user": accounts["doctor"],
            },
        )
        doctor_objs.append(demo_doctor_dir)

        self.stdout.write("Seeding availability slots (2 weeks, 09:00-17:00, 30-min)...")
        today = date.today()
        slots = []
        for doc in doctor_objs:
            for day in range(14):
                d = today + timedelta(days=day)
                for half_hour in range(16):  # 9:00 .. 16:30 starts
                    start = time(9 + half_hour // 2, 30 * (half_hour % 2))
                    end_minutes = (9 * 60) + (half_hour + 1) * 30
                    end = time(end_minutes // 60, end_minutes % 60)
                    slots.append(
                        AvailabilitySlot(doctor=doc, date=d, start_time=start, end_time=end)
                    )
        AvailabilitySlot.objects.bulk_create(slots, ignore_conflicts=True)

        self.stdout.write("Seeding consultations...")
        for c in CONSULTATIONS:
            patient = patient_by_mrn.get(c["patient_mrn"])
            Consultation.objects.update_or_create(
                title=c["title"],
                patient_name=c["patient_name"],
                defaults={
                    "patient": patient,
                    "doctor": c["doctor"],
                    "doctor_ref": demo_doctor_dir,
                    "date": c["date"],
                    "time": c["time"],
                    "room": c["room"],
                    "status": c["status"],
                    "complaint": c["complaint"],
                    "notes": c["notes"],
                },
            )

        self.stdout.write("Seeding pharmacies...")
        pharmacies_by_name = {}
        for p in PHARMACIES:
            defaults = {"city": p["city"], "pincode": p["pincode"]}
            if p["user_role"]:
                defaults["user"] = accounts[p["user_role"]]
            pharmacy, _ = Pharmacy.objects.update_or_create(name=p["name"], defaults=defaults)
            pharmacies_by_name[p["name"]] = pharmacy

        central = pharmacies_by_name["Central Pharmacy"]
        healthplus = pharmacies_by_name["HealthPlus Pharmacy"]
        bayview = pharmacies_by_name["Bayview Chemists"]

        # Data repair: adopt any legacy inventory rows seeded before the
        # `pharmacy` FK existed, so GET pharmacies/stock/ never sees orphans.
        InventoryItem.objects.filter(pharmacy__isnull=True).update(pharmacy=central)

        self.stdout.write("Seeding inventory...")

        def seed_inventory(pharmacy, items):
            for item in items:
                InventoryItem.objects.update_or_create(
                    pharmacy=pharmacy,
                    name=item["name"],
                    brand=item["brand"],
                    defaults={
                        "category": item["category"],
                        "quantity": item["quantity"],
                        "price": item["price"],
                        "low_stock_threshold": item["low_stock_threshold"],
                    },
                )

        # Central stocks everything, including the one Amoxicillin 500mg SKU.
        seed_inventory(central, INVENTORY)
        # HealthPlus: even indexes, overlapping Central, minus the demo medicine.
        seed_inventory(
            healthplus,
            [item for item in INVENTORY[::2] if item["name"] != "Amoxicillin 500mg"],
        )
        # Bayview: first 10, minus the demo medicine — Central is the only
        # pharmacy that stocks Amoxicillin 500mg.
        seed_inventory(
            bayview,
            [item for item in INVENTORY[:10] if item["name"] != "Amoxicillin 500mg"],
        )

        self.stdout.write("Seeding sample health records for the demo patient...")
        HealthRecord.objects.update_or_create(
            patient=demo_patient_record,
            visit_date=date(2024, 7, 20),
            defaults={
                "visit_type": "Follow-up",
                "provider": "Dr. Emily Carter",
                "diagnosis": "Upper respiratory infection",
                "summary": "Persistent cough and fatigue; prescribed medication.",
            },
        )
        Medication.objects.update_or_create(
            patient=demo_patient_record,
            name="Amoxicillin 500mg",
            defaults={"dosage": "500mg", "frequency": "3x daily", "prescribed_by": "Dr. Emily Carter", "active": True},
        )
        Allergy.objects.update_or_create(
            patient=demo_patient_record,
            allergen="Penicillin",
            defaults={"reaction": "Hives", "severity": "moderate"},
        )
        LabResult.objects.update_or_create(
            patient=demo_patient_record,
            test_name="Hemoglobin",
            result_date=date(2024, 7, 20),
            defaults={"value": "13.5", "unit": "g/dL", "reference_range": "13.0-17.0", "abnormal": False},
        )

        self.stdout.write("Seeding a sample prescription in the pharmacy queue...")
        Prescription.objects.get_or_create(
            patient_name="John Doe",
            medication="Amoxicillin 500mg",
            defaults={
                "patient_id": str(demo_patient_record.id),
                "doctor_name": "Dr. Emily Carter",
                "dosage": "500mg",
                "quantity": 21,
                "instructions": "Take 1 capsule 3 times daily for 7 days.",
                "status": "pending",
            },
        )

        self.stdout.write(self.style.SUCCESS("Demo seed complete."))
        self.stdout.write(
            "Demo accounts (Django password below is for /admin/ only — "
            "Clerk owns API auth): %s" % DEMO_PASSWORD
        )
        for acc in DEMO_ACCOUNTS:
            self.stdout.write(f"  {acc['role']:8s} {acc['email']}")
