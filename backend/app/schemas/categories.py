from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.models.transactions import NecessityLevel, TransactionType

# Trimmed first, so an all-spaces name is empty and fails. 30 matches the column.
CategoryName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]


class CategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: CategoryName
    type: TransactionType
    necessity: NecessityLevel | None = None

    @model_validator(mode="after")
    def necessity_only_for_expenses(self) -> "CategoryCreate":
        if self.type == TransactionType.INCOME and self.necessity is not None:
            raise ValueError("Only expense categories have a necessity level.")
        return self


class CategoryUpdate(BaseModel):
    """Partial: apply with model_dump(exclude_unset=True). The necessity rule is
    checked in the service, because it needs the stored type when `type` is left out."""

    model_config = ConfigDict(extra="forbid")

    name: CategoryName | None = None
    type: TransactionType | None = None
    necessity: NecessityLevel | None = None


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: TransactionType = Field(validation_alias="transaction_type")
    necessity: NecessityLevel | None = Field(validation_alias="necessity_index")
