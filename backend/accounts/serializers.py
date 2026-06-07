"""Account serializers. All fields emit camelCase via the global renderer."""
from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Public shape of a user — matches frontend `User` (types.ts)."""

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "initials"]
        read_only_fields = ["id", "initials"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6, style={"input_type": "password"})

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "initials", "password"]
        read_only_fields = ["id", "initials"]

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User.objects.create_user(password=password, **validated_data)
        return user


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Login serializer — adds the user object to the token response so the
    SPA gets everything it needs (access, refresh, user) in one call."""

    username_field = User.USERNAME_FIELD  # "email"

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["name"] = user.name
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data
