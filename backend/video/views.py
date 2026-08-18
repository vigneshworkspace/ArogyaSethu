"""Video call-invite ViewSet + Agora token endpoint.

Endpoints (mounted under /api/video/):
  POST   calls/                  create an invite (caller = request.user)
  GET    calls/incoming/         ringing invites addressed to request.user (poll)
  GET    calls/outgoing/         invites the user has placed
  POST   calls/{id}/accept/      callee accepts
  POST   calls/{id}/decline/     callee declines
  POST   calls/{id}/end/         either party ends the call
  POST   token/                  Agora RTC join payload (STUB token)
"""
import uuid

from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import CallInvite, CallStatus
from .serializers import (
    CallInviteSerializer,
    CreateCallInviteSerializer,
    TokenRequestSerializer,
    TokenResponseSerializer,
)
from .services import AgoraNotConfigured, build_rtc_token, rtc_uid_for, user_may_join


@extend_schema(tags=["video"])
class CallInviteViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = CallInviteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # A user only ever sees invites they are part of.
        user = self.request.user
        return CallInvite.objects.filter(Q(caller=user) | Q(callee=user))

    @extend_schema(request=CreateCallInviteSerializer, responses=CallInviteSerializer)
    def create(self, request, *args, **kwargs):
        in_serializer = CreateCallInviteSerializer(data=request.data)
        in_serializer.is_valid(raise_exception=True)
        callee = in_serializer.validated_data["callee"]
        invite = CallInvite.objects.create(
            caller=request.user,
            callee=callee,
            channel_name=f"arogya-{uuid.uuid4().hex[:12]}",
            status=CallStatus.RINGING,
        )
        return Response(
            CallInviteSerializer(invite).data, status=status.HTTP_201_CREATED
        )

    @extend_schema(responses=CallInviteSerializer(many=True))
    @action(detail=False, methods=["get"])
    def incoming(self, request):
        """Poll target: ringing invites addressed to the current user."""
        invites = CallInvite.objects.filter(
            callee=request.user, status=CallStatus.RINGING
        )
        return Response(CallInviteSerializer(invites, many=True).data)

    @extend_schema(responses=CallInviteSerializer(many=True))
    @action(detail=False, methods=["get"])
    def outgoing(self, request):
        invites = CallInvite.objects.filter(caller=request.user)
        return Response(CallInviteSerializer(invites, many=True).data)

    def _transition(self, request, pk, new_status, allowed_roles):
        invite = self.get_object()
        # Only the callee may accept/decline; either party may end.
        if "callee" in allowed_roles and request.user != invite.callee:
            return Response({"detail": "Not the callee."}, status=status.HTTP_403_FORBIDDEN)
        invite.status = new_status
        invite.save(update_fields=["status", "updated_at"])
        return Response(CallInviteSerializer(invite).data)

    @extend_schema(responses=CallInviteSerializer)
    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        return self._transition(request, pk, CallStatus.ACCEPTED, {"callee"})

    @extend_schema(responses=CallInviteSerializer)
    @action(detail=True, methods=["post"])
    def decline(self, request, pk=None):
        return self._transition(request, pk, CallStatus.DECLINED, {"callee"})

    @extend_schema(responses=CallInviteSerializer)
    @action(detail=True, methods=["post"])
    def end(self, request, pk=None):
        return self._transition(request, pk, CallStatus.ENDED, set())


@extend_schema(tags=["video"], request=TokenRequestSerializer, responses=TokenResponseSerializer)
class AgoraTokenView(APIView):
    """Issue an Agora RTC join payload for a channel.

    The caller must be a participant in the consult that owns the channel, and
    the uid is derived server-side — the client cannot choose which identity it
    is granted, and cannot request a token for a consult it is not part of.

    403 = not a participant. 503 = AGORA_APP_ID unset on this server.
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = TokenRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        channel_name = serializer.validated_data["channel_name"]

        if not user_may_join(request.user, channel_name):
            # Same response whether the channel does not exist or belongs to
            # someone else — probing must not distinguish the two.
            return Response(
                {"detail": "You are not a participant in this call."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            payload = build_rtc_token(
                channel_name=channel_name,
                uid=rtc_uid_for(request.user),
            )
        except AgoraNotConfigured as exc:
            return Response(
                {"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        return Response(payload, status=status.HTTP_200_OK)
