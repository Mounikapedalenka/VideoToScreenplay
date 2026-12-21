import asyncio
import tempfile

from pathlib import Path

from bson import ObjectId

from fastapi import HTTPException

from gridfs import AsyncGridFSBucket

from gridfs.errors import NoFile

from pymongo.errors import PyMongoError

from app.config.database import get_database

from app.config.settings import settings

from app.config.logging import logger


class GridFSService:

    BUCKET_NAME = "video_uploads"

    CHUNK_SIZE = 255 * 1024

    def __init__(self):

        self.upload_lock = asyncio.Lock()

        self.restore_lock = asyncio.Lock()

    def get_bucket(self, database):

        return AsyncGridFSBucket(
            database,

            bucket_name=self.BUCKET_NAME,

            chunk_size_bytes=self.CHUNK_SIZE
        )

    def resolve_file_id(self, file_id: str):

        if not ObjectId.is_valid(file_id):

            raise HTTPException(
                status_code=422,
                detail="Invalid stored video ID"
            )

        return ObjectId(file_id)

    async def get_storage_usage(self, database):

        collection = database[
            f"{self.BUCKET_NAME}.files"
        ]

        cursor = await collection.aggregate(
            [
                {
                    "$group": {
                        "_id": None,

                        "total_bytes": {
                            "$sum": "$length"
                        }
                    }
                }
            ]
        )

        results = await cursor.to_list(
            length=1
        )

        if not results:
            return 0

        return results[0]["total_bytes"]

    async def save_video(
        self,
        file_id: str,
        path: Path,
        original_filename: str
    ):

        if not path.is_file():

            raise HTTPException(
                status_code=404,
                detail="Video file not found"
            )

        file_size = path.stat().st_size

        object_id = self.resolve_file_id(
            file_id
        )

        if (
            file_size <= 0

            or file_size
            > settings.max_upload_size_bytes
        ):

            raise HTTPException(
                status_code=413,
                detail="Invalid video file size"
            )

        async with self.upload_lock:

            try:

                database = await get_database()

                used_bytes = (
                    await self.get_storage_usage(
                        database
                    )
                )

                max_bytes = (
                    settings.GRIDFS_MAX_TOTAL_MB
                    * 1024
                    * 1024
                )

                if used_bytes + file_size > max_bytes:

                    raise HTTPException(
                        status_code=507,
                        detail=(
                            "Video storage quota exceeded"
                        )
                    )

                bucket = self.get_bucket(
                    database
                )

                with path.open("rb") as source:

                    await bucket.upload_from_stream_with_id(
                        object_id,

                        path.name,

                        source,

                        metadata={
                            "original_filename":
                                original_filename,

                            "mime_type":
                                "video/mp4"
                        }
                    )

                logger.info(
                    "Video saved to GridFS | id=%s | size=%s",
                    file_id,
                    file_size
                )

                return file_id

            except PyMongoError as exc:

                logger.exception(
                    "GridFS upload failed"
                )

                raise HTTPException(
                    status_code=503,
                    detail="Cloud video storage unavailable"
                ) from exc

    async def restore_to_path(
        self,
        file_id: str,
        destination: Path,
        expected_size: int
    ):

        object_id = self.resolve_file_id(
            file_id
        )

        async with self.restore_lock:

            if (
                destination.is_file()

                and destination.stat().st_size
                == expected_size
            ):

                return destination

            destination.parent.mkdir(
                parents=True,
                exist_ok=True
            )

            temporary_path = None

            try:

                database = await get_database()

                bucket = self.get_bucket(
                    database
                )

                with tempfile.NamedTemporaryFile(
                    mode="wb",

                    suffix=".part",

                    dir=destination.parent,

                    delete=False
                ) as output:

                    temporary_path = Path(
                        output.name
                    )

                    await bucket.download_to_stream(
                        object_id,
                        output
                    )

                if (
                    temporary_path.stat().st_size
                    != expected_size
                ):

                    raise HTTPException(
                        status_code=500,
                        detail="Restored video size mismatch"
                    )

                await asyncio.to_thread(
                    temporary_path.replace,
                    destination
                )

                logger.info(
                    "GridFS video restored | id=%s",
                    file_id
                )

                return destination

            except NoFile:

                raise HTTPException(
                    status_code=404,
                    detail="Cloud video file not found"
                ) from None

            except PyMongoError as exc:

                logger.exception(
                    "GridFS download failed"
                )

                raise HTTPException(
                    status_code=503,
                    detail="Unable to restore cloud video"
                ) from exc

            finally:

                if temporary_path is not None:

                    await asyncio.to_thread(
                        temporary_path.unlink,
                        missing_ok=True
                    )

    async def delete_video(
        self,
        file_id: str
    ):

        object_id = self.resolve_file_id(
            file_id
        )

        try:

            database = await get_database()

            bucket = self.get_bucket(
                database
            )

            await bucket.delete(
                object_id
            )

            logger.info(
                "GridFS video deleted | id=%s",
                file_id
            )

        except NoFile:

            return

        except PyMongoError as exc:

            logger.exception(
                "GridFS deletion failed | id=%s",
                file_id
            )

            raise HTTPException(
                status_code=503,
                detail="Cloud video cleanup failed"
            ) from exc


gridfs_service = GridFSService()