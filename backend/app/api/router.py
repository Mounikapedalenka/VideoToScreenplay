from fastapi import APIRouter

from app.api.routes.health import (
    router as health_router
)

from app.api.routes.system import (
    router as system_router
)

from app.api.routes.database import (
    router as database_router
)

from app.api.routes.videos import (
    router as video_router
)

from app.api.routes.scene_detection_routes import (
    router as scene_detection_router
)
from app.api.routes.object_detection_routes import (
    router as object_detection_router
)
from app.api.routes.video_understanding_routes import (
    router as video_understanding_router
)
from app.api.routes.audio_processing_routes import (
    router as audio_processing_router
)
from app.api.routes.scene_integration_routes import (
    router as scene_integration_router
)
from app.api.routes.screenplay_generation_routes import (
    router as screenplay_generation_router
)

from app.api.routes.screenplay_validation_routes import (
    router as screenplay_validation_router,
)

api_router = APIRouter()


api_router.include_router(
    health_router
)

api_router.include_router(
    system_router
)

api_router.include_router(
    database_router
)

api_router.include_router(
    video_router
)

api_router.include_router(
    scene_detection_router
)
api_router.include_router(
    object_detection_router
)
api_router.include_router(
    video_understanding_router
)
api_router.include_router(
    audio_processing_router
)
api_router.include_router(
    scene_integration_router
)
api_router.include_router(
    screenplay_generation_router
)
api_router.include_router(
    screenplay_validation_router
)