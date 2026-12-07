from pydantic import BaseModel, ConfigDict, Field


class JobCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=2000)
    category: str = Field(pattern=r"^[a-z0-9-]{2,50}$")
    budget: int = Field(ge=1, le=10_000_000)
    locality: str = Field(default="", max_length=100)
    district: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    pin_code: str = Field(default="", max_length=10)


class JobApply(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    proposed_price: int = Field(ge=1, le=10_000_000)
    message: str = Field(min_length=3, max_length=1000)
