from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Currency = Literal["PEN", "USD"]
Money = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]


def text(max_length: int, min_length: int = 0):
    return Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=min_length, max_length=max_length
        ),
    ]


class ProductBase(BaseModel):
    sku: text(80) | None = None
    client_code: text(80) | None = None
    name: text(255, 1)
    description: text(4000) | None = None
    brand: text(100) | None = None
    category: text(100) | None = None
    unit: text(20, 1) = "und"
    currency: Currency = "PEN"
    cost: Money | None = None
    price: Money
    is_active: bool = True


class ProductSave(ProductBase):
    pass


class ProductResponse(ProductBase):
    """cost llega vacío para quien no puede ver costos."""

    id: int
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProductPage(BaseModel):
    items: list[ProductResponse]
    total: int


class ProductFilters(BaseModel):
    brands: list[str]
    categories: list[str]


class SheetPreview(BaseModel):
    name: str
    header_row: int
    columns: list[str]
    rows: list[list[str]]
    mapping: dict[str, int]
    currency: Currency | None


class ImportOptions(BaseModel):
    sheet: str
    header_row: int = Field(ge=1)
    # Campo del catálogo -> índice de columna (desde 0).
    mapping: dict[
        Literal[
            "sku",
            "client_code",
            "name",
            "description",
            "brand",
            "category",
            "unit",
            "currency",
            "cost",
            "price",
            "quantity",
        ],
        Annotated[int, Field(ge=0)],
    ]
    currency: Currency = "PEN"
    brand: text(100) | None = None
    markup_percent: Annotated[Decimal, Field(ge=0, le=1000)] | None = None
    dry_run: bool = True
    # Para aplicar la ganancia propia del cliente al leer un pedido.
    customer_id: int | None = None


class ImportIssue(BaseModel):
    row: int
    message: str


class ImportResult(BaseModel):
    created: int
    updated: int
    unchanged: int
    skipped: int
    without_price: int
    issues: list[ImportIssue]
    dry_run: bool


class OrderLine(BaseModel):
    """Partida leída de un Excel de pedido, lista para revisar en la cotización."""

    row: int
    product_id: int | None
    sku: str | None
    name: str
    unit: str
    quantity: Decimal
    unit_price: Decimal
    unit_cost: Decimal | None
    cost_currency: Currency | None
    currency: Currency
    price_source: Literal["excel", "catalog", "none"]


class OrderResult(BaseModel):
    lines: list[OrderLine]
    issues: list[ImportIssue]
