"""Custom user model: email login + role (doctor/patient/pharmacy)."""
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models


class UserRole(models.TextChoices):
    # String values mirror the frontend UserRole enum in types.ts.
    DOCTOR = "doctor", "Doctor"
    PATIENT = "patient", "Patient"
    PHARMACY = "pharmacy", "Pharmacy"
    ADMIN = "admin", "Admin"


class UserManager(BaseUserManager):
    """Manager for the email-based custom user."""

    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("Users must have an email address.")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", UserRole.DOCTOR)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self._create_user(email, password, **extra_fields)


def _derive_initials(name: str) -> str:
    """Best-effort initials from a display name (e.g. 'John Doe' -> 'JD')."""
    parts = [p for p in (name or "").split() if p]
    if not parts:
        return ""
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


class User(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=150)
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.PATIENT,
    )
    # Clerk user id (the JWT `sub`). Identity lives in Clerk; role/verification
    # stay in Django. Null for seeded/legacy accounts until they sign in via
    # Clerk and get linked by matching email.
    clerk_id = models.CharField(
        max_length=255, unique=True, null=True, blank=True, db_index=True
    )
    # Cached initials for avatar display (frontend User.initials).
    initials = models.CharField(max_length=4, blank=True)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(auto_now_add=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        ordering = ["email"]

    def __str__(self):
        return f"{self.name} <{self.email}> ({self.role})"

    def save(self, *args, **kwargs):
        if not self.initials and self.name:
            self.initials = _derive_initials(self.name)
        super().save(*args, **kwargs)
