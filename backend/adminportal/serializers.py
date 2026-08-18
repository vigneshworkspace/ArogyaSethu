"""Admin portal serializers. Fields emit camelCase via the global renderer."""
from django.contrib.auth import get_user_model
from rest_framework import serializers

User = get_user_model()


class AdminUserSerializer(serializers.ModelSerializer):
    """Admin view of a user — ``clerk_id``/``date_joined`` surface as
    ``clerkId``/``dateJoined`` (frontend AdminUser contract, src/api/admin.ts)."""

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "clerk_id", "date_joined"]
        read_only_fields = fields
