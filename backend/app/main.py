from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from fastapi.middleware.cors import CORSMiddleware

from app.config.settings import settings

from app.config.logging import logger

from app.config.storage import initialize_storage

from app.config.database import database_manager

from app.api.router import api_router

from app.api.routes.processing_routes import (
    router as processing_router
)

from app.repositories.processing_repository import (
    initialize_processing_indexes
)
from app.services.object_pipeline_service import (
    recover_object_detection
)
from app.services.scene_pipeline_service import (
    recover_scene_detection
)

from app.services.understanding_pipeline_service import (
    recover_video_understanding
)
from app.services.audio_pipeline_service import (
    recover_audio_processing
)

from app.core.exception_handlers import (
    register_exception_handlers
)
from app.services.screenplay_pipeline_service import (
    recover_screenplay_generation
)
from app.middleware.request_middleware import (
    RequestMiddleware
)

from app.schemas.response import APIResponse

from app.utils.response import success_response


@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info("=" * 50)

    logger.info(

        "Starting %s",

        settings.APP_NAME
    )

    logger.info(

        "Environment: %s",

        settings.APP_ENV
    )

    try:

        initialize_storage()

        connected = (
            await database_manager.connect()
        )

        if connected:

            logger.info(
                "Database initialization completed"
            )

            # Stage 6 restart recovery.

            await recover_scene_detection()
            await recover_object_detection()
            await recover_video_understanding()
            await recover_audio_processing()
            await recover_screenplay_generation()
            


        else:

            logger.warning(
                "Application started "
                "without database"
            )

        # Preserve existing Stage 5 initialization.

        initialize_processing_indexes()

        logger.info(
            "Processing indexes initialized"
        )

        logger.info(
            "Application startup completed"
        )

        logger.info("=" * 50)

        yield

    finally:

        await database_manager.disconnect()

        logger.info(
            "Application shutting down"
        )


def create_app() -> FastAPI:

    application = FastAPI(

        title=settings.APP_NAME,

        version=settings.APP_VERSION,

        description=(
            "AI-powered video-to-screenplay "
            "generation REST API."
        ),

        lifespan=lifespan,

        debug=False,

        docs_url=(
            None
            if settings.is_production
            else "/docs"
        ),

        redoc_url=(
            None
            if settings.is_production
            else "/redoc"
        ),

        openapi_url=(
            None
            if settings.is_production
            else "/openapi.json"
        )
    )

    register_exception_handlers(
        application
    )

    # Existing core API routes,
    # including Stage 6 scene detection.

    application.include_router(

        api_router,

        prefix=settings.API_PREFIX
    )

    # Retain existing Stage 5 processing routes.

    application.include_router(
        processing_router
    )

    @application.get(

        "/",

        tags=["Root"],

        response_model=APIResponse[dict]
    )
    async def root(request: Request):

        return success_response(

            request=request,

            message=(
                f"Welcome to {settings.APP_NAME}"
            ),

            data={

                "version":
                    settings.APP_VERSION,

                "environment":
                    settings.APP_ENV,

                "documentation": (
                    None
                    if settings.is_production
                    else "/docs"
                ),

                "health": (
                    f"{settings.API_PREFIX}/health"
                ),

                "database_health": (
                    f"{settings.API_PREFIX}"
                    "/database/health"
                )
            }
        )

    return application


app = create_app()


tracked_app = RequestMiddleware(
    app
)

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