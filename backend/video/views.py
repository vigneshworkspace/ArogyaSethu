"""Video call-invite ViewSet + Agora token endpoint.

Endpoints (mounted under /api/video/):
  POST   calls/                  create an invite (caller = request.user)
  GET    calls/incoming/         ringing invites addressed to request.user (poll)
  GET    calls/outgoing/         invites the user has placed
  POST   calls/{id}/accept/      callee accepts
  POST   calls/{id}/decline/     callee declines
  POST   calls/{id}/end/         either party ends the call
  POST   token/                  Agora RTC join payload (signed)
  POST   rtm-token/              Agora RTM login token for the current user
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
    RtmTokenResponseSerializer,
    TokenRequestSerializer,
    TokenResponseSerializer,
)
from .services import build_rtc_token, build_rtm_token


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
        if getattr(self, "swagger_fake_view", False):
            return CallInvite.objects.none()  # schema-gen has no real user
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

    The token is signed for the *authenticated* user's id, so a caller can
    never obtain a token that lets them join as somebody else.
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = TokenRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = build_rtc_token(
            channel_name=serializer.validated_data["channel_name"],
            account=str(request.user.id),
        )
        return Response(payload, status=status.HTTP_200_OK)


@extend_schema(tags=["video"], request=None, responses=RtmTokenResponseSerializer)
class AgoraRtmTokenView(APIView):
    """Issue an Agora RTM (Signaling) login token for the current user.

    Fetched once per session by services/signaling.ts before rtm.login().
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        return Response(
            build_rtm_token(user_id=str(request.user.id)), status=status.HTTP_200_OK
        )
