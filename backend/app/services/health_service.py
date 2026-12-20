from datetime import datetime, timezone

from app.config.settings import settings

from app.schemas.health import HealthData


class HealthService:

    @staticmethod
    def get_health() -> HealthData:

        return HealthData(
            application=settings.APP_NAME,
            version=settings.APP_VERSION,
            environment=settings.APP_ENV,
            status="healthy",
            timestamp=datetime.now(timezone.utc)
        )


health_service = HealthService()