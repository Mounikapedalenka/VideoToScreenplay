import asyncio
from time import perf_counter

from pymongo import (
    AsyncMongoClient,
    ASCENDING,
    DESCENDING
)

from pymongo.errors import PyMongoError

from app.config.settings import settings
from app.config.logging import logger

from app.core.exceptions import (
    ServiceUnavailableException
)

class DatabaseManager:

    def __init__(self):

        self.client = None
        self.database = None
        self._lock = asyncio.Lock()

    async def connect(self):

        async with self._lock:

            if self.database is not None:
                return True

            client = None

            try:

                client = AsyncMongoClient(
                    settings.MONGODB_URI.get_secret_value(),

                    serverSelectionTimeoutMS=(
                        settings
                        .MONGODB_SERVER_SELECTION_TIMEOUT_MS
                    ),

                    connectTimeoutMS=(
                        settings
                        .MONGODB_CONNECT_TIMEOUT_MS
                    ),

                    maxPoolSize=(
                        settings.MONGODB_MAX_POOL_SIZE
                    ),

                    timeoutMS=(
    settings.MONGODB_OPERATION_TIMEOUT_MS
),

                    tz_aware=True,

                    appname="ScriptVisionAI"
                )

                await client.admin.command("ping")

                self.client = client

                self.database = client[
                    settings.MONGODB_DATABASE
                ]

                await self.initialize_indexes()

                logger.info(
                    "MongoDB connected | database=%s",
                    settings.MONGODB_DATABASE
                )

                return True

            except (PyMongoError, ValueError) as exc:

                self.client = None
                self.database = None

                if client is not None:
                    await client.close()

                logger.error(
                    "MongoDB connection failed | type=%s",
                    type(exc).__name__
                )

                if settings.DATABASE_REQUIRED:

                    raise RuntimeError(
                        "Required database is unavailable"
                    ) from None

                return False

    async def disconnect(self):

        async with self._lock:

            client = self.client

            self.client = None
            self.database = None

            if client is not None:

                await client.close()

                logger.info(
                    "MongoDB connection closed"
                )

    async def get_database(self):

        if self.database is None:

            try:
                connected = await self.connect()

            except RuntimeError:
                connected = False

            if not connected:

                raise ServiceUnavailableException(
                    "Database is unavailable"
                )

        return self.database

    async def ping(self):

        start_time = perf_counter()

        try:

            database = await self.get_database()

            await database.command("ping")

            return {
                "connected": True,
                "status": "connected",
                "latency_ms": round(
                    (perf_counter() - start_time) * 1000,
                    2
                )
            }

        except (
            PyMongoError,
            ServiceUnavailableException
        ):

            return {
                "connected": False,
                "status": "disconnected",
                "latency_ms": None
            }

    async def initialize_indexes(self):

        db = self.database

        # Videos

        await db.videos.create_index([
            ("created_at", DESCENDING),
            ("_id", DESCENDING)
        ])

        await db.videos.create_index("status")

        # Processing jobs

        await db.processing_jobs.create_index([
            ("video_id", ASCENDING),
            ("created_at", DESCENDING)
        ])

        await db.processing_jobs.create_index("status")

        # Scenes

        await db.scenes.create_index(
            [
                ("video_id", ASCENDING),
                ("scene_number", ASCENDING)
            ],
            unique=True
        )

        # Screenplays

        await db.screenplays.create_index(
            [
                ("video_id", ASCENDING),
                ("revision", DESCENDING)
            ],
            unique=True
        )

        logger.info(
            "MongoDB collections and indexes initialized"
        )

database_manager = DatabaseManager()

async def get_database():

    return await database_manager.get_database()