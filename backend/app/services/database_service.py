from app.config.database import database_manager

from app.schemas.database import DatabaseHealth

from app.core.exceptions import (
    ServiceUnavailableException
)

class DatabaseService:

    async def get_health(self):

        result = await database_manager.ping()

        if not result["connected"]:

            raise ServiceUnavailableException(
                "Database connection unavailable"
            )

        return DatabaseHealth(**result)

database_service = DatabaseService()