from pydantic import AliasChoices, BaseModel, ConfigDict, Field, model_validator
from datetime import date, time
from typing import Literal

# --------------------------------------------------
# Existing Job Application Schema
# (Used by applications.py)
# --------------------------------------------------

class JobApply(BaseModel):

    proposed_price: int = Field(gt=0, le=10_000_000)

    message: str = Field(default="", max_length=600)


class JobPost(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=150)
    category: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=3000)
    budget: int = Field(gt=0, le=10_000_000)
    payment_type: Literal["hourly", "fixed"] = Field(default="fixed", validation_alias=AliasChoices("payment_type", "paymentType"))
    locality: str = Field(default="", max_length=150)
    district: str = Field(default="", max_length=100)
    state: str = Field(default="", max_length=100)
    pin_code: str = Field(default="", max_length=16, validation_alias=AliasChoices("pin_code", "pinCode"))

    @model_validator(mode="before")
    @classmethod
    def read_form_price(cls, values):
        if isinstance(values, dict) and values.get("budget") in (None, ""):
            payment = values.get("paymentType")
            if payment in ("hourly", "fixed"):
                values = {**values, "budget": values.get("hourlyRate" if payment == "hourly" else "fixedPrice")}
        return values


# --------------------------------------------------
# Booking Creation Schema
# (Used by jobs.py)
# --------------------------------------------------

class JobCreate(BaseModel):

    provider_id: int

    service_id: int

    booking_date: date

    booking_time: time

    address: str

    description: str | None = None

    image_url: str | None = None

    estimated_price: int | None = None


# --------------------------------------------------
# Booking Response
# --------------------------------------------------

class JobResponse(JobCreate):

    id: int

    customer_id: int

    status: str

    class Config:
        from_attributes = True
