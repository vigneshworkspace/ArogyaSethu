"""Seed demo data mirroring the frontend data/mockData.ts.

Creates:
  * 3 demo login accounts (doctor / patient / pharmacy) with known passwords.
  * 6 patients, 8 doctors, 30 inventory items, 4 consultations.
  * Sample health records (visits + medications + allergies + lab results)
    for the demo patient.

Idempotent: safe to run repeatedly (uses get_or_create / update_or_create).

Demo accounts (roles + verification profiles):
  admin@arogya.test     (role=admin, staff+superuser)
  doctor@arogya.test    (role=doctor, approved directory doctor)
  patient@arogya.test   (role=patient)
  pharmacy@arogya.test  (role=pharmacy, approved)
  doctor2@arogya.test   (role=doctor, PENDING verification)
  pharmacy2@arogya.test (role=pharmacy, PENDING verification)

NOTE (Clerk auth): the seeded passwords below are NO LONGER used for SPA login —
Clerk is now the identity provider, so real login happens via Clerk sign-in. The
password is still set here so the deprecated simplejwt endpoints and the Django
/admin/ site keep working. A seeded account adopts a Clerk identity lazily: on
first Clerk sign-in with a matching email its `clerk_id` is linked and its role
is preserved. Mint the platform admin with `python manage.py set_role
admin@arogya.test admin`. The pending applicant rows (doctor2/pharmacy2) render
in the admin verification queue regardless of the auth mechanism.

A fresh seed leaves >=2 pending applications in the admin review queue.
"""
from datetime import date

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from clinical.models import (
    Allergy,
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
]

PATIENTS = [
    {"id": "p1", "name": "John Doe", "mrn": "MRN001", "age": 45, "gender": "Male", "location": "New York, NY", "phone": "555-0101", "email": "john.doe@example.com"},
    {"id": "p2", "name": "Jane Smith", "mrn": "MRN002", "age": 32, "gender": "Female", "location": "Los Angeles, CA", "phone": "555-0102", "email": "jane.smith@example.com"},
    {"id": "p3", "name": "Robert Johnson", "mrn": "MRN003", "age": 58, "gender": "Male", "location": "Chicago, IL", "phone": "555-0103", "email": "robert.j@example.com"},
    {"id": "p4", "name": "Maria Garcia", "mrn": "MRN004", "age": 29, "gender": "Female", "location": "Houston, TX", "phone": "555-0104", "email": "maria.g@example.com"},
    {"id": "p5", "name": "David Lee", "mrn": "MRN005", "age": 67, "gender": "Male", "location": "Phoenix, AZ", "phone": "555-0105", "email": "david.lee@example.com"},
    {"id": "p6", "name": "Emily White", "mrn": "MRN006", "age": 41, "gender": "Female", "location": "Philadelphia, PA", "phone": "555-0106", "email": "emily.w@example.com"},
]

# Real Indian cities + coordinates so the doctor map / "near me" search works
# out of the box.
DOCTORS = [
    {"name": "Dr. Sarah Chen", "speciality": "Cardiologist", "hospital_name": "Pune General", "city": "Pune", "status": "free", "latitude": 18.5204, "longitude": 73.8567},
    {"name": "Dr. Michael Ramirez", "speciality": "Neurologist", "hospital_name": "Pune General", "city": "Pune", "status": "busy", "latitude": 18.5310, "longitude": 73.8446},
    {"name": "Dr. Jessica Patel", "speciality": "Pediatrician", "hospital_name": "City Children's Hospital", "city": "Mumbai", "status": "free", "latitude": 19.0760, "longitude": 72.8777},
    {"name": "Dr. David Rodriguez", "speciality": "Orthopedic Surgeon", "hospital_name": "Nashik Ortho Centre", "city": "Nashik", "status": "unavailable", "latitude": 19.9975, "longitude": 73.7898},
    {"name": "Dr. Linda Harris", "speciality": "Dermatologist", "hospital_name": "Central Medical", "city": "Nagpur", "status": "free", "latitude": 21.1458, "longitude": 79.0882},
    {"name": "Dr. Kevin Lee", "speciality": "General Practitioner", "hospital_name": "Northtown Clinic", "city": "Hyderabad", "status": "busy", "latitude": 17.3850, "longitude": 78.4867},
    {"name": "Dr. Olivia Martinez", "speciality": "Oncologist", "hospital_name": "St. Jude's Medical Center", "city": "Bengaluru", "status": "free", "latitude": 12.9716, "longitude": 77.5946},
    {"name": "Dr. Ben Carter", "speciality": "Gastroenterologist", "hospital_name": "Bayview Hospital", "city": "Jaipur", "status": "unavailable", "latitude": 26.9124, "longitude": 75.7873},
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
            # Always (re)set the known demo password so credentials are reliable.
            user.name = acc["name"]
            user.role = acc["role"]
            user.set_password(DEMO_PASSWORD)
            user.save()
            accounts[acc["role"]] = user
            self.stdout.write(f"  {'created' if created else 'updated'}: {acc['email']}")

        # Platform admin — the only account that reviews provider applications.
        # Also staff+superuser so the Django /admin/ site works out of the box.
        admin_user, admin_created = User.objects.get_or_create(
            email="admin@arogya.test",
            defaults={"name": "Platform Admin", "role": "admin"},
        )
        admin_user.name = "Platform Admin"
        admin_user.role = "admin"
        admin_user.is_staff = True
        admin_user.is_superuser = True
        admin_user.set_password(DEMO_PASSWORD)
        admin_user.save()
        accounts["admin"] = admin_user
        self.stdout.write(f"  {'created' if admin_created else 'updated'}: admin@arogya.test")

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
        for d in DOCTORS:
            # Seeded directory doctors are pre-approved so they keep showing to
            # patients (the patient-facing list filters approved only).
            Doctor.objects.update_or_create(
                name=d["name"],
                defaults={
                    "speciality": d["speciality"],
                    "hospital_name": d["hospital_name"],
                    "city": d["city"],
                    "status": d["status"],
                    "latitude": d.get("latitude"),
                    "longitude": d.get("longitude"),
                    "verification_status": "approved",
                },
            )
        # Link the demo doctor account to a directory entry.
        demo_doctor_dir, _ = Doctor.objects.update_or_create(
            name="Dr. Emily Carter",
            defaults={
                "speciality": "General Practitioner",
                "hospital_name": "Arogya Telehealth",
                "city": "Pune",
                "status": "free",
                "latitude": 18.5090,
                "longitude": 73.8310,
                "user": accounts["doctor"],
                "verification_status": "approved",
            },
        )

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

        self.stdout.write("Seeding inventory...")
        for item in INVENTORY:
            InventoryItem.objects.update_or_create(
                name=item["name"],
                brand=item["brand"],
                defaults={
                    "category": item["category"],
                    "quantity": item["quantity"],
                    "price": item["price"],
                    "low_stock_threshold": item["low_stock_threshold"],
                },
            )

        self.stdout.write("Seeding prescription queue...")
        from pharmacy.models import Prescription

        for patient_name, med_name, dosage, qty, instructions in [
            ("John Doe", "Amoxicillin 500mg", "500mg twice daily", 21, "After food. Finish the full course."),
            ("Maria Garcia", "Cetirizine 10mg", "10mg at night", 30, ""),
            ("David Lee", "Lisinopril 10mg", "10mg every morning", 90, "Monitor blood pressure weekly."),
        ]:
            item = InventoryItem.objects.filter(name=med_name).first()
            Prescription.objects.update_or_create(
                patient_name=patient_name,
                medication=med_name,
                defaults={
                    "doctor_name": "Dr. Emily Carter",
                    "inventory_item": item,
                    "dosage": dosage,
                    "quantity": qty,
                    "instructions": instructions,
                },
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

        self.stdout.write("Seeding provider verification profiles...")
        # Primary demo pharmacy account -> an approved Pharmacy profile so the
        # pharmacy console demo is not gated.
        Pharmacy.objects.update_or_create(
            user=accounts["pharmacy"],
            defaults={
                "name": "Central Pharmacy",
                "address": "12 Market Road",
                "city": "Metropolis",
                "pincode": "100001",
                "phone": "555-0150",
                "verification_status": "approved",
            },
        )

        # A pending doctor applicant (populates the admin review queue).
        pending_doctor, _ = User.objects.get_or_create(
            email="doctor2@arogya.test",
            defaults={"name": "Dr. Anil Kumar", "role": "doctor"},
        )
        pending_doctor.name = "Dr. Anil Kumar"
        pending_doctor.role = "doctor"
        pending_doctor.set_password(DEMO_PASSWORD)
        pending_doctor.save()
        Doctor.objects.update_or_create(
            user=pending_doctor,
            defaults={
                "name": "Dr. Anil Kumar",
                "speciality": "General Practitioner",
                "hospital_name": "Rural Health Centre",
                "city": "Nabarangpur",
                "qualification": "MBBS",
                "registration_council": "Odisha Medical Council",
                "credential_number": "OMC-2019-4471",
                "verification_status": "pending",
                "submitted_at": timezone.now(),
            },
        )
        self.stdout.write("  created/updated pending doctor: doctor2@arogya.test")

        # A pending pharmacy applicant.
        pending_pharmacy, _ = User.objects.get_or_create(
            email="pharmacy2@arogya.test",
            defaults={"name": "Janata Medical Store", "role": "pharmacy"},
        )
        pending_pharmacy.name = "Janata Medical Store"
        pending_pharmacy.role = "pharmacy"
        pending_pharmacy.set_password(DEMO_PASSWORD)
        pending_pharmacy.save()
        Pharmacy.objects.update_or_create(
            user=pending_pharmacy,
            defaults={
                "name": "Janata Medical Store",
                "address": "5 Station Bazaar",
                "city": "Nabarangpur",
                "pincode": "764059",
                "phone": "555-0202",
                "credential_number": "DL-PH-2021-8890",
                "verification_status": "pending",
                "submitted_at": timezone.now(),
            },
        )
        self.stdout.write("  created/updated pending pharmacy: pharmacy2@arogya.test")

        self.stdout.write(self.style.SUCCESS("Demo seed complete."))
        self.stdout.write("Demo credentials (password for all: %s):" % DEMO_PASSWORD)
        for acc in DEMO_ACCOUNTS:
            self.stdout.write(f"  {acc['role']:8s} {acc['email']}")
        self.stdout.write("  admin    admin@arogya.test")
        self.stdout.write("  doctor   doctor2@arogya.test   (pending verification)")
        self.stdout.write("  pharmacy pharmacy2@arogya.test  (pending verification)")
