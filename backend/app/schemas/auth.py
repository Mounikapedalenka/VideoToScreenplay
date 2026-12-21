from pydantic import (
    BaseModel,
    ConfigDict,
    SecretStr
)

class LoginRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid"
    )

    access_key: SecretStr

class LoginResponse(BaseModel):

    access_token: str

    token_type: str = "bearer"

    expires_in: int

class AuthUserResponse(BaseModel):

    id: str

    role: str