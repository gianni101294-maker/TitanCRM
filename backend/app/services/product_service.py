from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.product import Product
from app.schemas.product import ProductSave


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_products(
    db: Session,
    *,
    search: str = "",
    brand: str | None = None,
    category: str | None = None,
    active: bool | None = None,
    without_price: bool = False,
    offset: int = 0,
    limit: int = 50,
) -> tuple[list[Product], int]:
    query = select(Product)
    # Cada palabra debe aparecer en algún campo: «actuador abb 8» encuentra el equipo.
    for word in search.split():
        pattern = f"%{_escape_like(word)}%"
        query = query.where(
            or_(
                Product.sku.ilike(pattern),
                Product.client_code.ilike(pattern),
                Product.name.ilike(pattern),
                Product.description.ilike(pattern),
                Product.brand.ilike(pattern),
                Product.category.ilike(pattern),
            )
        )
    if brand:
        query = query.where(Product.brand == brand)
    if category:
        query = query.where(Product.category == category)
    if active is not None:
        query = query.where(Product.is_active == active)

    if without_price:
        query = query.where(Product.price == 0)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(
        query.order_by(func.lower(Product.name), Product.id).offset(offset).limit(limit)
    )
    return list(rows), total


def product_filters(db: Session) -> dict[str, list[str]]:
    def values(column):
        return list(
            db.scalars(
                select(column).where(column.is_not(None)).distinct().order_by(column)
            )
        )

    return {"brands": values(Product.brand), "categories": values(Product.category)}


def get_product(db: Session, product_id: int) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise LookupError("Equipo no encontrado.")
    return product


def save_product(
    db: Session, payload: ProductSave, product: Product | None = None
) -> Product:
    data = payload.model_dump()
    for field in ("sku", "client_code", "description", "brand", "category"):
        data[field] = data[field] or None

    if data["sku"]:
        repeated = db.scalar(
            select(Product).where(func.lower(Product.sku) == data["sku"].lower())
        )
        if repeated and repeated is not product:
            raise ValueError(f"Ya existe un equipo con el código {data['sku']}.")

    if product is None:
        product = Product()
        db.add(product)
    for field, value in data.items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return product


def delete_product(db: Session, product: Product) -> None:
    db.delete(product)
    db.commit()
