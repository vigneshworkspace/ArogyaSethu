from rest_framework import serializers


class ChatRequestSerializer(serializers.Serializer):
    prompt = serializers.CharField()
    # en / hi / es — defaults to English server-side.
    language = serializers.CharField(required=False, default="en", allow_blank=True)


class SymptomRequestSerializer(serializers.Serializer):
    symptoms = serializers.CharField()
    language = serializers.CharField(required=False, default="en", allow_blank=True)


class AIReplySerializer(serializers.Serializer):
    reply = serializers.CharField()
    language = serializers.CharField()


class PredictRequestSerializer(serializers.Serializer):
    """Body for POST /api/predict/<disease>/ — a flexible dict of clinical
    inputs. Feature keys vary by disease, so we validate shape (non-empty
    object), not specific keys. `features` is in JSON_CAMEL_CASE ignore_fields
    so its keys arrive verbatim (see config/settings.py)."""

    features = serializers.DictField(
        help_text="Clinical inputs, e.g. {\"glucose\": 126, \"bmi\": 31, \"age\": 54}.",
    )

    def validate_features(self, value):
        if not value:
            raise serializers.ValidationError("features must be a non-empty object.")
        return value


class RiskPredictionSerializer(serializers.Serializer):
    """Response shape for the risk screener (documents the camelCase contract)."""

    disease = serializers.CharField()
    risk = serializers.FloatField()
    level = serializers.ChoiceField(choices=["low", "moderate", "high"])
    topFactors = serializers.ListField(child=serializers.CharField())
    modelVersion = serializers.CharField()
    stub = serializers.BooleanField()
