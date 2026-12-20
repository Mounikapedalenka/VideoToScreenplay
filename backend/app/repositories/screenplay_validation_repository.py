from bson import ObjectId

from pymongo.errors import DuplicateKeyError

from app.config.database import get_database

from app.utils.object_id import to_object_id

from app.schemas.screenplay_validation import (
    ScreenplayValidationReport,
)

class ScreenplayValidationRepository:

    COLLECTION_NAME = "screenplay_validations"

    DRAFT_COLLECTION_NAME = "screenplay_drafts"

    async def get_collection(self):

        database = await get_database()

        return database[self.COLLECTION_NAME]

    async def get_draft(self, video_id: str):

        database = await get_database()

        collection = database[
            self.DRAFT_COLLECTION_NAME
        ]

        return await collection.find_one(
            {
                "_id": to_object_id(video_id)
            }
        )

    async def get_report(
        self,
        source_fingerprint: str,
    ):

        collection = await self.get_collection()

        document = await collection.find_one(
            {
                "_id": source_fingerprint
            }
        )

        if document is None:

            return None

        return ScreenplayValidationReport.model_validate(
            document["report"]
        )

    async def has_previous_report(
        self,
        video_id: str,
    ):

        collection = await self.get_collection()

        document = await collection.find_one(
            {
                "video_id": to_object_id(video_id)
            },
            {
                "_id": 1
            }
        )

        return document is not None

    async def save_report(
        self,
        report: ScreenplayValidationReport,
    ):

        collection = await self.get_collection()

        document = {
            "video_id": to_object_id(report.video_id),

            "validation_run_id":
                report.validation_run_id,

            "generation_run_id":
                report.generation_run_id,

            "integration_run_id":
                report.integration_run_id,

            "source_fingerprint":
                report.source_fingerprint,

            "outcome":
                report.outcome,

            "report":
                report.model_dump(mode="json"),

            "created_at":
                report.generated_at,
        }

        try:

            await collection.update_one(
                {
                    "_id": report.source_fingerprint
                },
                {
                    "$setOnInsert": document
                },
                upsert=True
            )

        except DuplicateKeyError:

            # Another request may have already saved
            # the same validation result.
            pass

        saved_report = await self.get_report(
            report.source_fingerprint
        )

        if saved_report is None:

            raise RuntimeError(
                "Unable to persist validation report"
            )

        return saved_report

    async def delete_reports(
        self,
        video_id: str,
    ):

        collection = await self.get_collection()

        result = await collection.delete_many(
            {
                "video_id": to_object_id(video_id)
            }
        )

        return result.deleted_count

screenplay_validation_repository = (
    ScreenplayValidationRepository()
)