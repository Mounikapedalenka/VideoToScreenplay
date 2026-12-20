from fastapi.testclient import TestClient

from fastapi.middleware.cors import CORSMiddleware

from app.main import application, create_app

from app.config.settings import settings

from app.middleware.request_middleware import (
    RequestMiddleware
)


def test_not_found():

    with TestClient(application) as client:

        response = client.get(
            "/api/does-not-exist"
        )

        assert response.status_code == 404

        payload = response.json()

        assert payload["success"] is False

        assert (
            payload["error"]["code"]
            == "NOT_FOUND"
        )


def test_method_not_allowed():

    with TestClient(application) as client:

        response = client.post("/api/health")

        assert response.status_code == 405

        assert response.json()["success"] is False


def test_error_request_id():

    with TestClient(application) as client:

        response = client.get(
            "/api/does-not-exist"
        )

        assert (
            response.headers["X-Request-ID"]
            == response.json()["request_id"]
        )


def test_error_cors_headers():

    with TestClient(application) as client:

        response = client.get(
            "/api/does-not-exist",
            headers={
                "Origin": settings.FRONTEND_URL
            }
        )

        assert response.status_code == 404

        assert (
            response.headers[
                "access-control-allow-origin"
            ]
            == settings.FRONTEND_URL
        )


def test_unexpected_exception():

    test_app = create_app()

    @test_app.get("/test-error")
    async def trigger_error():

        raise RuntimeError(
            "Private internal error details"
        )

    wrapped_app = CORSMiddleware(
        app=RequestMiddleware(test_app),
        allow_origins=[settings.FRONTEND_URL]
    )

    with TestClient(
        wrapped_app,
        raise_server_exceptions=False
    ) as client:

        response = client.get(
            "/test-error",
            headers={
                "Origin": settings.FRONTEND_URL
            }
        )

        assert response.status_code == 500

        payload = response.json()

        assert payload["success"] is False

        assert (
            payload["error"]["code"]
            == "INTERNAL_SERVER_ERROR"
        )

        assert (
            "Private internal error details"
            not in response.text
        )

        assert (
            response.headers["X-Request-ID"]
            == payload["request_id"]
        )

        assert (
            response.headers[
                "access-control-allow-origin"
            ]
            == settings.FRONTEND_URL
        )