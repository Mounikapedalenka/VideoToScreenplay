from pathlib import Path

from app.config.settings import settings

from app.config.storage import get_storage_status

from app.core.exceptions import (
    BadRequestException,
    FileTooLargeException,
    UnsupportedMediaException
)

from app.schemas.system import (
    SystemInfo,
    StorageInfo,
    VideoMetadataInput,
    VideoMetadataResult
)


class SystemService:

    @staticmethod
    def get_system_info() -> SystemInfo:

        return SystemInfo(
            application=settings.APP_NAME,
            version=settings.APP_VERSION,
            environment=settings.APP_ENV,
            development_stage=6,
            total_stages=16,
            supported_video_formats=["mp4"],
            supported_export_formats=["pdf", "txt"],
            max_upload_size_mb=(
                settings.MAX_UPLOAD_SIZE_MB
            ),
            max_video_duration_seconds=(
                settings.MAX_VIDEO_DURATION_SECONDS
            ),
            video_upload_enabled=True,
            ai_processing_enabled=False,
            export_enabled=False
        )

    @staticmethod
    def get_storage_info() -> StorageInfo:

        directories = get_storage_status()

        return StorageInfo(
            initialized=all(directories.values()),
            directories=directories
        )

    @staticmethod
    def validate_video_metadata(
        metadata: VideoMetadataInput
    ) -> VideoMetadataResult:

        filename = metadata.filename.strip()

        if not filename:

            raise BadRequestException(
                "Filename cannot be empty"
            )

        if (
            "/" in filename
            or "\\" in filename
            or "\x00" in filename
        ):

            raise BadRequestException(
                "Invalid filename"
            )

        extension = Path(
            filename
        ).suffix.lower()

        if extension != ".mp4":

            raise UnsupportedMediaException(
                "Only MP4 video files are supported"
            )

        if metadata.size_bytes <= 0:

            raise BadRequestException(
                "Video file size must be greater than zero"
            )

        if (
            metadata.size_bytes
            > settings.max_upload_size_bytes
        ):

            raise FileTooLargeException(
                f"Maximum file size is "
                f"{settings.MAX_UPLOAD_SIZE_MB} MB"
            )

        if metadata.duration_seconds <= 0:

            raise BadRequestException(
                "Video duration must be greater than zero"
            )

        if (
            metadata.duration_seconds
            > settings.MAX_VIDEO_DURATION_SECONDS
        ):

            raise BadRequestException(
                f"Maximum video duration is "
                f"{settings.MAX_VIDEO_DURATION_SECONDS} seconds"
            )

        return VideoMetadataResult(
            valid=True,
            filename=filename,
            size_bytes=metadata.size_bytes,
            duration_seconds=metadata.duration_seconds
        )


system_service = SystemService()