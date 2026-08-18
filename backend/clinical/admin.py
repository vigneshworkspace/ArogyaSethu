from django.contrib import admin

from .models import (
    Allergy,
    Appointment,
    AvailabilitySlot,
    Consultation,
    Doctor,
    HealthRecord,
    LabResult,
    Medication,
    Patient,
    XrayScreening,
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


@admin.register(AvailabilitySlot)
class AvailabilitySlotAdmin(admin.ModelAdmin):
    list_display = ["doctor", "date", "start_time", "end_time", "status"]
    list_filter = ["status", "date"]
    search_fields = ["doctor__name"]


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ["id", "doctor", "patient_user", "kind", "status", "created_at"]
    list_filter = ["kind", "status"]
    search_fields = ["doctor__name", "patient_user__email"]


admin.site.register(HealthRecord)
admin.site.register(Medication)
admin.site.register(Allergy)
admin.site.register(LabResult)


@admin.register(XrayScreening)
class XrayScreeningAdmin(admin.ModelAdmin):
    list_display = ["id", "label", "confidence", "doctor", "patient", "is_stub", "created_at"]
    list_filter = ["is_stub", "label"]
    search_fields = ["label", "doctor__email", "patient__name"]
