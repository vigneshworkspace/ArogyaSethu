"""In-app REST endpoints that call the channel-agnostic AIService.

A future SMS webhook (see ai/services.py) calls the very same service, so the
business logic lives in one place and only the transport differs.
"""
import json

from django.http import StreamingHttpResponse
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import ml_mocks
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


def _maybe_json(value, default):
    """Multipart sends nested fields as JSON strings; JSON bodies send them typed."""
    if value in (None, ""):
        return default
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


@extend_schema(tags=["ai"], request=ChatRequestSerializer, responses=None)
class ChatStreamView(APIView):
    """MedChat streaming turn (SSE) with tool actions.

    Accepts JSON or multipart (for `image` / `audio` uploads, analyzed by the
    mock ML slots). Emits `data: {"text": ...}` chunks, one optional
    `data: {"actions": [...]}` event, then `data: [DONE]`.
    """

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def post(self, request):
        message = (request.data.get("message") or "").strip()
        if not message and not request.FILES:
            return Response({"detail": "message is required"}, status=status.HTTP_400_BAD_REQUEST)
        stream = AIService.chat_stream(
            message or "Please analyze my upload.",
            language=request.data.get("language"),
            history=_maybe_json(request.data.get("history"), []),
            location=_maybe_json(request.data.get("location"), None),
            image=request.FILES.get("image"),
            audio=request.FILES.get("audio"),
        )
        response = StreamingHttpResponse(stream, content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"  # don't let proxies buffer the stream
        return response


@extend_schema(tags=["ai"], responses=None)
class PredictView(APIView):
    """Risk Screener — mock per-disease prediction. TODO(user): real models in ml_mocks.py."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, disease: str):
        features = {k: v for k, v in request.data.items() if isinstance(v, (int, float))}
        return Response(ml_mocks.predict_risk(disease, features), status=status.HTTP_200_OK)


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
