import pytest

from pydantic import ValidationError

from app.models.video import VideoDocument

from app.models.scene import SceneDocument

from app.models.processing_job import (
    ProcessingJobDocument
)

from app.models.screenplay import (
    ScreenplayDocument
)

from app.models.enums import VideoStatus

def test_video_default_status():

    video = VideoDocument(
        title="Test Video",
        original_filename="test.mp4",
        file_size_bytes=1024,
        duration_seconds=10
    )

    assert video.status == VideoStatus.REGISTERED

    assert video.metadata_verified is False

def test_invalid_video_size():

    with pytest.raises(ValidationError):

        VideoDocument(
            title="Test",
            original_filename="test.mp4",
            file_size_bytes=-10,
            duration_seconds=10
        )

def test_invalid_scene_timestamps():

    with pytest.raises(ValidationError):

        SceneDocument(
            video_id="507f1f77bcf86cd799439011",
            scene_number=1,
            start_time=20,
            end_time=10
        )

def test_valid_scene():

    scene = SceneDocument(
        video_id="507f1f77bcf86cd799439011",
        scene_number=1,
        start_time=0,
        end_time=10
    )

    assert scene.scene_number == 1

    assert scene.characters == []

def test_invalid_job_progress():

    with pytest.raises(ValidationError):

        ProcessingJobDocument(
            video_id="507f1f77bcf86cd799439011",
            progress=150
        )

def test_screenplay_default_revision():

    screenplay = ScreenplayDocument(
        video_id="507f1f77bcf86cd799439011",
        title="Test Screenplay"
    )

    assert screenplay.revision == 1

    assert screenplay.status.value == "draft"