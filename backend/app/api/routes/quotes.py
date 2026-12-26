from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.permissions import AdminUser, AuthenticatedCommercialUser, can_view_costs
from app.database.session import get_db
from app.models.quote import Quote
from app.schemas.quote import (
    CompanySettingsResponse,
    CompanySettingsSave,
    QuoteResponse,
    QuoteSave,
    QuoteStatus,
    QuoteStatusUpdate,
    QuoteSummary,
)
from app.services import quote_service

router = APIRouter(prefix="/quotes", tags=["Quotes"])
settings_router = APIRouter(prefix="/settings/company", tags=["Settings"])
Db = Annotated[Session, Depends(get_db)]


def find(db: Session, quote_id: int) -> Quote:
    try:
        return quote_service.get_quote(db, quote_id)
    except LookupError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error


@router.get("", response_model=list[QuoteSummary])
def list_quotes(
    db: Db, current_user: AuthenticatedCommercialUser, status: QuoteStatus | None = None
):
    return [quote_service.summarize(q) for q in quote_service.list_quotes(db, status)]


@router.get("/{quote_id}", response_model=QuoteResponse)
def get_quote(quote_id: int, db: Db, current_user: AuthenticatedCommercialUser):
    return quote_service.detail(db, find(db, quote_id), show_costs=can_view_costs(current_user))


@router.post("", response_model=QuoteResponse, status_code=status.HTTP_201_CREATED)
def create_quote(payload: QuoteSave, db: Db, current_user: AuthenticatedCommercialUser):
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
    try:
        quote = quote_service.save_quote(
            db,
            payload,
            user_id=current_user.id,
            trust_costs=can_view_costs(current_user),
            quote=find(db, quote_id),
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
            find(db, quote_id),
            payload.status,
            can_go_below_minimum=can_view_costs(current_user),
        )
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    return quote_service.detail(db, quote, show_costs=can_view_costs(current_user))


@router.delete("/{quote_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quote(quote_id: int, db: Db, current_user: AdminUser):
    quote_service.delete_quote(db, find(db, quote_id))


@settings_router.get("", response_model=CompanySettingsResponse)
def get_company_settings(db: Db, current_user: AuthenticatedCommercialUser):
    response = CompanySettingsResponse.model_validate(quote_service.get_company_settings(db))
    if not can_view_costs(current_user):
        response.min_markup_percent = None
    return response


@settings_router.put("", response_model=CompanySettingsResponse)
def update_company_settings(payload: CompanySettingsSave, db: Db, current_user: AdminUser):
    return quote_service.save_company_settings(db, payload)
