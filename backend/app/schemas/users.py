from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field


def validate_max_length(password: str):
    if len((password).encode("utf-8")) > 72:
        raise ValueError("Max Length exceeded")
    return password


PasswordField = Annotated[
    str, Field(min_length=12, max_length=72), AfterValidator(validate_max_length)
]


class UserCreate(BaseModel):
    email: EmailStr
    password: PasswordField


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    name: str | None = None
    fullname: str | None = None
    created_at: datetime
    updated_at: datetime


class UserDelete(BaseModel):
    model_config = ConfigDict(extra="forbid")
    password: str


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = None
    fullname: str | None = None


class UserDeactivate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    password: str
