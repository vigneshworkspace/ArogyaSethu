from django.contrib import admin

from .models import InventoryItem, Pharmacy, Prescription


@admin.register(Pharmacy)
class PharmacyAdmin(admin.ModelAdmin):
    list_display = ["name", "city", "verification_status", "credential_number", "submitted_at"]
    list_filter = ["verification_status", "city"]
    search_fields = ["name", "city", "credential_number"]


@admin.register(InventoryItem)
class InventoryItemAdmin(admin.ModelAdmin):
    list_display = ["name", "brand", "category", "quantity", "price", "low_stock_threshold"]
    list_filter = ["category", "brand"]
    search_fields = ["name", "brand", "category"]


@admin.register(Prescription)
class PrescriptionAdmin(admin.ModelAdmin):
    list_display = ["medication", "patient_name", "doctor_name", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["medication", "patient_name", "doctor_name"]
