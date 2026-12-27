from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from sqlalchemy.orm import Session

from app.auth.permissions import (
    AdminOrSupervisorUser,
    AdminUser,
    AuthenticatedCommercialUser,
    can_view_costs,
)
from app.auth.scope import owner_filter, require_customer
from app.database.session import get_db
from app.models.pricing import CompanyLogo
from app.models.product import Product
from app.models.quote import Quote
from app.models.user import User
from app.schemas.quote import (
    CategoryMarkupRule,
    CompanySettingsResponse,
    CompanySettingsSave,
    PriceRequest,
    PriceResponse,
    QuoteResponse,
    QuoteSave,
    QuoteStatus,
    QuoteStatusUpdate,
    QuoteSummary,
)
from app.services import pricing_service, quote_service

router = APIRouter(prefix="/quotes", tags=["Quotes"])
settings_router = APIRouter(prefix="/settings", tags=["Settings"])
Db = Annotated[Session, Depends(get_db)]

MAX_LOGO_BYTES = 2 * 1024 * 1024
LOGO_TYPES = {b"\x89PNG\r\n\x1a\n": "image/png", b"\xff\xd8\xff": "image/jpeg"}


def find(db: Session, quote_id: int, user: User) -> Quote:
    try:
        quote = quote_service.get_quote(db, quote_id)
        require_customer(db, user, quote.customer_id, "Cotización no encontrada.")
        return quote
    except LookupError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error


@router.get("", response_model=list[QuoteSummary])
def list_quotes(
    db: Db, current_user: AuthenticatedCommercialUser, status: QuoteStatus | None = None
):
    return [
        quote_service.summarize(q)
        for q in quote_service.list_quotes(db, status, owner_filter(current_user))
    ]


@router.post("/price", response_model=PriceResponse)
def get_price(payload: PriceRequest, db: Db, current_user: AuthenticatedCommercialUser):
    """Precio de un material para un cliente, con la ganancia que le corresponde."""
    require_customer(db, current_user, payload.customer_id)
    product = db.get(Product, payload.product_id)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Material no encontrado.")
    return {
        "price": pricing_service.Pricing(db, payload.customer_id).price(product),
        "currency": product.currency,
    }


@router.get("/{quote_id}", response_model=QuoteResponse)
def get_quote(quote_id: int, db: Db, current_user: AuthenticatedCommercialUser):
    return quote_service.detail(db, find(db, quote_id, current_user), show_costs=can_view_costs(current_user))


@router.post("", response_model=QuoteResponse, status_code=status.HTTP_201_CREATED)
def create_quote(payload: QuoteSave, db: Db, current_user: AuthenticatedCommercialUser):
    require_customer(db, current_user, payload.customer_id)
    try:
        quote = quote_service.save_quote(
            db,
            payload,
            user_id=current_user.id,
            trust_costs=can_view_costs(current_user),
        )
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    return quote_service.detail(db, quote, show_costs=can_view_costs(current_user))


@router.put("/{quote_id}", response_model=QuoteResponse)
def update_quote(
    quote_id: int, payload: QuoteSave, db: Db, current_user: AuthenticatedCommercialUser
):
    require_customer(db, current_user, payload.customer_id)
    try:
        quote = quote_service.save_quote(
            db,
            payload,
            user_id=current_user.id,
            trust_costs=can_view_costs(current_user),
            quote=find(db, quote_id, current_user),
        )
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    return quote_service.detail(db, quote, show_costs=can_view_costs(current_user))


@router.patch("/{quote_id}/status", response_model=QuoteResponse)
def update_status(
    quote_id: int, payload: QuoteStatusUpdate, db: Db, current_user: AuthenticatedCommercialUser
):
    try:
        quote = quote_service.change_status(
            db,
            find(db, quote_id, current_user),
            payload.status,
            can_go_below_minimum=can_view_costs(current_user),
        )
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    return quote_service.detail(db, quote, show_costs=can_view_costs(current_user))


@router.delete("/{quote_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quote(quote_id: int, db: Db, current_user: AdminUser):
    quote_service.delete_quote(db, find(db, quote_id, current_user))


@settings_router.get("/company", response_model=CompanySettingsResponse)
def get_company_settings(db: Db, current_user: AuthenticatedCommercialUser):
    response = CompanySettingsResponse.model_validate(quote_service.get_company_settings(db))
    if not can_view_costs(current_user):
        response.min_markup_percent = None
        response.default_markup_percent = None
    return response


@settings_router.put("/company", response_model=CompanySettingsResponse)
def update_company_settings(payload: CompanySettingsSave, db: Db, current_user: AdminUser):
    return quote_service.save_company_settings(db, payload)


@settings_router.get("/markups", response_model=list[CategoryMarkupRule])
def get_category_markups(db: Db, current_user: AdminOrSupervisorUser):
    return pricing_service.list_category_markups(db)


@settings_router.put("/markups", response_model=list[CategoryMarkupRule])
def update_category_markups(rules: list[CategoryMarkupRule], db: Db, current_user: AdminUser):
    by_category = {rule.category.lower(): rule for rule in rules}
    if len(by_category) != len(rules):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Hay una categoría repetida.")
    return pricing_service.replace_category_markups(
        db, {rule.category: rule.markup_percent for rule in rules}
    )


@settings_router.get("/logo")
def get_logo(db: Db, current_user: AuthenticatedCommercialUser):
    logo = db.get(CompanyLogo, 1)
    if logo is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    return Response(logo.content, media_type=logo.media_type)


@settings_router.put("/logo", status_code=status.HTTP_204_NO_CONTENT)
def update_logo(file: Annotated[UploadFile, File()], db: Db, current_user: AdminUser):
    content = file.file.read(MAX_LOGO_BYTES + 1)
    if len(content) > MAX_LOGO_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "El logo supera los 2 MB.")
    # Se mira el contenido, no el nombre del archivo.
    media_type = next((t for start, t in LOGO_TYPES.items() if content.startswith(start)), None)
    if media_type is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "El logo debe ser PNG o JPG.")
    db.merge(CompanyLogo(id=1, media_type=media_type, content=content))
    db.commit()


@settings_router.delete("/logo", status_code=status.HTTP_204_NO_CONTENT)
def delete_logo(db: Db, current_user: AdminUser):
    logo = db.get(CompanyLogo, 1)
    if logo:
        db.delete(logo)
        db.commit()
