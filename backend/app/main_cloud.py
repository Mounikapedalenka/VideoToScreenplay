import asyncio

from contextlib import asynccontextmanager

from fastapi import FastAPI

from fastapi.middleware.cors import CORSMiddleware

from app.config.settings import settings
from app.core.guest_access import (
    initialize_guest_indexes
)
from app.config.storage import initialize_storage
from app.api.routes.browser_workflow_routes import (
    router as browser_workflow_router
)
from app.config.database import database_manager

from app.config.logging import logger

from app.core.security import validate_auth_settings

from app.core.exception_handlers import (
    register_exception_handlers
)

from app.middleware.auth_middleware import (
    AuthenticationMiddleware
)

from app.middleware.request_middleware import (
    RequestMiddleware
)

from app.api.routes.auth_routes import (
    router as auth_router
)

from app.api.routes.videos import (
    router as videos_router
)

from app.api.routes.health import (
    router as health_router
)

from app.api.routes.database import (
    router as database_router
)

from app.api.routes.system import (
    router as system_router
)

from app.api.routes.hybrid_workflow_routes import (
    router as workflow_router
)

from app.repositories.processing_repository import (
    client,
    initialize_processing_indexes
)

from app.repositories.full_workflow_repository import (
    initialize_workflow_indexes
)


@asynccontextmanager
async def lifespan(app):

    logger.info(
        "Starting lightweight ScriptVision cloud API"
    )

    initialize_storage()

    connected = await database_manager.connect()

    if not connected:

        raise RuntimeError(
            "MongoDB connection is required"
        )

    try:

        await asyncio.to_thread(
            initialize_processing_indexes
        )

        await asyncio.to_thread(
            initialize_workflow_indexes
        )
        await initialize_guest_indexes()


        logger.info("Cloud API startup completed")

        yield

    finally:

        await database_manager.disconnect()

        await asyncio.to_thread(
            client.close
        )


def create_cloud_app():

    validate_auth_settings()

    if settings.PROCESSING_MODE != "hybrid":

        raise RuntimeError(
            "Cloud API requires PROCESSING_MODE=hybrid"
        )

    if (
        settings.VIDEO_STORAGE_BACKEND != "gridfs"
        or settings.FRAME_STORAGE_BACKEND != "gridfs"
    ):

        raise RuntimeError(
            "Cloud API requires GridFS storage"
        )

    app = FastAPI(
        title="ScriptVision Hybrid API",

        version=settings.APP_VERSION,

        lifespan=lifespan,

        docs_url=(
            None
            if settings.is_production
            else "/docs"
        ),

        redoc_url=None,

        openapi_url=(
            None
            if settings.is_production
            else "/openapi.json"
        )
    )

    register_exception_handlers(app)

    app.add_middleware(
        AuthenticationMiddleware
    )

    for router in [
        auth_router,
        videos_router,
        health_router,
        database_router,
        system_router,
        workflow_router,
        browser_workflow_router
    ]:

        app.include_router(
            router,
            prefix=settings.API_PREFIX
        )

    return app


app = create_cloud_app()

tracked_app = RequestMiddleware(app)

application = CORSMiddleware(
    app=tracked_app,

    allow_origins=[
        settings.FRONTEND_URL.strip().rstrip("/")
    ],

    allow_credentials=False,

    allow_methods=[
        "GET",
        "POST",
        "PATCH",
        "PUT",
        "DELETE",
        "OPTIONS"
    ],

    allow_headers=[
        "Accept",
        "Content-Type",
        "Authorization"
    ],

    expose_headers=[
        "X-Request-ID",
        "X-Process-Time"
    ]
)