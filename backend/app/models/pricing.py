from decimal import Decimal

from sqlalchemy import Integer, LargeBinary, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class CategoryMarkup(Base):
    """Ganancia sobre el costo para una categoría del catálogo."""

    __tablename__ = "category_markups"

    category: Mapped[str] = mapped_column(String(100), primary_key=True)
    markup_percent: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)


class CompanyLogo(Base):
    """Fila única (id = 1). Va aparte para no leer la imagen con cada configuración."""

    __tablename__ = "company_logo"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    media_type: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
