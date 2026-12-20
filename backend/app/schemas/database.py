from pydantic import BaseModel

class DatabaseHealth(BaseModel):

    connected: bool

    status: str

    latency_ms: float | None = None