from decimal import Decimal

from sqlalchemy import Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class CompanySettings(Base):
    """Fila única (id = 1) con los datos que salen en las cotizaciones."""

    __tablename__ = "company_settings"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    company_name: Mapped[str] = mapped_column(String(200), nullable=False)
    tax_id: Mapped[str | None] = mapped_column(String(30))
    address: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(255))
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    exchange_rate: Mapped[Decimal | None] = mapped_column(Numeric(10, 4))
    tax_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    # Un vendedor no puede enviar por debajo del costo más este porcentaje.
    min_markup_percent: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal(0), server_default="0"
    )
    # Ganancia para lo que no tiene regla por cliente ni por categoría.
    default_markup_percent: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    validity_days: Mapped[int] = mapped_column(Integer, nullable=False)
    terms: Mapped[str | None] = mapped_column(Text)
