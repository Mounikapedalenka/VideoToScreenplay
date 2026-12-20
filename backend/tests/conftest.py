import pytest

from app.config.database import database_manager

@pytest.fixture(autouse=True)
def isolate_database(request, monkeypatch):

    if request.node.get_closest_marker(
        "integration"
    ):

        return

    async def fake_connect():
        return False

    async def fake_disconnect():
        return None

    monkeypatch.setattr(
        database_manager,
        "connect",
        fake_connect
    )

    monkeypatch.setattr(
        database_manager,
        "disconnect",
        fake_disconnect
    )