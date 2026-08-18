"""In-app REST endpoints that call the channel-agnostic AIService.

A future SMS webhook (see ai/services.py) calls the very same service, so the
business logic lives in one place and only the transport differs.
"""
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .risk import SUPPORTED_DISEASES, predict_risk
from .serializers import (
    AIReplySerializer,
    ChatRequestSerializer,
    PredictRequestSerializer,
    RiskPredictionSerializer,
    SymptomRequestSerializer,
)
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


@extend_schema(
    tags=["ai"],
    request=PredictRequestSerializer,
    responses=RiskPredictionSerializer,
    parameters=[
        OpenApiParameter(
            "disease",
            str,
            OpenApiParameter.PATH,
            description=f"One of: {', '.join(SUPPORTED_DISEASES)}.",
        ),
    ],
)
class PredictView(APIView):
    """RiskScreener — tabular disease-risk prediction (heuristic stub).

    ``POST /api/predict/<disease>/`` with body ``{"features": {...}}``. Any
    signed-in role may screen. The heuristic lives in ``ai/risk.py`` behind a
    frozen ``predict_risk`` signature so a real model can drop in later.
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, disease: str):
        if disease not in SUPPORTED_DISEASES:
            return Response(
                {"detail": f"Unknown disease '{disease}'. "
                           f"Expected one of: {', '.join(SUPPORTED_DISEASES)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = PredictRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = predict_risk(disease, serializer.validated_data["features"])
        # snake_case keys (top_factors/model_version) -> camelCase on the wire
        # via the global djangorestframework-camel-case renderer.
        return Response(result, status=status.HTTP_200_OK)
