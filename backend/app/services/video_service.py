from math import ceil

from fastapi import HTTPException
from pymongo.errors import PyMongoError

from app.models.video import VideoDocument
from app.models.enums import VideoStatus

from app.schemas.video import (
    VideoCreate,
    VideoUpdate,
)

from app.schemas.system import VideoMetadataInput

from app.services.system_service import system_service
from app.services.file_service import file_service

from app.repositories.video_repository import (
    video_repository,
)

from app.repositories.screenplay_validation_repository import (
    screenplay_validation_repository,
)
from app.repositories.job_repository import (
    job_repository,
)

from app.repositories.scene_repository import (
    scene_repository,
)

from app.repositories.screenplay_repository import (
    screenplay_repository,
)

from app.utils.object_id import to_object_id

from app.core.exceptions import (
    NotFoundException,
    ConflictException,
)


class VideoService:

    # -----------------------------------------
    # CREATE VIDEO
    # -----------------------------------------

    # Retained for Stage 3 compatibility.

    async def create_video(
        self,
        payload: VideoCreate,
    ):

        metadata = VideoMetadataInput(
            filename=payload.filename,
            size_bytes=payload.size_bytes,
            duration_seconds=payload.duration_seconds,
        )

        validated = (
            system_service.validate_video_metadata(
                metadata
            )
        )

        document = VideoDocument(
            title=payload.title,
            original_filename=validated.filename,
            file_size_bytes=validated.size_bytes,
            duration_seconds=validated.duration_seconds,
        )

        return await video_repository.create(
            document
        )

    # -----------------------------------------
    # GET VIDEO BY ID
    # -----------------------------------------

    async def get_video(
        self,
        video_id: str,
    ):

        video = await video_repository.find_by_id(
            video_id
        )

        if video is None:
            raise NotFoundException(
                "Video record not found"
            )

        return video

    # -----------------------------------------
    # GET ALL VIDEOS
    # -----------------------------------------

    async def get_videos(
        self,
        page: int,
        limit: int,
        status: VideoStatus | None = None,
    ):

        if page < 1:
            raise HTTPException(
                status_code=422,
                detail="Page must be greater than zero",
            )

        if limit < 1:
            raise HTTPException(
                status_code=422,
                detail="Limit must be greater than zero",
            )

        videos, total = (
            await video_repository.get_videos(
                page=page,
                limit=limit,
                status=status,
            )
        )

        return {
            "items": videos,
            "total": total,
            "page": page,
            "limit": limit,
            "total_pages": ceil(total / limit),
        }

    # -----------------------------------------
    # UPDATE VIDEO
    # -----------------------------------------

    async def update_video(
        self,
        video_id: str,
        payload: VideoUpdate,
    ):

        video = await video_repository.update_by_id(
            video_id,
            {
                "title": payload.title,
            },
        )

        if video is None:
            raise NotFoundException(
                "Video record not found"
            )

        return video

    # -----------------------------------------
    # GET VIDEO FILE
    # -----------------------------------------

    async def get_video_file(
        self,
        video_id: str,
    ):

        video = await self.get_video(
            video_id
        )

        stored_filename = video.get(
            "stored_filename"
        )

        if not stored_filename:
            raise NotFoundException(
                "No uploaded video file exists"
            )

        path = file_service.get_video_path(
            stored_filename
        )

        if not path.is_file():
            raise NotFoundException(
                "Stored video file not found"
            )

        return video, path

    # -----------------------------------------
    # DELETE VIDEO
    # -----------------------------------------

    async def delete_video(
        self,
        video_id: str,
    ):

        # Step 1: Verify video exists

        video = await self.get_video(
            video_id
        )
        await screenplay_validation_repository.delete_reports(
            video_id
        )

        # Step 2: Check allowed video statuses

        allowed_statuses = {
            VideoStatus.REGISTERED.value,
            VideoStatus.UPLOADED.value,
        }

        if video["status"] not in allowed_statuses:
            raise ConflictException(
                "Video cannot be deleted in "
                "its current processing state"
            )

        # Step 3: Check scene detection status

        scene_detection = (
            video.get("scene_detection") or {}
        )

        blocked_scene_statuses = {
            "pending",
            "running",
            "completed",
            "failed",
        }

        if not isinstance(scene_detection, dict):
            raise ConflictException(
                "Invalid scene detection state"
            )

        scene_status = scene_detection.get(
            "status"
        )

        if scene_status in blocked_scene_statuses:
            raise ConflictException(
                "Video has scene detection dependencies"
            )

        # Step 4: Check dependent records

        filters = {
            "video_id": to_object_id(video_id)
        }

        for repository in [
            job_repository,
            scene_repository,
            screenplay_repository,
        ]:

            count = await repository.count(
                filters
            )

            if count > 0:
                raise ConflictException(
                    "Video has dependent records"
                )

        # Step 5: Get stored file information

        stored_filename = video.get(
            "stored_filename"
        )

        path = (
            file_service.get_video_path(
                stored_filename
            )
            if stored_filename
            else None
        )

        # Step 6: Get MongoDB collection

        collection = (
            await video_repository.get_collection()
        )

        # Step 7: Delete with atomic status checks

        try:

            result = await collection.delete_one(
                {
                    "_id": to_object_id(video_id),

                    "status": video["status"],

                    "stored_filename": stored_filename,

                    "scene_detection.status": {
                        "$nin": [
                            "pending",
                            "running",
                            "completed",
                            "failed",
                        ]
                    },
                }
            )

        except PyMongoError as exc:

            video_repository.handle_database_error(
                exc
            )

            raise HTTPException(
                status_code=503,
                detail="Database deletion failed",
            ) from exc

        # Step 8: Verify database deletion

        if result.deleted_count != 1:
            raise ConflictException(
                "Video changed before deletion "
                "or has scene detection dependencies"
            )

        # Step 9: Remove physical video file

        if path is not None:
            await file_service.remove_file(
                path
            )

        # Step 10: Return success response

        return {
            "id": video_id,
            "deleted": True,
        }


# -----------------------------------------
# SERVICE INSTANCE
# -----------------------------------------

video_service = VideoService()