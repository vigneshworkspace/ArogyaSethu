"""Account serializers. All fields emit camelCase via the global renderer."""
from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import UserRole

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Public shape of a user — matches frontend `User` (types.ts)."""

    # Read-only computed provider verification status (camelCases to
    # verificationStatus). null for patient/admin; derived from the linked
    # provider profile for doctor/pharmacy ("unsubmitted" when none exists).
    verification_status = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "name", "email", "role", "initials",
            "verification_status", "clerk_id",
        ]
        read_only_fields = ["id", "initials", "clerk_id"]

    def get_verification_status(self, obj):
        if obj.role == UserRole.DOCTOR:
            profile = getattr(obj, "doctor_profile", None)
            return profile.verification_status if profile else "unsubmitted"
        if obj.role == UserRole.PHARMACY:
            profile = getattr(obj, "pharmacy_profile", None)
            return profile.verification_status if profile else "unsubmitted"
        # patient / admin have no verification concept.
        return None


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6, style={"input_type": "password"})

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "initials", "password"]
        read_only_fields = ["id", "initials"]

    def validate_role(self, value):
        # Admin accounts are provisioned only via seed_demo / management, never
        # by self-registration.
        if value == UserRole.ADMIN:
            raise serializers.ValidationError("Admin accounts cannot self-register.")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User.objects.create_user(password=password, **validated_data)
        return user


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Login serializer — adds the user object to the token response so the
    SPA gets everything it needs (access, refresh, user) in one call."""

    username_field = User.USERNAME_FIELD  # "email"

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["name"] = user.name
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data
