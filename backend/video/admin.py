from django.contrib import admin

from .models import CallInvite


@admin.register(CallInvite)
class CallInviteAdmin(admin.ModelAdmin):
    list_display = ["channel_name", "caller", "callee", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["channel_name"]
