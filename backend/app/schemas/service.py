from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ServiceCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)

    title: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=10, max_length=1200)
    category: str = Field(pattern=r"^[a-z0-9-]{2,50}$")
    payment_type: Literal["hourly", "fixed"] = "hourly"
    hourly_rate: float | None = Field(default=None, gt=0, le=1_000_000)
    fixed_price: float | None = Field(default=None, gt=0, le=1_000_000)
    experience_years: int = Field(default=0, ge=0, le=80)
    locality: str = Field(default="", max_length=100)
    district: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    pin_code: str = Field(default="", max_length=10)

    @model_validator(mode="after")
    def check_price(self):
        if self.payment_type == "hourly":
            if self.hourly_rate is None:
                raise ValueError("Set an hourly rate")
            self.fixed_price = None
        else:
            if self.fixed_price is None:
                raise ValueError("Set a fixed price")
            self.hourly_rate = None
        return self
