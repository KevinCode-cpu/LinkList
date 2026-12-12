from typing import Literal

from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str
    password: str


class Token(BaseModel):

    access_token: str

    token_type: str

    role: str

    name: str

    user_id: int
    is_admin: bool = False

class GoogleLoginRequest(BaseModel):
    id_token: str
    role: Literal["customer", "provider"] = "customer"
