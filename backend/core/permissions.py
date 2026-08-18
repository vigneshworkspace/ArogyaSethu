"""Shared role-based access control (RBAC) permission classes.

Roles come from the custom User model (accounts.User.role) and match the
frontend UserRole enum string values: doctor / patient / pharmacy / admin.
"""
from rest_framework.permissions import BasePermission


class IsDoctor(BasePermission):
    message = "Only doctor accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "doctor"
        )


class IsPatient(BasePermission):
    message = "Only patient accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "patient"
        )


class IsPharmacy(BasePermission):
    message = "Only pharmacy accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "pharmacy"
        )


class IsDoctorOrPharmacy(BasePermission):
    """Clinical staff (doctor) or pharmacy — used for inventory/queue writes."""

    message = "Only doctor or pharmacy accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ("doctor", "pharmacy")
        )


class IsAdminRole(BasePermission):
    """Platform admin (accounts.User.role == 'admin') — NOT Django is_staff."""
    message = "Only admin accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "admin"
        )


class IsAdmin(IsAdminRole):
    """Contract name for the admin-portal (job-6 Task 7). Identical to
    ``IsAdminRole``: only ``accounts.User.role == 'admin'`` passes."""
    pass
