from uuid import UUID

from fastapi.testclient import TestClient

from app.main import application

from app.config.settings import settings


def test_root_endpoint():

    with TestClient(application) as client:

        response = client.get("/")

        assert response.status_code == 200

        assert response.json()["success"] is True


def test_health_endpoint():

    with TestClient(application) as client:

        response = client.get("/api/health")

        assert response.status_code == 200

        payload = response.json()

        assert payload["success"] is True

        data = payload["data"]

        assert data["status"] == "healthy"

        assert data["application"] == settings.APP_NAME

        assert data["version"] == settings.APP_VERSION


def test_request_id():

    with TestClient(application) as client:

        response = client.get("/api/health")

        request_id = response.headers["X-Request-ID"]

        UUID(request_id)

        assert (
            request_id
            == response.json()["request_id"]
        )


def test_unique_request_ids():

    with TestClient(application) as client:

        first = client.get("/api/health")

        second = client.get("/api/health")

        assert (
            first.headers["X-Request-ID"]
            != second.headers["X-Request-ID"]
        )


def test_process_time_header():

    with TestClient(application) as client:

        response = client.get("/api/health")

        duration = response.headers[
            "X-Process-Time"
        ]

        assert duration.endswith("ms")

        assert float(duration[:-2]) >= 0


def test_cors_configuration():

    with TestClient(application) as client:

        response = client.get(
            "/api/health",
            headers={
                "Origin": settings.FRONTEND_URL
            }
        )

        assert response.status_code == 200

        assert (
            response.headers[
                "access-control-allow-origin"
            ]
            == settings.FRONTEND_URL
        )


def test_untrusted_cors_origin():

    with TestClient(application) as client:

        response = client.get(
            "/api/health",
            headers={
                "Origin": "https://untrusted.example"
            }
        )

        assert (
            "access-control-allow-origin"
            not in response.headers
        )