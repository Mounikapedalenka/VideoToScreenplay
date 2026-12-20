from datetime import datetime, timezone

from pydantic import BaseModel, Field

def utc_now():

    return datetime.now(timezone.utc)

class BaseDocument(BaseModel):

    created_at: datetime = Field(
        default_factory=utc_now
    )

    updated_at: datetime = Field(
        default_factory=utc_now
    )