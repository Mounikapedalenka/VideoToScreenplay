from unittest.mock import AsyncMock

import pytest

from fastapi import FastAPI

from fastapi.testclient import TestClient

from app.api.routes.scene_detection_routes import (
    router
)

from app.core.exception_handlers import (
    register_exception_handlers
)

from app.schemas.scene_detection import (
    SceneDetectionStatus,
    SceneDetectionResult,
    SceneTimeline,
    DetectedShot
)

from app.services.scene_pipeline_service import (
    scene_pipeline_service
)


VIDEO = "507f1f77bcf86cd799439011"

RUN = "507f1f77bcf86cd799439012"


@pytest.fixture
def client():

    app = FastAPI()

    register_exception_handlers(
        app
    )

    app.include_router(

        router,

        prefix="/api"
    )

    with TestClient(app) as http:

        yield http


def test_start_scene_detection(
    client,
    monkeypatch,
    tmp_path
):

    state = SceneDetectionStatus(

        video_id=VIDEO,

        run_id=RUN,

        status="pending",

        message="Queued",

        threshold=27,

        min_scene_seconds=0.5
    )

    start_mock = AsyncMock(

        return_value=(

            state,

            tmp_path / "video.mp4",

            {}
        )
    )

    monkeypatch.setattr(

        scene_pipeline_service,

        "start",

        start_mock
    )

    run_mock = AsyncMock()

    monkeypatch.setattr(

        scene_pipeline_service,

        "run",

        run_mock
    )

    response = client.post(

        f"/api/scenes/{VIDEO}/detect",

        json={

            "threshold": 27,

            "min_scene_seconds": 0.5
        }
    )

    assert response.status_code == 202

    assert (

        response.json()["data"]["run_id"]

        == RUN
    )

    run_mock.assert_awaited_once()


def test_invalid_threshold(
    client
):

    response = client.post(

        f"/api/scenes/{VIDEO}/detect",

        json={

            "threshold": 0
        }
    )

    assert response.status_code == 422


def test_status(
    client,
    monkeypatch
):

    mock = AsyncMock(

        return_value=SceneDetectionStatus(

            video_id=VIDEO,

            status="idle",

            message="Not started"
        )
    )

    monkeypatch.setattr(

        scene_pipeline_service,

        "status",

        mock
    )

    response = client.get(

        f"/api/scenes/{VIDEO}/status"
    )

    assert response.status_code == 200

    assert (

        response.json()["data"]["status"]

        == "idle"
    )


def test_timeline(
    client,
    monkeypatch
):

    shot = DetectedShot(

        scene_number=1,

        start_frame=0,

        end_frame=20,

        start_time=0,

        end_time=1,

        duration_seconds=1
    )

    result = SceneDetectionResult(

        scene_count=1,

        cut_count=0,

        fps=20,

        decoded_frames=20,

        analyzed_duration_seconds=1
    )

    mock = AsyncMock(

        return_value=SceneTimeline(

            video_id=VIDEO,

            result=result,

            items=[shot]
        )
    )

    monkeypatch.setattr(

        scene_pipeline_service,

        "timeline",

        mock
    )

    response = client.get(

        f"/api/scenes/{VIDEO}"
    )

    assert response.status_code == 200

    data = response.json()["data"]

    assert (

        data["result"]["scene_count"]

        == 1
    )

    assert (

        data["items"][0]["end_time"]

        == 1
    )


def test_invalid_id(client):

    response = client.get(

        "/api/scenes/not-an-id/status"
    )

    assert response.status_code == 400