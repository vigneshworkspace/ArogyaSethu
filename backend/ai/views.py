"""In-app REST endpoints that call the channel-agnostic AIService.

A future SMS webhook (see ai/services.py) calls the very same service, so the
business logic lives in one place and only the transport differs.
"""
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import AIReplySerializer, ChatRequestSerializer, SymptomRequestSerializer
from .services import AIService


@extend_schema(tags=["ai"], request=ChatRequestSerializer, responses=AIReplySerializer)
class ChatView(APIView):
    """MedChat — general health-information chat."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChatRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        language = serializer.validated_data.get("language") or "en"
        reply = AIService.chat(serializer.validated_data["prompt"], language)
        return Response({"reply": reply, "language": language}, status=status.HTTP_200_OK)


@extend_schema(tags=["ai"], request=SymptomRequestSerializer, responses=AIReplySerializer)
class SymptomCheckerView(APIView):
    """Symptom Checker — triage-style guidance."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = SymptomRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        language = serializer.validated_data.get("language") or "en"
        reply = AIService.analyze_symptoms(serializer.validated_data["symptoms"], language)
        return Response({"reply": reply, "language": language}, status=status.HTTP_200_OK)
