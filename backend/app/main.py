from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from fastapi.middleware.cors import CORSMiddleware

from app.config.settings import settings

from app.config.logging import logger

from app.config.storage import initialize_storage

from app.config.database import database_manager

from app.api.router import api_router

from app.api.routes.auth_routes import (
    router as auth_router,
)

from app.middleware.auth_middleware import (
    AuthenticationMiddleware,
)

from app.core.security import (
    validate_auth_settings,
)

from app.api.routes.processing_routes import (
    router as processing_router,
)

from app.repositories.processing_repository import (
    initialize_processing_indexes,
)

from app.services.object_pipeline_service import (
    recover_object_detection,
)

from app.services.scene_pipeline_service import (
    recover_scene_detection,
)

from app.services.understanding_pipeline_service import (
    recover_video_understanding,
)

from app.services.audio_pipeline_service import (
    recover_audio_processing,
)

from app.core.exception_handlers import (
    register_exception_handlers,
)

from app.services.screenplay_pipeline_service import (
    recover_screenplay_generation,
)

from app.middleware.request_middleware import (
    RequestMiddleware,
)

from app.schemas.response import APIResponse

from app.utils.response import success_response


# =========================================================
# APPLICATION LIFESPAN
# =========================================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info("=" * 50)

    logger.info(
        "Starting %s",
        settings.APP_NAME,
    )

    logger.info(
        "Environment: %s",
        settings.APP_ENV,
    )

    try:

        # -------------------------------------------------
        # INITIALIZE STORAGE
        # -------------------------------------------------

        initialize_storage()

        # -------------------------------------------------
        # CONNECT DATABASE
        # -------------------------------------------------

        connected = (
            await database_manager.connect()
        )

        if connected:

            logger.info(
                "Database initialization completed"
            )

            # ---------------------------------------------
            # STAGE 6 RESTART RECOVERY
            # ---------------------------------------------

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

        # -------------------------------------------------
        # STAGE 5 PROCESSING INDEXES
        # -------------------------------------------------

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

        # -------------------------------------------------
        # DATABASE DISCONNECT
        # -------------------------------------------------

        await database_manager.disconnect()

        logger.info(
            "Application shutting down"
        )


# =========================================================
# CREATE FASTAPI APPLICATION
# =========================================================

def create_app() -> FastAPI:

    # -----------------------------------------------------
    # STAGE 8.2 - VALIDATE AUTHENTICATION SETTINGS
    # -----------------------------------------------------

    validate_auth_settings()

    # -----------------------------------------------------
    # FASTAPI APPLICATION INITIALIZATION
    # -----------------------------------------------------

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
        ),
    )

    # -----------------------------------------------------
    # STAGE 8.2 - AUTHENTICATION MIDDLEWARE
    # -----------------------------------------------------

    application.add_middleware(
        AuthenticationMiddleware
    )

    logger.info(
        "Authentication middleware registered"
    )

    # -----------------------------------------------------
    # REGISTER EXCEPTION HANDLERS
    # -----------------------------------------------------

    register_exception_handlers(
        application
    )

    # -----------------------------------------------------
    # STAGE 8.2 - AUTHENTICATION ROUTES
    # -----------------------------------------------------

    application.include_router(
        auth_router,
        prefix=settings.API_PREFIX,
    )

    logger.info(
        "Authentication routes registered"
    )

    # -----------------------------------------------------
    # EXISTING CORE API ROUTES
    # -----------------------------------------------------

    # Includes Stage 6 scene detection routes.

    application.include_router(
        api_router,
        prefix=settings.API_PREFIX,
    )

    # -----------------------------------------------------
    # STAGE 5 PROCESSING ROUTES
    # -----------------------------------------------------

    application.include_router(
        processing_router
    )

    # -----------------------------------------------------
    # ROOT ENDPOINT
    # -----------------------------------------------------

    @application.get(
        "/",
        tags=["Root"],
        response_model=APIResponse[dict],
    )
    async def root(request: Request):

        return success_response(

            request=request,

            message=(
                f"Welcome to {settings.APP_NAME}"
            ),

            data={

                "version": settings.APP_VERSION,

                "environment": settings.APP_ENV,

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
                ),
            },
        )

    return application


# =========================================================
# CREATE APPLICATION INSTANCE
# =========================================================

app = create_app()


# =========================================================
# REQUEST TRACKING MIDDLEWARE
# =========================================================

tracked_app = RequestMiddleware(
    app
)


# =========================================================
# CORS MIDDLEWARE
# =========================================================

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
        "OPTIONS",
    ],

    allow_headers=[
        "Accept",
        "Content-Type",
        "Authorization",
    ],

    expose_headers=[
        "X-Request-ID",
        "X-Process-Time",
    ],
)