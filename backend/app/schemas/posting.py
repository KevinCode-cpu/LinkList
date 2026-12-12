from typing import Literal

from pydantic import Field, model_validator

from app.schemas.job import JobPost

Day = Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
Language = Literal["Hindi", "English", "Bengali", "Tamil", "Telugu", "Other"]
Identity = Literal["sample", "aadhaar", "pan", "voter", "passport", "other"]


class PostingForm(JobPost):
    landmark: str = Field(default="", max_length=100)
    sub_district: str = Field(default="", max_length=100)
    availability: list[Day] = Field(default_factory=list, max_length=7)
    languages: list[Language] = Field(default_factory=list, max_length=6)
    experience_years: int | None = Field(default=None, ge=0, le=80)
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
        return self
