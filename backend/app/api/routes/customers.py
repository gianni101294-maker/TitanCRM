from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.auth.permissions import (
    AdminUser,
    AuthenticatedCommercialUser,
    can_view_costs,
)
from app.auth.scope import can_see_customer, owner_filter
from app.database.session import get_db
from app.models.customer import Customer
from app.models.user import User
from app.schemas.customer import CustomerCreate, CustomerResponse, CustomerUpdate
from app.services.customer_service import (
    create_customer,
    delete_customer,
    get_customer_by_id,
    get_customers,
    update_customer,
)

router = APIRouter(
    prefix="/customers",
    tags=["Customers"],
)


def respond(customer: Customer, user: User) -> CustomerResponse:
    response = CustomerResponse.model_validate(customer)
    if not can_view_costs(user):
        response.markup_percent = None
    return response


@router.get(
    "",
    response_model=list[CustomerResponse],
)
def list_customers(
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    return [
        respond(customer, current_user)
        for customer in get_customers(db, owner_filter(current_user))
    ]


@router.post(
    "",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_new_customer(
    payload: CustomerCreate,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    try:
        # El vendedor queda como dueño de lo que registra y no fija ganancias.
        if not can_view_costs(current_user):
            payload.owner_id = current_user.id
            payload.markup_percent = None
        return respond(create_customer(db, payload), current_user)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error


@router.put(
    "/{customer_id}",
    response_model=CustomerResponse,
)
def edit_customer(
    customer_id: int,
    payload: CustomerUpdate,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AuthenticatedCommercialUser,
):
    customer = get_customer_by_id(
        db,
        customer_id,
    )

    if not can_see_customer(current_user, customer):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cliente no encontrado.",
        )

    try:
        if not can_view_costs(current_user):
            payload = CustomerUpdate(
                **payload.model_dump(
                    exclude_unset=True,
                    exclude={"owner_id", "markup_percent"},
                )
            )
        return respond(update_customer(db, customer, payload), current_user)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error


@router.delete(
    "/{customer_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_customer(
    customer_id: int,
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    current_user: AdminUser,
):
    customer = get_customer_by_id(
        db,
        customer_id,
    )

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cliente no encontrado.",
        )

    try:
        delete_customer(
            db,
            customer,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error

    return Response(
        status_code=status.HTTP_204_NO_CONTENT,
    )