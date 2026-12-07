from typing import Literal

from pydantic import BaseModel, Field

AccountRole = Literal["customer", "provider"]


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=1, max_length=8192)
    role: AccountRole = "customer"
