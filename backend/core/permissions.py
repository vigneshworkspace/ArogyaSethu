"""Shared role-based access control (RBAC) permission classes.

Roles come from the custom User model (accounts.User.role) and match the
frontend UserRole enum string values: doctor / patient / pharmacy.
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


class IsAdmin(BasePermission):
    """Platform administrator — the only role that reviews provider applications."""

    message = "Only admin accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "admin"
        )


class IsApprovedDoctor(BasePermission):
    """A doctor whose linked profile has been admin-approved."""

    message = "Only approved doctor accounts may access this resource."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.role == "doctor"):
            return False
        profile = getattr(user, "doctor_profile", None)
        return bool(profile and profile.verification_status == "approved")


class IsApprovedPharmacy(BasePermission):
    """A pharmacy whose linked profile has been admin-approved."""

    message = "Only approved pharmacy accounts may access this resource."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.role == "pharmacy"):
            return False
        profile = getattr(user, "pharmacy_profile", None)
        return bool(profile and profile.verification_status == "approved")


class IsApprovedProvider(BasePermission):
    """An approved doctor OR an approved pharmacy.

    Used where either kind of verified provider may perform a write (e.g.
    creating a prescription in the queue). Composes the two approval checks
    with OR semantics that a plain permission_classes list cannot express.
    """

    message = "Only approved doctor or pharmacy accounts may access this resource."

    def has_permission(self, request, view):
        return bool(
            IsApprovedDoctor().has_permission(request, view)
            or IsApprovedPharmacy().has_permission(request, view)
        )
