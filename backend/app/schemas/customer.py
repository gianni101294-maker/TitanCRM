from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field

Markup = Annotated[Decimal, Field(ge=0, le=1000, max_digits=6, decimal_places=2)]


class CustomerBase(BaseModel):
    company_name: str = Field(
        min_length=2,
        max_length=255,
    )

    contact_name: str = Field(
        min_length=2,
        max_length=255,
    )

    email: EmailStr

    phone: str = Field(
        min_length=6,
        max_length=30,
    )

    is_active: bool = True


class CustomerCreate(CustomerBase):
    # Solo los cambian administradores y supervisores.
    owner_id: int | None = None
    markup_percent: Markup | None = None


class CustomerUpdate(BaseModel):
    company_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=255,
    )

    contact_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=255,
    )

    email: EmailStr | None = None

    phone: str | None = Field(
        default=None,
        min_length=6,
        max_length=30,
    )

    is_active: bool | None = None
    owner_id: int | None = None
    markup_percent: Markup | None = None


class CustomerResponse(CustomerBase):
    id: int
    owner_id: int | None
    owner_name: str | None
    # Vacío para quien no puede ver costos.
    markup_percent: Decimal | None
    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True,
    )