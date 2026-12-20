from pymongo import ASCENDING

from app.repositories.base_repository import (
    BaseRepository
)

from app.utils.object_id import to_object_id

class SceneRepository(BaseRepository):

    def __init__(self):

        super().__init__("scenes")

    async def get_scenes_by_video(
        self,
        video_id: str,
        skip: int = 0,
        limit: int = 100
    ):

        return await self.find_many(
            filters={
                "video_id": to_object_id(video_id)
            },
            skip=skip,
            limit=limit,
            sort=[
                ("scene_number", ASCENDING)
            ]
        )

    async def count_scenes(self, video_id: str):

        return await self.count({
            "video_id": to_object_id(video_id)
        })

scene_repository = SceneRepository()