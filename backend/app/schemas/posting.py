from typing import Literal

from pydantic import Field, model_validator

from app.schemas.job import JobPost

Day = Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
Language = Literal["Hindi", "English", "Bengali", "Tamil", "Telugu", "Other"]
Identity = Literal["sample", "aadhaar", "pan", "voter", "passport", "other"]


class PostingForm(JobPost):
    business_name: str | None = Field(default=None, min_length=2, max_length=100)
    callback_phone: str | None = Field(default=None, max_length=30)
    landmark: str = Field(default="", max_length=100)
    sub_district: str = Field(default="", max_length=100)
    availability: list[Day] = Field(default_factory=list, max_length=7)
    languages: list[Language] = Field(default_factory=list, max_length=6)
    experience_years: int | None = Field(default=None, ge=0, le=80)
    service_radius_km: int | None = Field(default=None, ge=1, le=500)
    workday_start: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    workday_end: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    response_time_minutes: int | None = Field(default=None, ge=1, le=10080)
    emergency_service: bool | None = None
    minimum_booking: Literal["1", "2", "half"] | None = None
    identity_type: Identity | None = None
    identity_suffix: str = Field(default="", pattern=r"^[A-Za-z0-9]{0,4}$")
    background_consent: bool = False

    @model_validator(mode="after")
    def validate_options(self):
        self.availability = list(dict.fromkeys(self.availability))
        self.languages = list(dict.fromkeys(self.languages))
        if self.payment_type == "fixed":
            self.minimum_booking = None
        if bool(self.workday_start) != bool(self.workday_end):
            raise ValueError("Enter both the start and end time for working hours.")
        return self
