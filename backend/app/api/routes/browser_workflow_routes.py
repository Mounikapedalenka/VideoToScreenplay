from datetime import datetime, timezone

from bson import ObjectId

from fastapi import (
    APIRouter,
    HTTPException,
    Request,
    Response
)

from pymongo.errors import PyMongoError

from app.config.database import get_database

from app.core.guest_access import consume_quota

from app.core.browser_result_validation import (
    MAX_RESULT_BYTES,
    decode_browser_result,
    validate_browser_result
)


router = APIRouter(
    prefix="/browser",
    tags=["Browser Workflow"]
)


# -----------------------------------------
# Verify video ownership
# -----------------------------------------

async def require_browser_video(
    request,
    video_id
):

    user = getattr(
        request.state,
        "auth_user",
        None
    )

    if (
        not isinstance(user, dict)
        or user.get("role") not in {
            "guest",
            "owner"
        }
    ):

        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    if not ObjectId.is_valid(video_id):

        raise HTTPException(
            status_code=404,
            detail="Video not found"
        )

    db = await get_database()

    query = {
        "_id": ObjectId(video_id)
    }

    if user["role"] == "guest":

        query["owner_id"] = user["sub"]

    try:

        video = await db.videos.find_one(
            query
        )

    except PyMongoError:

        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable"
        ) from None

    if video is None:

        raise HTTPException(
            status_code=404,
            detail="Video not found"
        )

    return db, video, user


# -----------------------------------------
# Retrieve browser results
# -----------------------------------------

@router.get("/{video_id}/results")
async def read_browser_result(
    video_id: str,
    request: Request,
    response: Response
):

    db, video, _ = await require_browser_video(
        request,
        video_id
    )

    response.headers["Cache-Control"] = (
        "private, no-store"
    )

    try:

        result = await db.browser_workflow_results.find_one(
            {
                "_id": video["_id"]
            },
            {
                "_id": 0,
                "owner_id": 0
            }
        )

    except PyMongoError:

        raise HTTPException(
            status_code=503,
            detail="Browser result storage unavailable"
        ) from None

    return {
        "success": True,
        "data": result
    }


# -----------------------------------------
# Save browser-generated results
# -----------------------------------------

@router.post("/{video_id}/results")
async def save_browser_result(
    video_id: str,
    request: Request,
    response: Response
):

    db, video, user = await require_browser_video(
        request,
        video_id
    )

    response.headers["Cache-Control"] = (
        "private, no-store"
    )

    if not video.get("metadata_verified"):

        raise HTTPException(
            status_code=409,
            detail="An uploaded, verified video is required"
        )

    content_type = (
        request.headers
        .get("content-type", "")
        .split(";")[0]
        .strip()
        .lower()
    )

    if content_type != "application/json":

        raise HTTPException(
            status_code=415,
            detail="Expected application/json"
        )

    raw = bytearray()

    async for chunk in request.stream():

        if len(raw) + len(chunk) > MAX_RESULT_BYTES:

            raise HTTPException(
                status_code=413,
                detail="Browser result exceeds 1 MiB"
            )

        raw.extend(chunk)

    try:

        result = decode_browser_result(
            raw
        )

        report = validate_browser_result(
            result,
            video
        )

    except ValueError as exc:

        raise HTTPException(
            status_code=422,
            detail=str(exc)
        ) from None

    try:

        if user["role"] == "guest":

            await consume_quota(
                "workflow",
                user["sub"],
                10
            )

            await consume_quota(
                "workflow",
                "global",
                20
            )

        saved_at = datetime.now(
            timezone.utc
        ).isoformat()

        record = {

            "video_id": str(video["_id"]),

            "saved_at": saved_at,

            "source": "client_generated",

            "server_validation": report,

            "result": result
        }

        await db.browser_workflow_results.replace_one(
            {
                "_id": video["_id"]
            },
            {
                "_id": video["_id"],

                "owner_id": video.get("owner_id"),

                **record
            },
            upsert=True
        )

    except PyMongoError:

        raise HTTPException(
            status_code=503,
            detail="Browser result storage unavailable"
        ) from None

    return {

        "success": True,

        "message": "Browser screenplay saved",

        "data": {

            "video_id": record["video_id"],

            "saved_at": saved_at,

            "source": record["source"],

            "server_validation": report
        }
    }