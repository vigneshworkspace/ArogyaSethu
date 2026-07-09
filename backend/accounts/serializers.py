"""Account serializers. All fields emit camelCase via the global renderer."""
from django.contrib.auth import get_user_model
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Public shape of a user — matches frontend `User` (types.ts)."""

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "clerk_id", "initials"]
        read_only_fields = ["id", "clerk_id", "initials"]
