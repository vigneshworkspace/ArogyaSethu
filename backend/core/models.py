"""Shared verification primitives reused by provider profiles.

`VerifiableProvider` is an abstract mixin: it adds the credential-capture and
admin-review fields to any concrete provider model (clinical.Doctor,
pharmacy.Pharmacy). Being abstract, it creates no table of its own — the fields
are copied into each concrete model's migration.

Status string values are shared verbatim with the frontend (see the frozen
verification spec) and surface as camelCase on the wire.
"""
from django.conf import settings
from django.db import models


class VerificationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    SUSPENDED = "suspended", "Suspended"


class VerifiableProvider(models.Model):
    """Abstract mixin: credential capture + admin-review audit trail."""

    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
    )
    credential_number = models.CharField(max_length=100, blank=True)  # reg no / license no
    credential_doc = models.FileField(upload_to="credentials/", null=True, blank=True)
    id_proof_doc = models.FileField(upload_to="id_proofs/", null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    review_note = models.TextField(blank=True)  # rejection reason / suspension note

    class Meta:
        abstract = True
