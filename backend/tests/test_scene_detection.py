import cv2

import numpy as np

import pytest

from app.services.scene_detection_service import (
    build_shots,
    scene_detection_service,
    SceneDetectionError
)


def test_timestamp_conversion():

    shots = build_shots(

        [
            (0, 20),
            (20, 40),
            (40, 60)
        ],

        20,

        60
    )

    assert [

        shot.start_time

        for shot in shots

    ] == [0, 1, 2]

    assert [

        shot.end_time

        for shot in shots

    ] == [1, 2, 3]

    assert shots[1].duration_seconds == 1


def test_gap_rejected():

    with pytest.raises(
        SceneDetectionError
    ):

        build_shots(

            [
                (0, 20),
                (21, 40)
            ],

            20,

            40
        )


def test_incomplete_boundaries_rejected():

    with pytest.raises(
        SceneDetectionError
    ):

        build_shots(

            [
                (0, 20)
            ],

            20,

            40
        )


def write_video(
    path,
    levels
):

    writer = cv2.VideoWriter(

        str(path),

        cv2.VideoWriter_fourcc(
            *"mp4v"
        ),

        20.0,

        (320, 240)
    )

    if not writer.isOpened():

        writer.release()

        pytest.skip(
            "OpenCV build cannot encode MP4"
        )

    try:

        for level in levels:

            for _ in range(20):

                frame = np.full(

                    (240, 320, 3),

                    level,

                    dtype=np.uint8
                )

                writer.write(
                    frame
                )

    finally:

        writer.release()


def test_real_video_with_two_cuts(
    tmp_path
):

    path = tmp_path / "cuts.mp4"

    # Generate three contrasting segments:
    # black, white, black.

    write_video(

        path,

        [0, 255, 0]
    )

    result, shots = (
        scene_detection_service.detect(

            path,

            27,

            0.5,

            3,

            60,

            20
        )
    )

    assert result.scene_count == 3

    assert result.cut_count == 2

    assert [

        shot.start_frame

        for shot in shots

    ] == [0, 20, 40]

    assert shots[-1].end_frame == 60


def test_real_video_without_cut(
    tmp_path
):

    path = tmp_path / "single.mp4"

    # Generate a continuous clip with
    # no significant visual transitions.

    write_video(

        path,

        [80, 80]
    )

    result, shots = (
        scene_detection_service.detect(

            path,

            27,

            0.5,

            2,

            40,

            20
        )
    )

    assert result.scene_count == 1

    assert result.cut_count == 0

    assert shots[0].start_frame == 0

    assert shots[0].end_frame == 40