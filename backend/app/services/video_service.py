from math import ceil

from fastapi import HTTPException
from pymongo.errors import PyMongoError

from app.models.video import VideoDocument
from app.models.enums import VideoStatus

from app.schemas.video import (
    VideoCreate,
    VideoUpdate,
)

from app.services.gridfs_service import (
    gridfs_service,
)

from app.config.logging import logger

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
        owner_id: str | None = None,
    ):

        if page < 1:
            raise HTTPException(
                status_code=422,
                detail="Page must be greater than zero"
            )

        if limit < 1:
            raise HTTPException(
                status_code=422,
                detail="Limit must be greater than zero"
            )

        videos, total = await video_repository.get_videos(
            page=page,
            limit=limit,
            status=status,
            owner_id=owner_id,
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

        storage_backend = video.get(
            "storage_backend",
            "local"
        )

        if storage_backend == "gridfs":

            gridfs_file_id = video.get(
                "gridfs_file_id"
            )

            if not gridfs_file_id:
                raise NotFoundException(
                    "Cloud video reference not found"
                )

            path = await gridfs_service.restore_to_path(
                file_id=gridfs_file_id,
                destination=path,
                expected_size=video["file_size_bytes"],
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

        video = await self.get_video(
            video_id
        )

        allowed_statuses = {
            VideoStatus.REGISTERED.value,
            VideoStatus.UPLOADED.value,
        }

        if video["status"] not in allowed_statuses:
            raise ConflictException(
                "Video cannot be deleted in its "
                "current processing state"
            )

        scene_detection = (
            video.get("scene_detection") or {}
        )

        if not isinstance(scene_detection, dict):
            raise ConflictException(
                "Invalid scene detection state"
            )

        blocked_scene_statuses = [
            "pending",
            "running",
            "completed",
            "failed",
        ]

        if (
            scene_detection.get("status")
            in blocked_scene_statuses
        ):
            raise ConflictException(
                "Video has scene detection dependencies"
            )

        video_object_id = to_object_id(
            video_id
        )

        # -----------------------------------------
        # CHECK DEPENDENT RECORDS
        # -----------------------------------------

        for repository in [
            job_repository,
            scene_repository,
            screenplay_repository,
        ]:

            count = await repository.count(
                {
                    "video_id": {
                        "$in": [
                            video_object_id,
                            video_id,
                        ]
                    }
                }
            )

            if count > 0:
                raise ConflictException(
                    "Video has dependent records"
                )

        # -----------------------------------------
        # GET STORAGE REFERENCES
        # -----------------------------------------

        stored_filename = video.get(
            "stored_filename"
        )

        gridfs_file_id = video.get(
            "gridfs_file_id"
        )

        path = (
            file_service.get_video_path(
                stored_filename
            )
            if stored_filename
            else None
        )

        collection = (
            await video_repository.get_collection()
        )

        # -----------------------------------------
        # DELETE VIDEO METADATA
        # -----------------------------------------

        try:

            result = await collection.delete_one(
                {
                    "_id": video_object_id,
                    "status": video["status"],
                    "stored_filename": stored_filename,
                    "gridfs_file_id": gridfs_file_id,
                    "scene_detection.status": {
                        "$nin": blocked_scene_statuses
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

        # -----------------------------------------
        # VERIFY DATABASE DELETION
        # -----------------------------------------

        if result.deleted_count != 1:
            raise ConflictException(
                "Video changed before deletion"
            )

        # -----------------------------------------
        # CLEAN UP STORED FILES
        # -----------------------------------------

        # Clean up stored copies only after
        # metadata deletion succeeds.

        try:

            if gridfs_file_id is not None:

                await gridfs_service.delete_video(
                    gridfs_file_id
                )

            if path is not None:

                await file_service.remove_file(
                    path
                )

            await (
                screenplay_validation_repository
                .delete_reports(video_id)
            )

        except Exception as exc:

            logger.exception(
                "Video metadata deleted but storage "
                "cleanup requires reconciliation | "
                "video_id=%s | gridfs_id=%s",
                video_id,
                gridfs_file_id,
            )

            raise HTTPException(
                status_code=503,
                detail=(
                    "Video record removed, but storage "
                    "cleanup requires reconciliation"
                ),
            ) from exc

        # -----------------------------------------
        # SUCCESS RESPONSE
        # -----------------------------------------

        return {
            "id": video_id,
            "deleted": True,
        }


# -----------------------------------------
# SERVICE INSTANCE
# -----------------------------------------

video_service = VideoService()