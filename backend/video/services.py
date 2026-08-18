"""Agora RTC token issuance.

A token is a short-lived, server-signed credential that lets ONE uid join ONE
channel. Signing needs the App ID + App Certificate, which stay server-side in
settings (never the browser, never the JS bundle).

Two modes, decided by whether AGORA_APP_CERTIFICATE is set:

  * Certificate set -> a real signed AccessToken (``006`` format).
  * Certificate empty -> ``token: None``, which is what an Agora project in
    "testing" mode (App ID only, certificate disabled in the console) expects.

The switch that actually matters is the console toggle: a certificate-ENABLED
project rejects a null token, and a testing-mode project rejects a signed one,
so the setting and the console must agree.

No App ID at all is a configuration error rather than a mode — the endpoint
503s instead of handing back a payload that fails opaquely inside the SDK.
"""
import re
import time

from django.conf import settings
from django.db.models import Q

# Role_Publisher = 1 (broadcaster), Role_Subscriber = 2 (audience-only).
# Consults are two-way, so both parties publish.
ROLE_PUBLISHER = 1
ROLE_SUBSCRIBER = 2

# Agora caps token validity at 24h. One hour keeps the blast radius of a leaked
# token small; clients renew off onTokenPrivilegeWillExpire.
DEFAULT_EXPIRE_SECONDS = 3600


class AgoraNotConfigured(RuntimeError):
    """AGORA_APP_ID is unset — no client can join anything."""


# Two channel families exist. Appointment channels come from
# clinical.Appointment.channel_name; ad-hoc call channels come from
# video.CallInvite.channel_name (``arogya-<12 hex>``).
_APPOINTMENT_CHANNEL = re.compile(r"^arogya-appt-(\d+)$")


def rtc_uid_for(user) -> int:
    """The RTC uid this user always joins as.

    Derived from the primary key so it is stable across reconnects and unique
    per user. Agora requires 1..2^32-1 — pk 0 does not occur in Django, and the
    modulo is a guard against a pathologically large pk rather than an expected
    path.
    """
    return (int(user.pk) % (2**32 - 1)) or 1


def user_may_join(user, channel_name: str) -> bool:
    """Is `user` a participant in the consult that owns `channel_name`?

    Without this check any authenticated user could POST an arbitrary channel
    name and be handed a valid token for someone else's consultation. Denies by
    default: a channel name matching no known record returns False.

    Terminal states: a `cancelled` appointment and a `declined` invite can never
    be joined. `ended` deliberately still mints — a dropped call marks itself
    ended via the hang-up path, and the participants must be able to rejoin.
    """
    if not channel_name or not getattr(user, "pk", None):
        return False

    match = _APPOINTMENT_CHANNEL.match(channel_name)
    if match:
        from clinical.models import Appointment, AppointmentStatus

        return (
            Appointment.objects.filter(pk=int(match.group(1)))
            .exclude(status=AppointmentStatus.CANCELLED)
            .filter(Q(patient_user=user) | Q(doctor__user=user))
            .exists()
        )

    from .models import CallInvite, CallStatus

    return (
        CallInvite.objects.filter(channel_name=channel_name)
        .exclude(status=CallStatus.DECLINED)
        .filter(Q(caller=user) | Q(callee=user))
        .exists()
    )


def build_rtc_token(
    channel_name: str,
    uid: int,
    expire_seconds: int = DEFAULT_EXPIRE_SECONDS,
    role: int = ROLE_PUBLISHER,
) -> dict:
    """Return the join payload a client needs for `channel_name` as `uid`.

    `uid` MUST be the uid the client then joins with — Agora validates the pair
    and a mismatch fails the join with an unhelpful error. Callers derive it
    server-side (see views.AgoraTokenView) rather than trusting the request
    body, so one user cannot mint a token for another user's identity.
    """
    app_id = getattr(settings, "AGORA_APP_ID", "")
    app_certificate = getattr(settings, "AGORA_APP_CERTIFICATE", "")

    if not app_id:
        raise AgoraNotConfigured("AGORA_APP_ID is not configured on this server.")

    expire_at = int(time.time()) + expire_seconds

    token = None
    if app_certificate:
        # Imported lazily so a deployment running in testing mode (no
        # certificate) does not need the package installed at all.
        from agora_token_builder import RtcTokenBuilder

        token = RtcTokenBuilder.buildTokenWithUid(
            app_id, app_certificate, channel_name, uid, role, expire_at
        )

    return {
        "appId": app_id,
        "channelName": channel_name,
        "uid": uid,
        "token": token,  # None -> client joins in testing mode
        "expireAt": expire_at,
        # False once real signing is in play. Kept so clients that branch on it
        # keep working.
        "stub": token is None,
    }
