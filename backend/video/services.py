"""Agora token issuance — STUB.

The user will wire real Agora token-signing later. The intended flow:

  * Agora RTC tokens are short-lived, server-signed credentials that let a
    client join a specific `channelName` with a given `uid` and `role`.
  * Signing requires the Agora App ID + App Certificate (kept server-side in
    settings.AGORA_APP_ID / settings.AGORA_APP_CERTIFICATE — never the
    browser). The standard approach is the `agora-token-builder` package:

        from agora_token_builder import RtcTokenBuilder
        token = RtcTokenBuilder.buildTokenWithUid(
            app_id, app_certificate, channel_name, uid, role, expire_ts,
        )

  * The frontend (VideoCall.tsx) calls client.join(appId, channel, token, uid).

Until that is wired, this returns a clearly-labelled placeholder so the rest of
the flow (invite -> accept -> token request) is exercisable end-to-end.
"""
import time

from django.conf import settings


def build_rtc_token(channel_name: str, uid: int = 0, expire_seconds: int = 3600) -> dict:
    """Return the join payload the frontend needs.

    TODO(user): sign with Agora app certificate. Replace the placeholder token
    below with a real RtcTokenBuilder.buildTokenWithUid(...) call once
    AGORA_APP_ID / AGORA_APP_CERTIFICATE are configured.
    """
    app_id = getattr(settings, "AGORA_APP_ID", "")
    expire_at = int(time.time()) + expire_seconds

    # --- STUB ---------------------------------------------------------------
    # A null/placeholder token works against an Agora project in "testing"
    # (App ID only, no certificate) mode. For a certificate-enabled project a
    # real signed token is REQUIRED — see module docstring.
    token = None  # placeholder: no signed token yet
    # ------------------------------------------------------------------------

    return {
        "appId": app_id,
        "channelName": channel_name,
        "uid": uid,
        "token": token,  # None -> frontend joins in testing mode
        "expireAt": expire_at,
        # Surfaces the stub status so the frontend/devs know signing is pending.
        "stub": True,
    }
