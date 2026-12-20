import asyncio

from pathlib import Path

from fastapi import UploadFile, HTTPException

from app.config.settings import settings

from app.config.storage import (
    UPLOAD_DIR,
    TEMP_DIR
)

from app.utils.file_utils import (
    generate_video_filename,
    resolve_safe_path
)

from app.config.logging import logger

class FileService:

    async def save_temporary_upload(
        self,
        upload: UploadFile
    ):

        TEMP_DIR.mkdir(
            parents=True,
            exist_ok=True
        )

        filename = generate_video_filename()

        temp_path = resolve_safe_path(
            TEMP_DIR,
            filename
        )

        total_size = 0

        try:

            with temp_path.open("xb") as output:

                while True:

                    chunk = await upload.read(
                        settings.UPLOAD_CHUNK_SIZE
                    )

                    if not chunk:
                        break

                    total_size += len(chunk)

                    if (
                        total_size
                        > settings.max_upload_size_bytes
                    ):

                        raise HTTPException(
                            status_code=413,
                            detail=(
                                "Video exceeds the maximum "
                                f"size of "
                                f"{settings.MAX_UPLOAD_SIZE_MB} MB"
                            )
                        )

                    await asyncio.to_thread(
                        output.write,
                        chunk
                    )

            if total_size == 0:

                raise HTTPException(
                    status_code=400,
                    detail="Uploaded video is empty"
                )

            return temp_path, total_size

        except BaseException:

            await self.remove_file(temp_path)

            raise

    async def move_to_uploads(
        self,
        temp_path: Path
    ):

        UPLOAD_DIR.mkdir(
            parents=True,
            exist_ok=True
        )

        final_path = resolve_safe_path(
            UPLOAD_DIR,
            temp_path.name
        )

        await asyncio.to_thread(
            temp_path.replace,
            final_path
        )

        return final_path

    def get_video_path(
        self,
        stored_filename: str
    ):

        return resolve_safe_path(
            UPLOAD_DIR,
            stored_filename
        )

    async def remove_file(
        self,
        path: Path | None
    ):

        if path is None:
            return

        try:

            await asyncio.to_thread(
                path.unlink,
                missing_ok=True
            )

        except OSError:

            logger.error(
                "Could not remove stored file"
            )

file_service = FileService()