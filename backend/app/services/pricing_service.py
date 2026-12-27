from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.company_settings import CompanySettings
from app.models.customer import Customer
from app.models.pricing import CategoryMarkup
from app.models.product import Product

UNIT_PRICE = Decimal("0.0001")


def with_markup(cost: Decimal, percent: Decimal) -> Decimal:
    return (cost * (1 + percent / 100)).quantize(UNIT_PRICE, ROUND_HALF_UP)


def list_category_markups(db: Session) -> list[CategoryMarkup]:
    return list(db.scalars(select(CategoryMarkup).order_by(CategoryMarkup.category)))


def replace_category_markups(db: Session, rules: dict[str, Decimal]) -> list[CategoryMarkup]:
    db.execute(delete(CategoryMarkup))
    db.add_all(CategoryMarkup(category=k, markup_percent=v) for k, v in rules.items())
    db.commit()
    return list_category_markups(db)


class Pricing:
    """Ganancia que corresponde a cada material: cliente, luego categoría, luego general."""

    def __init__(self, db: Session, customer_id: int | None) -> None:
        customer = db.get(Customer, customer_id) if customer_id else None
        settings = db.get(CompanySettings, 1)
        self.customer = customer.markup_percent if customer else None
        self.default = settings.default_markup_percent if settings else None
        self.categories = {
            rule.category.lower(): rule.markup_percent for rule in list_category_markups(db)
        }

    def specific(self, category: str | None) -> Decimal | None:
        if self.customer is not None:
            return self.customer
        return self.categories.get((category or "").lower())

    def markup(self, category: str | None) -> Decimal | None:
        specific = self.specific(category)
        return self.default if specific is None else specific

    def price(self, product: Product) -> Decimal:
        if product.cost is None:
            return product.price
        markup = self.specific(product.category)
        # La ganancia general no pisa un precio de venta puesto a mano en el catálogo.
        if markup is None and product.price <= product.cost:
            markup = self.default
        return product.price if markup is None else with_markup(product.cost, markup)
