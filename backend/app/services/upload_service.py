import asyncio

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

from app.services.file_service import file_service

from app.services.media_service import media_service

from app.utils.file_utils import (
    sanitize_filename,
    is_mp4_filename,
    has_mp4_signature
)

class UploadService:

    async def upload_video(
        self,
        title: str,
        upload: UploadFile
    ):

        temp_path = None

        final_path = None

        database_write_started = False

        try:

            title = title.strip()

            if not title or len(title) > 150:

                raise HTTPException(
                    status_code=400,
                    detail="Invalid project title"
                )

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

            # Reject known oversized uploads early.

            if (
                upload.size is not None

                and upload.size
                > settings.max_upload_size_bytes
            ):

                raise HTTPException(
                    status_code=413,
                    detail="Video exceeds maximum file size"
                )

            # Save into temporary storage.

            temp_path, file_size = (
                await file_service.save_temporary_upload(
                    upload
                )
            )

            # Validate the file signature.

            valid_signature = await asyncio.to_thread(
                has_mp4_signature,
                temp_path
            )

            if not valid_signature:

                raise HTTPException(
                    status_code=415,
                    detail="File is not a supported MP4"
                )

            # Extract actual metadata.

            metadata = await media_service.probe_video(
                temp_path
            )

            # Verify database availability before moving.

            await video_repository.get_collection()

            # Move validated file into final storage.

            final_path = (
                await file_service.move_to_uploads(
                    temp_path
                )
            )

            relative_path = final_path.relative_to(
                settings.STORAGE_DIR
            ).as_posix()

            document = VideoDocument(
                title=title,

                original_filename=original_filename,

                stored_filename=final_path.name,

                file_path=relative_path,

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
                "Video uploaded | id=%s | size=%s",
                video["id"],
                file_size
            )

            return video

        except BaseException:

            # A database timeout can leave the insert
            # outcome uncertain. Preserve the final file
            # for reconciliation if a write was attempted.

            if not database_write_started:

                await file_service.remove_file(
                    final_path
                )

            else:

                logger.warning(
                    "Upload database outcome uncertain; "
                    "stored file retained for reconciliation"
                )

            raise

        finally:

            await file_service.remove_file(temp_path)

            await upload.close()

upload_service = UploadService()