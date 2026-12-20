import os

from uuid import uuid4

import pytest

from fastapi.testclient import TestClient

from pymongo import MongoClient

from pydantic import SecretStr

from app.main import application

from app.config.settings import settings

pytestmark = pytest.mark.integration

@pytest.fixture
def client(monkeypatch):

    uri = os.getenv("TEST_MONGODB_URI")

    if not uri:

        pytest.skip(
            "TEST_MONGODB_URI is not configured"
        )

    database_name = (
        f"scriptvision_test_{uuid4().hex}"
    )

    monkeypatch.setattr(
        settings,
        "MONGODB_URI",
        SecretStr(uri)
    )

    monkeypatch.setattr(
        settings,
        "MONGODB_DATABASE",
        database_name
    )

    monkeypatch.setattr(
        settings,
        "DATABASE_REQUIRED",
        True
    )

    try:

        with TestClient(application) as test_client:

            yield test_client

    finally:

        # Delete only this generated test database.

        if database_name.startswith(
            "scriptvision_test_"
        ):

            with MongoClient(
                uri,
                serverSelectionTimeoutMS=5000
            ) as cleanup_client:

                cleanup_client.drop_database(
                    database_name
                )

def create_test_video(client):

    response = client.post(
        "/api/videos",
        json={
            "title": "Test Video",
            "filename": "test.mp4",
            "size_bytes": 1024,
            "duration_seconds": 10
        }
    )

    assert response.status_code == 201

    return response.json()["data"]

def test_database_health(client):

    response = client.get(
        "/api/database/health"
    )

    assert response.status_code == 200

    assert (
        response.json()["data"]["connected"]
        is True
    )

def test_create_video(client):

    video = create_test_video(client)

    assert video["title"] == "Test Video"

    assert video["status"] == "registered"

    assert video["metadata_verified"] is False

    assert len(video["id"]) == 24

def test_get_video(client):

    video = create_test_video(client)

    response = client.get(
        f"/api/videos/{video['id']}"
    )

    assert response.status_code == 200

    assert (
        response.json()["data"]["id"]
        == video["id"]
    )

def test_list_videos(client):

    create_test_video(client)

    create_test_video(client)

    response = client.get(
        "/api/videos?page=1&limit=1"
    )

    assert response.status_code == 200

    data = response.json()["data"]

    assert data["total"] == 2

    assert len(data["items"]) == 1

    assert data["total_pages"] == 2

def test_update_video(client):

    video = create_test_video(client)

    response = client.patch(
        f"/api/videos/{video['id']}",
        json={
            "title": "Updated Video"
        }
    )

    assert response.status_code == 200

    assert (
        response.json()["data"]["title"]
        == "Updated Video"
    )

def test_delete_video(client):

    video = create_test_video(client)

    response = client.delete(
        f"/api/videos/{video['id']}"
    )

    assert response.status_code == 200

    assert (
        response.json()["data"]["deleted"]
        is True
    )

    response = client.get(
        f"/api/videos/{video['id']}"
    )

    assert response.status_code == 404

def test_invalid_object_id(client):

    response = client.get(
        "/api/videos/invalid-id"
    )

    assert response.status_code == 400

def test_video_not_found(client):

    response = client.get(
        "/api/videos/000000000000000000000000"
    )

    assert response.status_code == 404

def test_invalid_video_format(client):

    response = client.post(
        "/api/videos",
        json={
            "title": "Invalid Video",
            "filename": "test.avi",
            "size_bytes": 1024,
            "duration_seconds": 10
        }
    )

    assert response.status_code == 415

def test_invalid_status_filter(client):

    response = client.get(
        "/api/videos?status=unknown"
    )

    assert response.status_code == 422