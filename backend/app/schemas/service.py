from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator


class ServiceCreate(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=100)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    category: str = Field(min_length=1, max_length=120)
    payment_type: Literal["hourly", "fixed"] = "hourly"
    hourly_rate: float | None = Field(default=None, gt=0, le=1_000_000)
    fixed_price: float | None = Field(default=None, gt=0, le=1_000_000)
    experience_years: int = Field(ge=0, le=80)
    locality: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    district: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    state: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    pin_code: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{6}$")]

    @model_validator(mode="after")
    def validate_price(self):
        if self.payment_type == "hourly" and self.hourly_rate is not None and self.fixed_price is None:
            return self
        if self.payment_type == "fixed" and self.fixed_price is not None and self.hourly_rate is None:
            return self
        raise ValueError("Enter one price for the selected pricing type")


class ServiceResponse(BaseModel):
    id: int
    title: str
    description: str
    category: str
    hourly_rate: float

    class Config:
        from_attributes = True
