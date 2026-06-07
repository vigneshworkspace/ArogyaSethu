"""Video call-invite persistence.

Replaces the in-browser mock call queue (frontend QueueUser /
VideoCallNotification in types.ts) with a real backend so two users can
discover and connect to each other on the deployed app.

Flow:
  1. Caller POSTs /api/video/calls/ -> creates a CallInvite (status=ringing),
     server assigns a unique channelName.
  2. Callee polls /api/video/calls/incoming/ -> sees ringing invites for them.
  3. Callee POSTs /api/video/calls/{id}/accept/ or /decline/.
  4. Both sides POST /api/video/token/ {channelName} to get an Agora RTC token
     (STUB until the user wires their Agora app certificate) and join.
"""
from django.conf import settings
from django.db import models


class CallStatus(models.TextChoices):
    RINGING = "ringing", "Ringing"
    ACCEPTED = "accepted", "Accepted"
    DECLINED = "declined", "Declined"
    ENDED = "ended", "Ended"


class CallInvite(models.Model):
    caller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="outgoing_calls",
    )
    callee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="incoming_calls",
    )
    channel_name = models.CharField(max_length=120, unique=True)
    status = models.CharField(
        max_length=20,
        choices=CallStatus.choices,
        default=CallStatus.RINGING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.caller} -> {self.callee} ({self.status})"
