from pymongo.errors import PyMongoError

from app.repositories.base_repository import BaseRepository
from app.models.enums import VideoStatus
from app.utils.object_id import to_object_id


class VideoRepository(BaseRepository):

    def __init__(self):
        super().__init__("videos")

    async def get_videos(
        self,
        page: int = 1,
        limit: int = 10,
        status: VideoStatus | None = None,
        owner_id: str | None = None
    ):
        filters = {}

        if owner_id is not None:
            filters["owner_id"] = owner_id

        if status is not None:
            filters["status"] = status.value

        skip = (page - 1) * limit

        videos = await self.find_many(
            filters=filters,
            skip=skip,
            limit=limit
        )

        total = await self.count(filters)

        return videos, total

    async def update_status(
        self,
        video_id: str,
        status: VideoStatus,
        error_message: str | None = None
    ):
        return await self.update_by_id(
            video_id,
            {
                "status": status.value,
                "error_message": error_message
            }
        )

    async def delete_registered_video(
        self,
        video_id: str
    ):
        collection = await self.get_collection()

        try:
            result = await collection.delete_one({
                "_id": to_object_id(video_id),
                "status": VideoStatus.REGISTERED.value,
                "file_path": None
            })

            return result.deleted_count == 1

        except PyMongoError as exc:
            self.handle_database_error(exc)


video_repository = VideoRepository()