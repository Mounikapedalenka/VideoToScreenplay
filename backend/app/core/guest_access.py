import re

from datetime import datetime, timedelta, timezone

from bson import ObjectId

from fastapi import HTTPException

from pymongo.errors import DuplicateKeyError

from app.config.database import get_database

from app.config.settings import settings


def guest_access_enabled():

    return (
        settings.AUTH_ENABLED
        and settings.GUEST_ACCESS_ENABLED
        and settings.PROCESSING_MODE == "hybrid"
    )


def get_guest_id(request):

    user = getattr(
        request.state,
        "auth_user",
        None
    )

    if user and user.get("role") == "guest":
        return user["sub"]

    return None


async def initialize_guest_indexes():

    db = await get_database()

    await db.videos.create_index([
        ("owner_id", 1),
        ("created_at", -1)
    ])

    await db.guest_quotas.create_index(
        "expires_at",
        expireAfterSeconds=0
    )


async def consume_quota(
    action: str,
    subject: str,
    limit: int
):

    db = await get_database()

    now = datetime.now(timezone.utc)

    day = now.strftime("%Y-%m-%d")

    quota_id = f"{day}:{action}:{subject}"

    query = {
        "_id": quota_id,
        "count": {"$lt": limit}
    }

    updates = {
        "$inc": {
            "count": 1
        },

        "$setOnInsert": {
            "expires_at": now + timedelta(days=2)
        }
    }

    try:

        result = await db.guest_quotas.update_one(
            query,
            updates,
            upsert=True
        )

    except DuplicateKeyError:

        result = await db.guest_quotas.update_one(
            query,
            updates,
            upsert=False
        )

    if (
        result.matched_count == 0
        and result.upserted_id is None
    ):

        raise HTTPException(
            status_code=429,
            detail="Guest demo limit reached. "
                   "Please try again tomorrow."
        )


async def require_guest_video(
    video_id: str,
    guest_id: str
):

    if not ObjectId.is_valid(video_id):

        raise HTTPException(
            status_code=404,
            detail="Video not found"
        )

    db = await get_database()

    video = await db.videos.find_one(
        {
            "_id": ObjectId(video_id),
            "owner_id": guest_id
        },
        {
            "_id": 1
        }
    )

    if video is None:

        raise HTTPException(
            status_code=404,
            detail="Video not found"
        )


async def authorize_guest_request(
    method: str,
    path: str,
    prefix: str,
    guest_id: str,
    headers
):

    if not guest_access_enabled():

        raise HTTPException(
            status_code=403,
            detail="Guest access is disabled"
        )

    relative_path = path.removeprefix(prefix)

    # Basic API information and project listing.

    if method in {"GET", "HEAD"}:

        if relative_path in {
            "/auth/me",
            "/health",
            "/database/health",
            "/videos"
        }:

            return

    # Guest video upload.

    if (
        method == "POST"
        and relative_path == "/videos/upload"
    ):

        try:

            content_length = int(
                headers.get("Content-Length", "")
            )

        except ValueError:

            raise HTTPException(
                status_code=411,
                detail="Content-Length is required"
            )

        max_body_bytes = (
            min(
                settings.max_upload_size_bytes,
                10 * 1024 * 1024
            )
            + 64 * 1024
        )

        if not 0 < content_length <= max_body_bytes:

            raise HTTPException(
                status_code=413,
                detail="Guest upload is too large"
            )

        await consume_quota(
            "upload",
            guest_id,
            10
        )

        await consume_quota(
            "upload",
            "global",
            20
        )

        return

    # Video details, original video and download.

    video_match = re.fullmatch(
        r"/videos/([a-f0-9]{24})"
        r"(?:/stream|/download)?",
        relative_path
    )

    if (
        method in {"GET", "HEAD"}
        and video_match
    ):

        await require_guest_video(
            video_match.group(1),
            guest_id
        )

        return
        # Browser-generated screenplay results.

    browser_match = re.fullmatch(
        r"/browser/([a-f0-9]{24})/results",
        relative_path
    )

    if (
        method in {"GET", "HEAD", "POST"}
        and browser_match
    ):

        await require_guest_video(
            browser_match.group(1),
            guest_id
        )

        return

    # Start AI workflow.

    start_match = re.fullmatch(
        r"/hybrid/([a-f0-9]{24})/start",
        relative_path
    )

    if method == "POST" and start_match:

        await require_guest_video(
            start_match.group(1),
            guest_id
        )

        await consume_quota(
            "workflow",
            guest_id,
            10
        )

        await consume_quota(
            "workflow",
            "global",
            20
        )

        return

    # Workflow status, frames and screenplay results.

    workflow_match = re.fullmatch(
        r"/hybrid/([a-f0-9]{24})/"
        r"(?:status|frames|"
        r"frames/[^/]+/image|"
        r"jobs/[^/]+/results/(?:[5-9]|1[0-2]))",
        relative_path
    )

    if (
        method in {"GET", "HEAD"}
        and workflow_match
    ):

        await require_guest_video(
            workflow_match.group(1),
            guest_id
        )

        return

    raise HTTPException(
        status_code=403,
        detail="This operation is unavailable "
               "for guest users"
    )