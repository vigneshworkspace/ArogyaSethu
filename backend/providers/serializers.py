"""Serializers for provider onboarding + admin verification.

Model fields stay snake_case; the global djangorestframework-camel-case
renderer/parser translate to/from camelCase on the wire (e.g. hospital_name
<-> hospitalName, credential_doc_url -> credentialDocUrl).
"""
from rest_framework import serializers

from clinical.models import Doctor
from pharmacy.models import Pharmacy


def _abs_doc_url(file_field, request):
    """Absolute URL for an uploaded document, or None when unset."""
    if not file_field:
        return None
    url = file_field.url
    return request.build_absolute_uri(url) if request is not None else url


# ---------------------------------------------------------------------------
# Apply (write) serializers — validate the multipart application payload.
# ---------------------------------------------------------------------------
class DoctorApplySerializer(serializers.ModelSerializer):
    class Meta:
        model = Doctor
        fields = [
            "speciality",
            "hospital_name",
            "city",
            "qualification",
            "registration_council",
            "credential_number",
            "credential_doc",
            "id_proof_doc",
        ]
        extra_kwargs = {
            "speciality": {"required": False, "allow_blank": True},
            "hospital_name": {"required": False, "allow_blank": True},
            "city": {"required": False, "allow_blank": True},
            "qualification": {"required": False, "allow_blank": True},
            "registration_council": {"required": False, "allow_blank": True},
            "credential_number": {"required": False, "allow_blank": True},
            "credential_doc": {"required": False},
            "id_proof_doc": {"required": False},
        }


class PharmacyApplySerializer(serializers.ModelSerializer):
    class Meta:
        model = Pharmacy
        fields = [
            "name",
            "address",
            "city",
            "pincode",
            "phone",
            "credential_number",
            "credential_doc",
            "id_proof_doc",
        ]
        extra_kwargs = {
            "name": {"required": False, "allow_blank": True},
            "address": {"required": False, "allow_blank": True},
            "city": {"required": False, "allow_blank": True},
            "pincode": {"required": False, "allow_blank": True},
            "phone": {"required": False, "allow_blank": True},
            "credential_number": {"required": False, "allow_blank": True},
            "credential_doc": {"required": False},
            "id_proof_doc": {"required": False},
        }


# ---------------------------------------------------------------------------
# Profile (read) serializers — used by /providers/me/, the apply response, and
# the admin detail endpoint. Emit absolute doc URLs + review audit trail.
# ---------------------------------------------------------------------------
class _ProviderProfileSerializer(serializers.ModelSerializer):
    credential_doc_url = serializers.SerializerMethodField()
    id_proof_doc_url = serializers.SerializerMethodField()
    reviewed_by = serializers.SerializerMethodField()
    user_name = serializers.SerializerMethodField()
    user_email = serializers.SerializerMethodField()

    def get_credential_doc_url(self, obj):
        return _abs_doc_url(obj.credential_doc, self.context.get("request"))

    def get_id_proof_doc_url(self, obj):
        return _abs_doc_url(obj.id_proof_doc, self.context.get("request"))

    def get_reviewed_by(self, obj):
        return obj.reviewed_by.name if obj.reviewed_by_id else None

    def get_user_name(self, obj):
        return obj.user.name if obj.user_id else None

    def get_user_email(self, obj):
        return obj.user.email if obj.user_id else None


class DoctorProfileSerializer(_ProviderProfileSerializer):
    class Meta:
        model = Doctor
        fields = [
            "id",
            "name",
            "speciality",
            "hospital_name",
            "city",
            "qualification",
            "registration_council",
            "credential_number",
            "verification_status",
            "review_note",
            "submitted_at",
            "reviewed_at",
            "reviewed_by",
            "user_name",
            "user_email",
            "credential_doc_url",
            "id_proof_doc_url",
        ]


class PharmacyProfileSerializer(_ProviderProfileSerializer):
    class Meta:
        model = Pharmacy
        fields = [
            "id",
            "name",
            "address",
            "city",
            "pincode",
            "phone",
            "credential_number",
            "verification_status",
            "review_note",
            "submitted_at",
            "reviewed_at",
            "reviewed_by",
            "user_name",
            "user_email",
            "credential_doc_url",
            "id_proof_doc_url",
        ]
