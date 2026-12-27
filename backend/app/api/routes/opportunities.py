from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.auth.permissions import AdminUser, AuthenticatedCommercialUser
from app.auth.scope import owner_filter, require_customer
from app.database.session import get_db
from app.models.opportunity import Opportunity
from app.models.user import User
from app.schemas.opportunity import (
    OpportunityCreate,
    OpportunityResponse,
    OpportunityUpdate,
)
from app.schemas.opportunity_event import OpportunityEventResponse
from app.services.opportunity_event_service import get_opportunity_events
from app.services.opportunity_service import (
    edit_opportunity,
    get_opportunity,
    list_customer_opportunities,
    list_opportunities,
    register_opportunity,
    remove_opportunity,
)

router = APIRouter(
    prefix="/opportunities",
    tags=["Opportunities"],
)


def require_opportunity(db: Session, user: User, opportunity_id: int) -> Opportunity:
    """Lanza ValueError si no existe y 404 si es de otro vendedor."""
    opportunity = get_opportunity(db, opportunity_id)
    require_customer(db, user, opportunity.customer_id, "Oportunidad no encontrada.")
    return opportunity


@router.get(
    "",
    response_model=list[OpportunityResponse],
)
def get_all_opportunities(
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    return list_opportunities(db, owner_filter(current_user))


@router.get(
    "/{opportunity_id}",
    response_model=OpportunityResponse,
)
def get_one_opportunity(
    opportunity_id: int,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    try:
        return require_opportunity(db, current_user, opportunity_id)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(error),
        ) from error


@router.get(
    "/{opportunity_id}/events",
    response_model=list[OpportunityEventResponse],
)
def get_events_for_opportunity(
    opportunity_id: int,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    try:
        require_opportunity(db, current_user, opportunity_id)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(error),
        ) from error

    return get_opportunity_events(
        db,
        opportunity_id,
    )


@router.get(
    "/customer/{customer_id}",
    response_model=list[OpportunityResponse],
)
def get_by_customer(
    customer_id: int,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    require_customer(db, current_user, customer_id)

    try:
        return list_customer_opportunities(
            db,
            customer_id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(error),
        ) from error


@router.post(
    "",
    response_model=OpportunityResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_new_opportunity(
    payload: OpportunityCreate,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    require_customer(db, current_user, payload.customer_id)

    try:
        return register_opportunity(
            db,
            payload,
            user_id=current_user.id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error


@router.put(
    "/{opportunity_id}",
    response_model=OpportunityResponse,
)
def update_existing_opportunity(
    opportunity_id: int,
    payload: OpportunityUpdate,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    require_customer(db, current_user, payload.customer_id)

    try:
        require_opportunity(db, current_user, opportunity_id)
        return edit_opportunity(
            db,
            opportunity_id,
            payload,
            user_id=current_user.id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(error),
        ) from error


@router.delete(
    "/{opportunity_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_existing_opportunity(
    opportunity_id: int,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AdminUser,
):
    try:
        remove_opportunity(
            db,
            opportunity_id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(error),
        ) from error

    return Response(
        status_code=status.HTTP_204_NO_CONTENT,
    )