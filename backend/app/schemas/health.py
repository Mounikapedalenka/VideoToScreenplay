from datetime import datetime

from pydantic import BaseModel


class HealthData(BaseModel):

    application: str

    version: str

    environment: str

    status: str

    timestamp: datetime