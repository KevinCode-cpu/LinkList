from pydantic import BaseModel, Field, field_validator

from app.schemas.auth import AccountRole


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    phone: str | None = Field(default=None, pattern=r"^\+?[0-9]{8,15}$")
    password: str = Field(min_length=10, max_length=256)
    role: AccountRole = "customer"

    @field_validator("full_name", "email", mode="before")
    @classmethod
    def strip_whitespace(cls, value):
        return value.strip() if isinstance(value, str) else value
