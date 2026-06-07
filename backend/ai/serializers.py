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
