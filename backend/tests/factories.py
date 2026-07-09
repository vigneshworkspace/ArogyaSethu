"""factory_boy factories for the Arogya Sethu backend.

The User factory routes through the custom manager's ``create_user`` so the
password is hashed and the instance is saved exactly once (no double-save
warning, no plaintext passwords).
"""
import factory
from django.contrib.auth import get_user_model

from accounts.models import UserRole

User = get_user_model()

DEFAULT_PASSWORD = "testpass123"


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    email = factory.Sequence(lambda n: f"user{n}@example.com")
    name = factory.Faker("name")
    role = UserRole.PATIENT

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        # Use the manager so set_password() runs and the row is persisted once.
        password = kwargs.pop("password", DEFAULT_PASSWORD)
        return model_class.objects.create_user(*args, password=password, **kwargs)


class DoctorFactory(UserFactory):
    role = UserRole.DOCTOR
    name = factory.Sequence(lambda n: f"Dr. Test {n}")


class PatientFactory(UserFactory):
    role = UserRole.PATIENT


class PharmacyFactory(UserFactory):
    role = UserRole.PHARMACY
    name = factory.Sequence(lambda n: f"Pharmacy {n}")
