from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import CallInvite

User = get_user_model()


class CallInviteSerializer(serializers.ModelSerializer):
    # Lightweight read-only display fields for the frontend notification UI.
    caller_name = serializers.CharField(source="caller.name", read_only=True)
    caller_role = serializers.CharField(source="caller.role", read_only=True)
    callee_name = serializers.CharField(source="callee.name", read_only=True)

    class Meta:
        model = CallInvite
        fields = [
            "id",
            "caller",
            "callee",
            "caller_name",
            "caller_role",
            "callee_name",
            "channel_name",
            "status",
            "created_at",
        ]
        read_only_fields = ["caller", "channel_name", "status", "created_at"]


class CreateCallInviteSerializer(serializers.Serializer):
    # Caller specifies who they want to call.
    callee = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())


class TokenRequestSerializer(serializers.Serializer):
    # `uid` is deliberately NOT accepted: it is derived from the authenticated
    # user (services.rtc_uid_for) so nobody can mint a token for another
    # participant's identity. The response carries the uid to join with.
    channel_name = serializers.CharField()


class TokenResponseSerializer(serializers.Serializer):
    app_id = serializers.CharField(allow_blank=True)
    channel_name = serializers.CharField()
    uid = serializers.IntegerField()
    token = serializers.CharField(allow_null=True)
    expire_at = serializers.IntegerField()
    stub = serializers.BooleanField()
