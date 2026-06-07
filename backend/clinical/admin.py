from django.contrib import admin

from .models import (
    Allergy,
    Consultation,
    Doctor,
    HealthRecord,
    LabResult,
    Medication,
    Patient,
)


@admin.register(Patient)
class PatientAdmin(admin.ModelAdmin):
    list_display = ["name", "mrn", "age", "gender", "location"]
    search_fields = ["name", "mrn"]


@admin.register(Doctor)
class DoctorAdmin(admin.ModelAdmin):
    list_display = ["name", "speciality", "hospital_name", "city", "status"]
    list_filter = ["speciality", "city", "status"]
    search_fields = ["name", "speciality", "city"]


@admin.register(Consultation)
class ConsultationAdmin(admin.ModelAdmin):
    list_display = ["title", "patient_name", "doctor", "date", "status"]
    list_filter = ["status"]
    search_fields = ["title", "patient_name", "doctor"]


admin.site.register(HealthRecord)
admin.site.register(Medication)
admin.site.register(Allergy)
admin.site.register(LabResult)
