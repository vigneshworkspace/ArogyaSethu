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
    channel_name = serializers.CharField()
    # No uid/account field: the identity a token is signed for is always the
    # authenticated user, never client-supplied (see views.AgoraTokenView).


class TokenResponseSerializer(serializers.Serializer):
    app_id = serializers.CharField(allow_blank=True)
    channel_name = serializers.CharField()
    # String uid (the Django user id) — the SDK joins with this exact value.
    uid = serializers.CharField()
    token = serializers.CharField(allow_null=True)
    expire_at = serializers.IntegerField()
    stub = serializers.BooleanField()


class RtmTokenResponseSerializer(serializers.Serializer):
    app_id = serializers.CharField(allow_blank=True)
    user_id = serializers.CharField()
    token = serializers.CharField(allow_null=True)
    expire_at = serializers.IntegerField()
    stub = serializers.BooleanField()
