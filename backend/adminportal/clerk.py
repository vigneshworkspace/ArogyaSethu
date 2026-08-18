"""Clerk Backend API helper — admin role sync (PRD §11.2, §5.5).

`set_user_role` PATCHes a user's Clerk ``publicMetadata.role``. It is the ONLY
side-effecting Clerk call in the admin flow. The role-change view calls it
*before* any local mirror write, so a Clerk failure leaves the local DB
untouched (Clerk-first, mirror-on-success — job-6 edge case #4).

The call is guarded behind env: the bearer is ``settings.CLERK_SECRET_KEY``
(empty by default in dev, so a real request 401s → ``ClerkAPIError`` — never a
silent success). Tests mock this function (or ``httpx.patch``); no live Clerk
traffic runs in CI.
"""
import httpx
from django.conf import settings


class ClerkAPIError(Exception):
    """Raised on ANY failure talking to the Clerk Backend API."""


def set_user_role(clerk_id: str, role: str) -> None:
    """PATCH Clerk publicMetadata.role for ``clerk_id``. Raises ClerkAPIError.

    Clerk's metadata PATCH merges ``public_metadata`` shallowly, so only
    ``role`` is touched.
    """
    url = f"{settings.CLERK_API_BASE}/v1/users/{clerk_id}/metadata"
    try:
        resp = httpx.patch(
            url,
            json={"public_metadata": {"role": role}},
            headers={"Authorization": f"Bearer {settings.CLERK_SECRET_KEY}"},
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        raise ClerkAPIError(f"clerk request failed: {exc}") from exc
    if resp.status_code >= 400:
        raise ClerkAPIError(f"clerk returned {resp.status_code}")
