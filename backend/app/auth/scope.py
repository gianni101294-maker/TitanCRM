"""Privacidad entre vendedores.

Todo cuelga del cliente: un vendedor ve los clientes que tiene asignados y, con ellos,
sus oportunidades, actividades y cotizaciones. Lo ajeno responde 404, como si no
existiera. Administradores y supervisores ven todo.
"""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.user import User


def owner_filter(user: User) -> int | None:
    """Id del dueño por el que hay que filtrar, o None si el usuario ve todo."""
    return user.id if user.role == "sales" else None


def can_see_customer(user: User, customer: Customer | None) -> bool:
    owner_id = owner_filter(user)
    return customer is not None and (owner_id is None or customer.owner_id == owner_id)


def require_customer(
    db: Session, user: User, customer_id: int | None, detail: str = "Cliente no encontrado."
) -> None:
    if owner_filter(user) is None or customer_id is None:
        return
    if not can_see_customer(user, db.get(Customer, customer_id)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail)
