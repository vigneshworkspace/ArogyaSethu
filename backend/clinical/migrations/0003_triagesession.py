import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("clinical", "0002_doctor_pincode_doctor_rating_alter_doctor_user_and_more"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="TriageSession",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("session_uuid", models.UUIDField(unique=True)),
                ("level", models.CharField(choices=[("RED", "RED"), ("YELLOW", "YELLOW"), ("GREEN", "GREEN"), ("BLUE", "BLUE")], max_length=6)),
                ("rationale", models.TextField()),
                ("specialty_hint", models.CharField(blank=True, max_length=64)),
                ("layer_used", models.CharField(max_length=16)),
                ("red_flag_hit", models.CharField(blank=True, max_length=64)),
                ("used_stub", models.BooleanField(default=False)),
                ("llm_mode", models.CharField(max_length=32)),
                ("transcript", models.JSONField(default=list)),
                ("cough_result", models.JSONField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="triage_sessions", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
    ]
