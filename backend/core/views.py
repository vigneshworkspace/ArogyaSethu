from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    """Liveness probe — no auth required."""

    permission_classes = [AllowAny]

    @extend_schema(
        responses=inline_serializer(
            name="HealthResponse",
            fields={"status": serializers.CharField()},
        ),
        summary="Health check",
        tags=["core"],
    )
    def get(self, request):
        return Response({"status": "ok"}, status=status.HTTP_200_OK)
