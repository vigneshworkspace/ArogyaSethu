"""Set a user's role from the CLI — the only way to mint an admin.

Usage:
    python manage.py set_role <email-or-clerk_id> <role>

    role ∈ patient | doctor | pharmacy | admin

Identity lives in Clerk, so an admin cannot be self-registered nor self-assigned
via the API. This command is the admin bootstrap: look the user up by email or
Clerk id and set their role. Setting ``admin`` also flags is_staff/is_superuser
so the Django /admin/ site works. Idempotent.
"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from accounts.models import UserRole

User = get_user_model()

VALID_ROLES = [c[0] for c in UserRole.choices]


class Command(BaseCommand):
    help = "Set a user's role by email or clerk_id (admin bootstrap)."

    def add_arguments(self, parser):
        parser.add_argument(
            "identifier", help="The user's email address or Clerk id (sub)."
        )
        parser.add_argument(
            "role", choices=VALID_ROLES, help="patient | doctor | pharmacy | admin"
        )

    def handle(self, *args, **options):
        identifier = options["identifier"]
        role = options["role"]

        user = (
            User.objects.filter(email__iexact=identifier).first()
            or User.objects.filter(clerk_id=identifier).first()
        )
        if user is None:
            raise CommandError(f"No user found for '{identifier}'.")

        update_fields = ["role"]
        user.role = role
        if role == UserRole.ADMIN:
            user.is_staff = True
            user.is_superuser = True
            update_fields += ["is_staff", "is_superuser"]
        user.save(update_fields=update_fields)

        self.stdout.write(
            self.style.SUCCESS(
                f"Set role of {user.email} (clerkId={user.clerk_id}) to '{role}'."
            )
        )
