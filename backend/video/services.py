"""Agora token issuance (RTC + RTM).

Agora tokens are short-lived, server-signed credentials that let a client join a
specific channel (RTC) or log into Signaling (RTM) as a specific identity.
Signing needs the App ID + App Certificate, which stay server-side
(settings.AGORA_APP_ID / settings.AGORA_APP_CERTIFICATE) and never reach the
browser.

Identity is always derived from the authenticated Django user by the caller in
views.py — the client never picks the uid/account it gets a token for.

If no App Certificate is configured the project is assumed to be in
App-ID-only testing mode: we return token=None with stub=True, which the SDKs
accept. A certificate-enabled project rejects a null token with
`CAN_NOT_GET_GATEWAY_SERVER: dynamic use static key` (RTC) / `-10005
DYNAMIC_ENABLED_BUT_STATIC_KEY` (RTM).
"""
import time

from agora_token_builder import RtcTokenBuilder, RtmTokenBuilder
from django.conf import settings

# Agora role constants. Every participant in a 1:1 consultation both sends and
# receives, so everyone is a publisher; RTM has a single user role.
ROLE_RTC_PUBLISHER = 1
ROLE_RTM_USER = 1

# RTC privileges are per-call and short; the RTM login lasts a whole session.
RTC_TTL_SECONDS = 3600
RTM_TTL_SECONDS = 24 * 3600


def _creds() -> tuple[str, str]:
    return (
        getattr(settings, "AGORA_APP_ID", "") or "",
        getattr(settings, "AGORA_APP_CERTIFICATE", "") or "",
    )


def build_rtc_token(
    channel_name: str,
    account: str,
    expire_seconds: int = RTC_TTL_SECONDS,
) -> dict:
    """Return the RTC join payload for `account` on `channel_name`.

    `account` is a string uid (the Django user id). The web SDK joins with
    `client.join(appId, channel, token, account)` and the token must have been
    signed for that exact string — hence buildTokenWithAccount, not
    buildTokenWithUid.
    """
    app_id, cert = _creds()
    expire_at = int(time.time()) + expire_seconds

    token = None
    if app_id and cert:
        token = RtcTokenBuilder.buildTokenWithAccount(
            app_id, cert, channel_name, account, ROLE_RTC_PUBLISHER, expire_at
        )

    return {
        "appId": app_id,
        "channelName": channel_name,
        "uid": account,
        "token": token,
        "expireAt": expire_at,
        # True => App-ID-only testing mode (no certificate configured).
        "stub": token is None,
    }


def build_rtm_token(user_id: str, expire_seconds: int = RTM_TTL_SECONDS) -> dict:
    """Return the RTM login payload for `user_id` (the Django user id)."""
    app_id, cert = _creds()
    expire_at = int(time.time()) + expire_seconds

    token = None
    if app_id and cert:
        token = RtmTokenBuilder.buildToken(
            app_id, cert, user_id, ROLE_RTM_USER, expire_at
        )

    return {
        "appId": app_id,
        "userId": user_id,
        "token": token,
        "expireAt": expire_at,
        "stub": token is None,
    }
