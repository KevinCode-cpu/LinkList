import re
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, field_validator


class ProviderProfileData(BaseModel):
    business_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    about: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]
    experience_years: int = Field(ge=0, le=80)
    languages: Annotated[str, StringConstraints(strip_whitespace=True, max_length=150)] = ""
    address: Annotated[str, StringConstraints(strip_whitespace=True, max_length=250)] = ""


class ProviderProfileUpdate(ProviderProfileData):
    phone: str = Field(min_length=1, max_length=30)

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str) -> str:
        value = re.sub(r"[\s().-]", "", value)
        if not re.fullmatch(r"\+?[0-9]{10,15}", value):
            raise ValueError("Enter a phone number with 10 to 15 digits")
        return value
