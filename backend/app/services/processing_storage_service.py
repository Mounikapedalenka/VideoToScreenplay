import logging

from pathlib import Path

from tempfile import NamedTemporaryFile

from threading import Lock

from bson import ObjectId

from gridfs import GridFSBucket

from gridfs.errors import NoFile

from app.config.settings import settings

from app.core.processing_config import (
    UPLOAD_DIR,
    FRAMES_DIR,
    VIDEO_GRIDFS_BUCKET,
    FRAME_GRIDFS_BUCKET,
)


logger = logging.getLogger(__name__)


class ProcessingStorageService:

    def __init__(self):

        self._upload_lock = Lock()

        self._restore_lock = Lock()


    # -----------------------------------------
    # Convert string into MongoDB ObjectId
    # -----------------------------------------

    @staticmethod
    def resolve_object_id(value):

        if not ObjectId.is_valid(value):

            raise ValueError(
                "Invalid GridFS file ID"
            )

        return ObjectId(value)


    # -----------------------------------------
    # GridFS buckets
    # -----------------------------------------

    def get_video_bucket(self, database):

        return GridFSBucket(
            database,
            bucket_name=VIDEO_GRIDFS_BUCKET
        )


    def get_frame_bucket(self, database):

        return GridFSBucket(
            database,
            bucket_name=FRAME_GRIDFS_BUCKET
        )


    # -----------------------------------------
    # Calculate frame storage usage
    # -----------------------------------------

    def get_frame_storage_usage(
        self,
        database
    ):

        collection = database[
            f"{FRAME_GRIDFS_BUCKET}.files"
        ]

        result = list(
            collection.aggregate([
                {
                    "$group": {
                        "_id": None,
                        "total_bytes": {
                            "$sum": "$length"
                        }
                    }
                }
            ])
        )

        if not result:

            return 0

        return result[0]["total_bytes"]


    # -----------------------------------------
    # Read and validate local frame image
    # -----------------------------------------

    def read_local_image(self, file_path):

        path = Path(file_path).resolve()

        if not path.is_relative_to(
            FRAMES_DIR.resolve()
        ):

            raise ValueError(
                "Invalid frame storage path"
            )

        if not path.is_file():

            raise FileNotFoundError(
                "Extracted frame does not exist"
            )

        max_bytes = (
            settings.FRAME_GRIDFS_MAX_IMAGE_MB
            * 1024
            * 1024
        )

        with path.open("rb") as source:

            content = source.read(
                max_bytes + 1
            )

        if not content:

            raise ValueError(
                "Frame image is empty"
            )

        if len(content) > max_bytes:

            raise ValueError(
                "Frame image exceeds storage limit"
            )

        if not content.startswith(
            b"\xff\xd8\xff"
        ):

            raise ValueError(
                "Frame image is not a valid JPEG"
            )

        return content


    # -----------------------------------------
    # Save a frame and thumbnail
    # -----------------------------------------

    def save_frame_files(
        self,
        database,
        frame_data
    ):

        image_content = self.read_local_image(
            frame_data["image_path"]
        )

        thumbnail_content = None

        if frame_data.get("thumbnail_path"):

            thumbnail_content = (
                self.read_local_image(
                    frame_data["thumbnail_path"]
                )
            )

        required_bytes = len(
            image_content
        )

        if thumbnail_content is not None:

            required_bytes += len(
                thumbnail_content
            )

        max_total_bytes = (
            settings.FRAME_GRIDFS_MAX_TOTAL_MB
            * 1024
            * 1024
        )

        bucket = self.get_frame_bucket(
            database
        )

        image_id = ObjectId()

        thumbnail_id = (
            ObjectId()
            if thumbnail_content is not None
            else None
        )

        attempted_ids = []

        with self._upload_lock:

            current_usage = (
                self.get_frame_storage_usage(
                    database
                )
            )

            if (
                current_usage + required_bytes
                > max_total_bytes
            ):

                raise RuntimeError(
                    "MongoDB frame storage limit reached. "
                    "Remove unused test data before retrying."
                )

            try:

                attempted_ids.append(image_id)

                bucket.upload_from_stream_with_id(
                    image_id,

                    (
                        f"{frame_data['frame_id']}"
                        "_image.jpg"
                    ),

                    image_content,

                    metadata={
                        "video_id": str(
                            frame_data["video_id"]
                        ),

                        "job_id": str(
                            frame_data["job_id"]
                        ),

                        "frame_id": str(
                            frame_data["frame_id"]
                        ),

                        "kind": "image",

                        "mime_type": "image/jpeg"
                    }
                )

                if thumbnail_content is not None:

                    attempted_ids.append(
                        thumbnail_id
                    )

                    bucket.upload_from_stream_with_id(
                        thumbnail_id,

                        (
                            f"{frame_data['frame_id']}"
                            "_thumbnail.jpg"
                        ),

                        thumbnail_content,

                        metadata={
                            "video_id": str(
                                frame_data["video_id"]
                            ),

                            "job_id": str(
                                frame_data["job_id"]
                            ),

                            "frame_id": str(
                                frame_data["frame_id"]
                            ),

                            "kind": "thumbnail",

                            "mime_type": "image/jpeg"
                        }
                    )

            except Exception:

                # Remove files uploaded during
                # this failed frame operation.

                for file_id in attempted_ids:

                    try:

                        bucket.delete(file_id)

                    except NoFile:

                        pass

                    except Exception:

                        logger.exception(
                            "Frame cleanup failed: %s",
                            file_id
                        )

                raise

        logger.info(
            "Frame saved to GridFS | frame_id=%s",
            frame_data["frame_id"]
        )

        return {
            "storage_backend": "gridfs",

            "image_gridfs_id": str(
                image_id
            ),

            "thumbnail_gridfs_id": (
                str(thumbnail_id)
                if thumbnail_id is not None
                else None
            ),

            "image_size_bytes": len(
                image_content
            ),

            "thumbnail_size_bytes": (
                len(thumbnail_content)

                if thumbnail_content is not None

                else None
            )
        }


    # -----------------------------------------
    # Retrieve image directly from GridFS
    # -----------------------------------------

    def read_frame(
        self,
        database,
        frame,
        thumbnail=False
    ):

        use_thumbnail = (
            thumbnail

            and bool(
                frame.get(
                    "thumbnail_gridfs_id"
                )
            )
        )

        file_id = (
            frame.get("thumbnail_gridfs_id")

            if use_thumbnail

            else frame.get("image_gridfs_id")
        )

        if not file_id:

            raise FileNotFoundError(
                "GridFS image reference not found"
            )

        object_id = self.resolve_object_id(
            file_id
        )

        bucket = self.get_frame_bucket(
            database
        )

        stream = bucket.open_download_stream(
            object_id
        )

        try:

            metadata = stream.metadata or {}

            expected_kind = (
                "thumbnail"

                if use_thumbnail

                else "image"
            )

            if (
                metadata.get("video_id")
                != str(frame["video_id"])

                or metadata.get("frame_id")
                != str(frame["frame_id"])

                or metadata.get("kind")
                != expected_kind
            ):

                raise ValueError(
                    "Frame storage metadata mismatch"
                )

            max_bytes = (
                settings.FRAME_GRIDFS_MAX_IMAGE_MB
                * 1024
                * 1024
            )

            if (
                stream.length <= 0

                or stream.length > max_bytes
            ):

                raise ValueError(
                    "Invalid stored image size"
                )

            content = stream.read()

            if len(content) != stream.length:

                raise ValueError(
                    "Incomplete stored image"
                )

            return content

        finally:

            stream.close()


    # -----------------------------------------
    # Restore original video from GridFS
    # -----------------------------------------

    def restore_video(
        self,
        database,
        video
    ):

        file_id = video.get(
            "gridfs_file_id"
        )

        stored_filename = video.get(
            "stored_filename"
        )

        if not file_id or not stored_filename:

            raise FileNotFoundError(
                "Video GridFS storage reference is missing"
            )

        if (
            "/" in stored_filename

            or "\\" in stored_filename

            or stored_filename in {".", ".."}
        ):

            raise ValueError(
                "Invalid stored video filename"
            )

        expected_size = video.get(
            "file_size_bytes"
        )

        if not isinstance(
            expected_size,
            int
        ) or expected_size <= 0:

            raise ValueError(
                "Invalid stored video size"
            )

        destination = (
            UPLOAD_DIR / stored_filename
        ).resolve()

        if not destination.is_relative_to(
            UPLOAD_DIR.resolve()
        ):

            raise ValueError(
                "Invalid video destination"
            )

        object_id = self.resolve_object_id(
            file_id
        )

        bucket = self.get_video_bucket(
            database
        )

        UPLOAD_DIR.mkdir(
            parents=True,
            exist_ok=True
        )

        with self._restore_lock:

            # Reuse an existing local copy
            # when its size matches.

            if (
                destination.is_file()

                and destination.stat().st_size
                == expected_size
            ):

                return destination

            temp_path = None

            try:

                with NamedTemporaryFile(
                    mode="wb",

                    suffix=".part",

                    dir=UPLOAD_DIR,

                    delete=False
                ) as output:

                    temp_path = Path(
                        output.name
                    )

                    bucket.download_to_stream(
                        object_id,
                        output
                    )

                if (
                    temp_path.stat().st_size
                    != expected_size
                ):

                    raise RuntimeError(
                        "Restored video size mismatch"
                    )

                temp_path.replace(
                    destination
                )

                logger.info(
                    "Video restored from GridFS | id=%s",
                    file_id
                )

                return destination

            except NoFile as exc:

                raise FileNotFoundError(
                    "Original video is missing from GridFS"
                ) from exc

            finally:

                if temp_path is not None:

                    temp_path.unlink(
                        missing_ok=True
                    )


processing_storage_service = (
    ProcessingStorageService()
)