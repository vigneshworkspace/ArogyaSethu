from django.contrib import admin

from .models import InventoryItem, Pharmacy, Prescription, Sale, SaleItem


@admin.register(Pharmacy)
class PharmacyAdmin(admin.ModelAdmin):
    list_display = ["name", "city", "pincode", "user"]
    search_fields = ["name", "city"]


@admin.register(InventoryItem)
class InventoryItemAdmin(admin.ModelAdmin):
    list_display = ["name", "brand", "category", "quantity", "price", "gst_percent", "low_stock_threshold"]
    list_filter = ["category", "brand"]
    search_fields = ["name", "brand", "category"]


@admin.register(Prescription)
class PrescriptionAdmin(admin.ModelAdmin):
    list_display = ["medication", "patient_name", "doctor_name", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["medication", "patient_name", "doctor_name"]


class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0
    can_delete = False
    readonly_fields = [
        "inventory_item", "item_name", "qty", "unit_price", "gst_percent", "line_total",
    ]

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = [
        "bill_number", "pharmacy", "grand_total", "payment_mode", "created_by", "created_at",
    ]
    list_filter = ["payment_mode", "pharmacy"]
    search_fields = ["bill_number", "customer_name", "customer_phone"]
    readonly_fields = [
        "pharmacy", "bill_number", "prescription", "created_by", "customer_name",
        "customer_phone", "payment_mode", "subtotal", "tax_total", "discount",
        "grand_total", "created_at",
    ]
    inlines = [SaleItemInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
