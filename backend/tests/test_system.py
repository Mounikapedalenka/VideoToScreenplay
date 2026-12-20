from fastapi.testclient import TestClient

from app.main import application

from app.config.settings import settings


def test_system_info():

    with TestClient(application) as client:

        response = client.get("/api/system/info")

        assert response.status_code == 200

        data = response.json()["data"]

        assert data["development_stage"] == 6

        assert "mp4" in data["supported_video_formats"]

        assert data["video_upload_enabled"] is False


def test_storage_info():

    with TestClient(application) as client:

        response = client.get(
            "/api/system/storage"
        )

        assert response.status_code == 200

        data = response.json()["data"]

        assert data["initialized"] is True

        assert all(
            data["directories"].values()
        )


def test_valid_video_metadata():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "sample.mp4",
                "size_bytes": 1024,
                "duration_seconds": 1
            }
        )

        assert response.status_code == 200

        assert (
            response.json()["data"]["valid"]
            is True
        )


def test_invalid_video_format():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "sample.avi",
                "size_bytes": 1024,
                "duration_seconds": 1
            }
        )

        assert response.status_code == 415

        assert (
            response.json()["error"]["code"]
            == "UNSUPPORTED_MEDIA_TYPE"
        )


def test_video_size_limit():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "sample.mp4",
                "size_bytes": (
                    settings.max_upload_size_bytes + 1
                ),
                "duration_seconds": 1
            }
        )

        assert response.status_code == 413


def test_video_duration_limit():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "sample.mp4",
                "size_bytes": 1024,
                "duration_seconds": (
                    settings.MAX_VIDEO_DURATION_SECONDS + 1
                )
            }
        )

        assert response.status_code == 400


def test_missing_required_fields():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "sample.mp4"
            }
        )

        assert response.status_code == 422

        assert (
            response.json()["error"]["code"]
            == "VALIDATION_ERROR"
        )


def test_negative_video_size():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "sample.mp4",
                "size_bytes": -100,
                "duration_seconds": 1
            }
        )

        assert response.status_code == 422


def test_invalid_filename():

    with TestClient(application) as client:

        response = client.post(
            "/api/system/validate-video",
            json={
                "filename": "../sample.mp4",
                "size_bytes": 1024,
                "duration_seconds": 1
            }
        )

        assert response.status_code == 400