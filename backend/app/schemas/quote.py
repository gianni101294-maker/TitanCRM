from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.product import Currency, Money, text

QuoteStatus = Literal["draft", "sent", "accepted", "rejected"]
Percent = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)]
ExchangeRate = Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=4)]
ValidityDays = Annotated[int, Field(ge=1, le=365)]


class QuoteItemSave(BaseModel):
    id: int | None = None
    product_id: int | None = None
    sku: text(80) | None = None
    name: text(255, 1)
    unit: text(20, 1) = "und"
    quantity: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
    unit_price: Money
    # Costo leído del Excel, en la moneda de la cotización. Solo para partidas nuevas.
    unit_cost: Money | None = None


class QuoteSave(BaseModel):
    title: text(200, 1)
    customer_id: int
    opportunity_id: int | None = None
    currency: Currency = "PEN"
    exchange_rate: ExchangeRate | None = None
    issue_date: date
    validity_days: ValidityDays = 15
    discount_percent: Percent = Decimal(0)
    tax_percent: Percent = Decimal(18)
    terms: text(8000) | None = None
    items: Annotated[list[QuoteItemSave], Field(max_length=1000)] = []


class QuoteStatusUpdate(BaseModel):
    status: QuoteStatus


class QuoteItemResponse(BaseModel):
    id: int
    product_id: int | None
    sku: str | None
    name: str
    unit: str
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal
    # Por debajo del mínimo para vendedores. No revela el costo.
    below_minimum: bool = False
    # En la moneda de la cotización; vacío para quien no puede ver costos.
    unit_cost: Decimal | None = None


class QuoteSummary(BaseModel):
    id: int
    number: str
    title: str
    status: QuoteStatus
    customer_id: int
    customer_name: str
    opportunity_id: int | None
    currency: Currency
    issue_date: date
    valid_until: date
    created_by_name: str | None
    subtotal: Decimal
    discount: Decimal
    tax: Decimal
    total: Decimal


class QuoteResponse(QuoteSummary):
    contact_name: str
    exchange_rate: Decimal | None
    validity_days: int
    discount_percent: Decimal
    tax_percent: Decimal
    terms: str | None
    updated_at: datetime
    items: list[QuoteItemResponse]
    # Margen sobre la venta sin impuestos. Solo administradores y supervisores.
    margin: Decimal | None = None
    margin_percent: Decimal | None = None
    items_without_cost: int | None = None


class CompanySettingsSave(BaseModel):
    company_name: text(200, 1)
    tax_id: text(30) | None = None
    address: text(255) | None = None
    phone: text(40) | None = None
    email: text(255) | None = None
    currency: Currency = "PEN"
    exchange_rate: ExchangeRate | None = None
    tax_percent: Percent = Decimal(18)
    validity_days: ValidityDays = 15
    terms: text(8000) | None = None
    default_markup_percent: Annotated[
        Decimal, Field(ge=0, le=1000, max_digits=6, decimal_places=2)
    ] | None = None
    min_markup_percent: Annotated[
        Decimal, Field(ge=0, le=1000, max_digits=6, decimal_places=2)
    ] = Decimal(0)


class CompanySettingsResponse(CompanySettingsSave):
    # Vacío para quien no puede ver costos.
    min_markup_percent: Decimal | None = None

    model_config = ConfigDict(from_attributes=True)


class CategoryMarkupRule(BaseModel):
    category: text(100, 1)
    markup_percent: Annotated[Decimal, Field(ge=0, le=1000, max_digits=6, decimal_places=2)]

    model_config = ConfigDict(from_attributes=True)


class PriceRequest(BaseModel):
    customer_id: int | None = None
    product_id: int


class PriceResponse(BaseModel):
    price: Decimal
    currency: Currency
