import asyncio

from bson import ObjectId

from fastapi import (
    UploadFile,
    HTTPException
)

from app.config.settings import settings

from app.config.logging import logger

from app.models.video import VideoDocument

from app.models.enums import VideoStatus

from app.repositories.video_repository import (
    video_repository
)

from app.services.file_service import (
    file_service
)

from app.services.media_service import (
    media_service
)

from app.services.gridfs_service import (
    gridfs_service
)

from app.utils.file_utils import (
    sanitize_filename,
    is_mp4_filename,
    has_mp4_signature
)


class UploadService:

    async def upload_video(
        self,
        title: str,
        upload: UploadFile,
        owner_id: str | None = None
    ):

        temp_path = None

        final_path = None

        gridfs_file_id = None

        database_write_started = False

        try:

            # Validate title

            title = title.strip()

            if not title or len(title) > 150:

                raise HTTPException(
                    status_code=400,
                    detail="Invalid project title"
                )

            # Validate filename

            original_filename = sanitize_filename(
                upload.filename or ""
            )

            if not is_mp4_filename(
                original_filename
            ):

                raise HTTPException(
                    status_code=415,
                    detail="Only MP4 videos are supported"
                )

            # Validate content type

            allowed_content_types = {
                "video/mp4",
                "application/mp4",
                "application/octet-stream",
                None
            }

            if (
                upload.content_type
                not in allowed_content_types
            ):

                raise HTTPException(
                    status_code=415,
                    detail="Unsupported video content type"
                )

            # Validate upload size

            if (
                upload.size is not None

                and upload.size
                > settings.max_upload_size_bytes
            ):

                raise HTTPException(
                    status_code=413,
                    detail="Video exceeds maximum file size"
                )

            # Save temporary video

            temp_path, file_size = (
                await file_service.save_temporary_upload(
                    upload
                )
            )

            # Validate MP4 signature

            valid_signature = await asyncio.to_thread(
                has_mp4_signature,
                temp_path
            )

            if not valid_signature:

                raise HTTPException(
                    status_code=415,
                    detail="File is not a supported MP4"
                )

            # Extract video metadata

            metadata = await media_service.probe_video(
                temp_path
            )

            await video_repository.get_collection()

            # Move into local working storage

            final_path = (
                await file_service.move_to_uploads(
                    temp_path
                )
            )

            relative_path = final_path.relative_to(
                settings.STORAGE_DIR
            ).as_posix()

            # Save durable copy to MongoDB GridFS

            if settings.VIDEO_STORAGE_BACKEND == "gridfs":

                gridfs_file_id = str(
                    ObjectId()
                )

                await gridfs_service.save_video(
                    file_id=gridfs_file_id,

                    path=final_path,

                    original_filename=original_filename
                )

            # Create video document

            document = VideoDocument(
                owner_id=owner_id,
                title=title,

                original_filename=original_filename,

                stored_filename=final_path.name,

                file_path=relative_path,

                storage_backend=(
                    settings.VIDEO_STORAGE_BACKEND
                ),

                gridfs_file_id=gridfs_file_id,

                file_size_bytes=file_size,

                duration_seconds=(
                    metadata.duration_seconds
                ),

                mime_type="video/mp4",

                width=metadata.width,

                height=metadata.height,

                fps=metadata.fps,

                total_frames=metadata.total_frames,

                video_codec=metadata.video_codec,

                audio_codec=metadata.audio_codec,

                has_audio=metadata.has_audio,

                format_name=metadata.format_name,

                bitrate=metadata.bitrate,

                status=VideoStatus.UPLOADED,

                metadata_verified=True
            )

            database_write_started = True

            video = await video_repository.create(
                document
            )

            logger.info(
                "Video uploaded | id=%s | storage=%s",
                video["id"],
                settings.VIDEO_STORAGE_BACKEND
            )

            return video

        except BaseException:

            # If metadata insertion has not been
            # attempted, clean up both storage copies.

            if not database_write_started:

                await file_service.remove_file(
                    final_path
                )

                if gridfs_file_id is not None:

                    try:

                        await gridfs_service.delete_video(
                            gridfs_file_id
                        )

                    except Exception:

                        logger.exception(
                            "Upload storage reconciliation required | "
                            "file_id=%s",
                            gridfs_file_id
                        )

            else:

                # Preserve stored data when the
                # database insert outcome is uncertain.

                logger.warning(
                    "Video metadata write outcome uncertain; "
                    "storage retained for reconciliation"
                )

            raise

        finally:

            await file_service.remove_file(
                temp_path
            )

            await upload.close()


upload_service = UploadService()