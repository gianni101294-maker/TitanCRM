from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.timezone import business_now
from app.models.company_settings import CompanySettings
from app.models.customer import Customer
from app.models.opportunity import Opportunity
from app.models.product import Product
from app.models.quote import Quote, QuoteItem
from app.schemas.quote import CompanySettingsSave, QuoteSave

CENT = Decimal("0.01")
UNIT_PRICE = Decimal("0.0001")
QUOTE_NUMBER_LOCK = 7_301_001


def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, ROUND_HALF_UP)


def convert(amount: Decimal, source: str, target: str, rate: Decimal | None) -> Decimal | None:
    if source == target:
        return amount
    if not rate:
        return None
    converted = amount * rate if source == "USD" else amount / rate
    return converted.quantize(UNIT_PRICE, ROUND_HALF_UP)


# ---------- Datos de la empresa ----------


def get_company_settings(db: Session) -> CompanySettings:
    settings = db.get(CompanySettings, 1)
    return settings or CompanySettings(
        id=1,
        company_name="Mi empresa",
        currency="PEN",
        tax_percent=Decimal(18),
        validity_days=15,
        min_markup_percent=Decimal(0),
    )


def save_company_settings(db: Session, payload: CompanySettingsSave) -> CompanySettings:
    settings = db.merge(CompanySettings(id=1, **payload.model_dump()))
    db.commit()
    return settings


# ---------- Cotizaciones ----------


def totals(quote: Quote) -> dict[str, Decimal]:
    subtotal = sum((money(i.quantity * i.unit_price) for i in quote.items), Decimal(0))
    discount = money(subtotal * quote.discount_percent / 100)
    tax = money((subtotal - discount) * quote.tax_percent / 100)
    return {
        "subtotal": money(subtotal),
        "discount": discount,
        "tax": tax,
        "total": money(subtotal - discount + tax),
    }


def summarize(quote: Quote) -> dict[str, Any]:
    return {
        "id": quote.id,
        "number": quote.number,
        "title": quote.title,
        "status": quote.status,
        "customer_id": quote.customer_id,
        "customer_name": quote.customer.company_name,
        "opportunity_id": quote.opportunity_id,
        "currency": quote.currency,
        "issue_date": quote.issue_date,
        "valid_until": quote.issue_date + timedelta(days=quote.validity_days),
        "created_by_name": quote.creator.full_name if quote.creator else None,
        **totals(quote),
    }


def detail(db: Session, quote: Quote, *, show_costs: bool) -> dict[str, Any]:
    data = summarize(quote)
    data |= {
        "contact_name": quote.customer.contact_name,
        "exchange_rate": quote.exchange_rate,
        "validity_days": quote.validity_days,
        "discount_percent": quote.discount_percent,
        "tax_percent": quote.tax_percent,
        "terms": quote.terms,
        "updated_at": quote.updated_at,
    }
    costs = [
        convert(i.unit_cost, i.cost_currency or quote.currency, quote.currency, quote.exchange_rate)
        if i.unit_cost is not None
        else None
        for i in quote.items
    ]
    below = items_below_minimum(quote, get_company_settings(db))
    data["items"] = [
        {
            "id": item.id,
            "product_id": item.product_id,
            "sku": item.sku,
            "name": item.name,
            "unit": item.unit,
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "line_total": money(item.quantity * item.unit_price),
            "below_minimum": item.id in below,
            "unit_cost": cost if show_costs else None,
        }
        for item, cost in zip(quote.items, costs, strict=True)
    ]
    if show_costs:
        missing = costs.count(None)
        data["items_without_cost"] = missing
        if quote.items and not missing:
            net = data["subtotal"] - data["discount"]
            cost = sum(
                (money(i.quantity * c) for i, c in zip(quote.items, costs, strict=True)),
                Decimal(0),
            )
            data["margin"] = net - cost
            data["margin_percent"] = money((net - cost) / net * 100) if net else None
    return data


def items_below_minimum(quote: Quote, settings: CompanySettings) -> set[int]:
    """Partidas cuyo precio, ya con descuento, no cubre el costo más el recargo mínimo.

    El vendedor puede editar el tipo de cambio, así que se usa el que dé el costo más
    alto entre el suyo y el de la empresa. Sin costo registrado no hay con qué comparar.
    """
    below = set()
    for item in quote.items:
        if item.unit_cost is None or item.unit_price == 0:
            continue
        source = item.cost_currency or quote.currency
        costs = [
            convert(item.unit_cost, source, quote.currency, rate)
            for rate in (quote.exchange_rate, settings.exchange_rate)
        ]
        cost = max((c for c in costs if c is not None), default=None)
        if cost is None:
            continue
        price = item.unit_price * (1 - quote.discount_percent / 100)
        if price < (cost * (1 + settings.min_markup_percent / 100)).quantize(UNIT_PRICE):
            below.add(item.id)
    return below


def _query():
    return select(Quote).options(
        joinedload(Quote.customer), joinedload(Quote.creator), selectinload(Quote.items)
    )


def list_quotes(
    db: Session, status: str | None = None, owner_id: int | None = None
) -> list[Quote]:
    query = _query().order_by(Quote.id.desc())
    if status:
        query = query.where(Quote.status == status)
    if owner_id is not None:
        query = query.where(Quote.customer.has(Customer.owner_id == owner_id))
    return list(db.scalars(query))


def get_quote(db: Session, quote_id: int) -> Quote:
    quote = db.scalar(_query().where(Quote.id == quote_id))
    if quote is None:
        raise LookupError("Cotización no encontrada.")
    return quote


def _next_number(db: Session) -> str:
    # El bloqueo evita números repetidos si dos personas crean a la vez.
    db.execute(select(func.pg_advisory_xact_lock(QUOTE_NUMBER_LOCK)))
    prefix = f"COT-{business_now().year}-"
    numbers = db.scalars(select(Quote.number).where(Quote.number.like(f"{prefix}%")))
    last = max((int(n.removeprefix(prefix)) for n in numbers), default=0)
    return f"{prefix}{last + 1:04d}"


def save_quote(
    db: Session, payload: QuoteSave, *, user_id: int, trust_costs: bool, quote: Quote | None = None
) -> Quote:
    if quote and quote.status != "draft":
        raise ValueError("Solo se puede editar en borrador. Devuélvela a borrador primero.")
    if db.get(Customer, payload.customer_id) is None:
        raise ValueError("El cliente indicado no existe.")
    if payload.opportunity_id:
        opportunity = db.get(Opportunity, payload.opportunity_id)
        if opportunity is None or opportunity.customer_id != payload.customer_id:
            raise ValueError("La oportunidad no pertenece a ese cliente.")

    current = {item.id: item for item in quote.items} if quote else {}
    items: list[QuoteItem] = []
    for position, line in enumerate(payload.items):
        if line.id is not None:
            item = current.pop(line.id, None)
            if item is None:
                raise ValueError("Una de las partidas ya no existe. Vuelve a abrir la cotización.")
        else:
            item = QuoteItem()
            if line.product_id is not None:
                product = db.get(Product, line.product_id)
                if product is None:
                    raise ValueError(f"«{line.name}» ya no está en el catálogo.")
                item.product_id = product.id
                item.unit_cost = product.cost
                item.cost_currency = product.currency
                if product.currency != payload.currency and not payload.exchange_rate:
                    raise ValueError("Indica el tipo de cambio: hay equipos en otra moneda.")
            # El costo del pedido es más reciente que el del catálogo, pero un vendedor
            # no puede reemplazar el costo registrado.
            if line.unit_cost is not None and (trust_costs or item.unit_cost is None):
                item.unit_cost = line.unit_cost
                item.cost_currency = payload.currency
        item.position = position
        item.sku = line.sku or None
        item.name = line.name
        item.unit = line.unit
        item.quantity = line.quantity
        item.unit_price = line.unit_price
        items.append(item)

    if quote is None:
        quote = Quote(number=_next_number(db), status="draft", created_by=user_id)
        db.add(quote)
    for field, value in payload.model_dump(exclude={"items"}).items():
        setattr(quote, field, value)
    quote.items = items
    quote.updated_at = func.now()
    db.commit()
    db.expire_all()
    return get_quote(db, quote.id)


def change_status(
    db: Session, quote: Quote, status: str, *, can_go_below_minimum: bool
) -> Quote:
    if status in {"sent", "accepted"}:
        if not quote.items:
            raise ValueError("Añade al menos un equipo antes de enviarla.")
        if any(item.unit_price == 0 for item in quote.items):
            raise ValueError("Hay equipos con precio cero. Revísalos antes de enviarla.")
        # Solo al salir de borrador: lo que ya envió un supervisor quedó aprobado.
        if quote.status == "draft" and not can_go_below_minimum:
            below = len(items_below_minimum(quote, get_company_settings(db)))
            if below:
                raise ValueError(
                    f"Hay {below} partidas por debajo del precio mínimo. "
                    "Súbelas o pide a un supervisor que envíe la cotización."
                    if below > 1
                    else "Hay 1 partida por debajo del precio mínimo. "
                    "Súbela o pide a un supervisor que envíe la cotización."
                )
    quote.status = status
    db.commit()
    return get_quote(db, quote.id)


def delete_quote(db: Session, quote: Quote) -> None:
    db.delete(quote)
    db.commit()
