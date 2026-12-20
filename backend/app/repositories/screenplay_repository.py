from pymongo import DESCENDING

from app.repositories.base_repository import (
    BaseRepository
)

from app.utils.object_id import to_object_id

class ScreenplayRepository(BaseRepository):

    def __init__(self):

        super().__init__("screenplays")

    async def get_latest_screenplay(
        self,
        video_id: str
    ):

        screenplays = await self.find_many(
            filters={
                "video_id": to_object_id(video_id)
            },
            limit=1,
            sort=[
                ("revision", DESCENDING)
            ]
        )

        return (
            screenplays[0]
            if screenplays
            else None
        )

    async def get_revisions(
        self,
        video_id: str,
        skip: int = 0,
        limit: int = 20
    ):

        return await self.find_many(
            filters={
                "video_id": to_object_id(video_id)
            },
            skip=skip,
            limit=limit,
            sort=[
                ("revision", DESCENDING)
            ]
        )

screenplay_repository = ScreenplayRepository()