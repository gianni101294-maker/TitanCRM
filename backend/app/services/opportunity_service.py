from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.opportunity import Opportunity
from app.models.user import User
from app.schemas.opportunity import (
    OpportunityCreate,
    OpportunityUpdate,
)
from app.services.automation_service import (
    execute_automation_trigger,
)
from app.services.opportunity_event_service import (
    create_opportunity_event,
)

LOSS_REASON_LABELS = {
    "price": "Precio",
    "competition": "Competencia",
    "no_budget": "Sin presupuesto",
    "project_cancelled": "Proyecto cancelado",
    "no_response": "Sin respuesta",
    "other": "Otro",
}


def get_opportunity_by_id(
    db: Session,
    opportunity_id: int,
) -> Opportunity | None:
    statement = select(
        Opportunity,
    ).where(
        Opportunity.id
        == opportunity_id,
    )

    return db.scalar(
        statement,
    )


def get_customer_by_id(
    db: Session,
    customer_id: int,
) -> Customer | None:
    statement = select(
        Customer,
    ).where(
        Customer.id
        == customer_id,
    )

    return db.scalar(
        statement,
    )


def get_user_by_id(
    db: Session,
    user_id: int,
) -> User | None:
    statement = select(
        User,
    ).where(
        User.id
        == user_id,
    )

    return db.scalar(
        statement,
    )


def list_opportunities(
    db: Session,
    owner_id: int | None = None,
) -> list[Opportunity]:
    statement = select(
        Opportunity,
    ).order_by(
        Opportunity.id.desc(),
    )

    if owner_id is not None:
        statement = statement.join(
            Customer, Opportunity.customer_id == Customer.id
        ).where(Customer.owner_id == owner_id)

    return list(
        db.scalars(
            statement,
        ).all(),
    )


def list_customer_opportunities(
    db: Session,
    customer_id: int,
) -> list[Opportunity]:
    customer = get_customer_by_id(
        db,
        customer_id,
    )

    if customer is None:
        raise ValueError(
            "Cliente no encontrado.",
        )

    statement = (
        select(
            Opportunity,
        )
        .where(
            Opportunity.customer_id
            == customer_id,
        )
        .order_by(
            Opportunity.id.desc(),
        )
    )

    return list(
        db.scalars(
            statement,
        ).all(),
    )


def get_opportunity(
    db: Session,
    opportunity_id: int,
) -> Opportunity:
    opportunity = (
        get_opportunity_by_id(
            db,
            opportunity_id,
        )
    )

    if opportunity is None:
        raise ValueError(
            "Oportunidad no encontrada.",
        )

    return opportunity


def register_opportunity(
    db: Session,
    opportunity_data: OpportunityCreate,
    user_id: int | None = None,
) -> Opportunity:
    customer = get_customer_by_id(
        db,
        opportunity_data.customer_id,
    )

    if customer is None:
        raise ValueError(
            "El cliente indicado no existe.",
        )

    loss_reason = (
        opportunity_data.loss_reason
    )

    loss_reason_detail = (
        opportunity_data.loss_reason_detail
    )

    if (
        loss_reason_detail
        is not None
    ):
        loss_reason_detail = (
            loss_reason_detail.strip()
            or None
        )

    if (
        opportunity_data.stage
        != "lost"
    ):
        loss_reason = None
        loss_reason_detail = None

    elif loss_reason != "other":
        loss_reason_detail = None

    opportunity = Opportunity(
        title=(
            opportunity_data.title.strip()
        ),
        value=opportunity_data.value,
        stage=opportunity_data.stage,
        priority=(
            opportunity_data.priority
        ),
        probability=(
            opportunity_data.probability
        ),
        expected_close_date=(
            opportunity_data.expected_close_date
        ),
        loss_reason=loss_reason,
        loss_reason_detail=(
            loss_reason_detail
        ),
        notes=opportunity_data.notes,
        assigned_user_id=(
            opportunity_data.assigned_user_id
        ),
        customer_id=(
            opportunity_data.customer_id
        ),
    )

    db.add(
        opportunity,
    )

    db.flush()

    create_opportunity_event(
        db=db,
        opportunity_id=opportunity.id,
        event_type="created",
        title="Oportunidad creada",
        description=(
            f"Se creó la oportunidad "
            f"«{opportunity.title}»."
        ),
        user_id=user_id,
        commit=False,
    )

    db.commit()
    db.refresh(
        opportunity,
    )

    return opportunity


def edit_opportunity(
    db: Session,
    opportunity_id: int,
    opportunity_data: OpportunityUpdate,
    user_id: int | None = None,
) -> Opportunity:
    opportunity = get_opportunity(
        db,
        opportunity_id,
    )

    update_data = (
        opportunity_data.model_dump(
            exclude_unset=True,
        )
    )

    if "customer_id" in update_data:
        customer = get_customer_by_id(
            db,
            update_data[
                "customer_id"
            ],
        )

        if customer is None:
            raise ValueError(
                "El cliente indicado no existe.",
            )

    if (
        "title" in update_data
        and update_data["title"]
        is not None
    ):
        update_data["title"] = (
            update_data[
                "title"
            ].strip()
        )

    if (
        "loss_reason_detail"
        in update_data
        and update_data[
            "loss_reason_detail"
        ]
        is not None
    ):
        update_data[
            "loss_reason_detail"
        ] = (
            update_data[
                "loss_reason_detail"
            ].strip()
            or None
        )

    resulting_stage = (
        update_data.get(
            "stage",
            opportunity.stage,
        )
    )

    if resulting_stage != "lost":
        update_data[
            "loss_reason"
        ] = None

        update_data[
            "loss_reason_detail"
        ] = None

    else:
        resulting_loss_reason = (
            update_data.get(
                "loss_reason",
                opportunity.loss_reason,
            )
        )

        if (
            resulting_loss_reason
            != "other"
        ):
            update_data[
                "loss_reason_detail"
            ] = None

    tracked_fields = {
        "title": (
            "title_changed",
            "Título modificado",
            "Título",
        ),
        "stage": (
            "stage_changed",
            "Etapa modificada",
            "Etapa",
        ),
        "probability": (
            "probability_changed",
            "Probabilidad modificada",
            "Probabilidad",
        ),
        "value": (
            "value_changed",
            "Valor modificado",
            "Valor",
        ),
        "priority": (
            "priority_changed",
            "Prioridad modificada",
            "Prioridad",
        ),
        "expected_close_date": (
            "close_date_changed",
            "Fecha de cierre modificada",
            "Fecha estimada de cierre",
        ),
        "loss_reason": (
            "loss_reason_changed",
            "Motivo de pérdida modificado",
            "Motivo de pérdida",
        ),
        "loss_reason_detail": (
            "loss_reason_detail_changed",
            "Detalle de pérdida modificado",
            "Detalle de pérdida",
        ),
        "notes": (
            "notes_changed",
            "Notas modificadas",
            "Notas",
        ),
        "assigned_user_id": (
            "assignee_changed",
            "Responsable modificado",
            "Responsable",
        ),
        "customer_id": (
            "customer_changed",
            "Cliente modificado",
            "Cliente",
        ),
    }

    changes = []

    for field, value in update_data.items():
        old_value = getattr(
            opportunity,
            field,
        )

        if old_value != value:
            changes.append(
                (
                    field,
                    old_value,
                    value,
                )
            )

        setattr(
            opportunity,
            field,
            value,
        )

    db.flush()

    for (
        field,
        old_value,
        new_value,
    ) in changes:
        event_config = (
            tracked_fields.get(
                field,
            )
        )

        if event_config is None:
            continue

        (
            event_type,
            event_title,
            field_label,
        ) = event_config

        if field == "probability":
            old_display = (
                f"{old_value}%"
                if old_value
                is not None
                else "Sin definir"
            )

            new_display = (
                f"{new_value}%"
                if new_value
                is not None
                else "Sin definir"
            )

        elif field == "value":
            old_display = (
                f"S/ {old_value:,.2f}"
                if old_value
                is not None
                else "Sin definir"
            )

            new_display = (
                f"S/ {new_value:,.2f}"
                if new_value
                is not None
                else "Sin definir"
            )

        elif field == "stage":
            stage_labels = {
                "prospect": "Prospecto",
                "contacted": "Contactado",
                "proposal": "Propuesta",
                "negotiation": "Negociación",
                "won": "Ganada",
                "lost": "Perdida",
            }

            old_display = (
                stage_labels.get(
                    str(old_value),
                    str(old_value),
                )
                if old_value
                is not None
                else "Sin definir"
            )

            new_display = (
                stage_labels.get(
                    str(new_value),
                    str(new_value),
                )
                if new_value
                is not None
                else "Sin definir"
            )

        elif field == "priority":
            priority_labels = {
                "low": "Baja",
                "medium": "Media",
                "high": "Alta",
            }

            old_display = (
                priority_labels.get(
                    str(old_value),
                    str(old_value),
                )
                if old_value
                is not None
                else "Sin definir"
            )

            new_display = (
                priority_labels.get(
                    str(new_value),
                    str(new_value),
                )
                if new_value
                is not None
                else "Sin definir"
            )

        elif field == "loss_reason":
            old_display = (
                LOSS_REASON_LABELS.get(
                    str(old_value),
                    str(old_value),
                )
                if old_value
                is not None
                else "Sin motivo"
            )

            new_display = (
                LOSS_REASON_LABELS.get(
                    str(new_value),
                    str(new_value),
                )
                if new_value
                is not None
                else "Sin motivo"
            )

        elif (
            field
            == "loss_reason_detail"
        ):
            old_display = (
                str(old_value)
                if old_value
                else "Sin detalle"
            )

            new_display = (
                str(new_value)
                if new_value
                else "Sin detalle"
            )

        elif (
            field
            == "expected_close_date"
        ):
            old_display = (
                old_value.strftime(
                    "%d/%m/%Y",
                )
                if old_value
                is not None
                else "Sin fecha"
            )

            new_display = (
                new_value.strftime(
                    "%d/%m/%Y",
                )
                if new_value
                is not None
                else "Sin fecha"
            )

        elif (
            field
            == "assigned_user_id"
        ):
            old_user = (
                get_user_by_id(
                    db,
                    old_value,
                )
                if old_value
                is not None
                else None
            )

            new_user = (
                get_user_by_id(
                    db,
                    new_value,
                )
                if new_value
                is not None
                else None
            )

            old_display = (
                old_user.full_name
                if old_user
                is not None
                else "Sin responsable"
            )

            new_display = (
                new_user.full_name
                if new_user
                is not None
                else "Sin responsable"
            )

        elif field == "customer_id":
            old_customer = (
                get_customer_by_id(
                    db,
                    old_value,
                )
                if old_value
                is not None
                else None
            )

            new_customer = (
                get_customer_by_id(
                    db,
                    new_value,
                )
                if new_value
                is not None
                else None
            )

            old_display = (
                old_customer.company_name
                if old_customer
                is not None
                else "Sin cliente"
            )

            new_display = (
                new_customer.company_name
                if new_customer
                is not None
                else "Sin cliente"
            )

        elif field == "title":
            old_display = (
                f"«{old_value}»"
                if old_value
                else "Sin título"
            )

            new_display = (
                f"«{new_value}»"
                if new_value
                else "Sin título"
            )

        elif field == "notes":
            old_display = (
                "Con notas"
                if old_value
                else "Sin notas"
            )

            new_display = (
                "Con notas"
                if new_value
                else "Sin notas"
            )

        else:
            old_display = (
                str(old_value)
                if old_value
                is not None
                else "Sin definir"
            )

            new_display = (
                str(new_value)
                if new_value
                is not None
                else "Sin definir"
            )

        create_opportunity_event(
            db=db,
            opportunity_id=opportunity.id,
            event_type=event_type,
            title=event_title,
            description=(
                f"{field_label}: "
                f"{old_display} → "
                f"{new_display}"
            ),
            user_id=user_id,
            old_stage=(
                str(old_value)
                if (
                    field == "stage"
                    and old_value
                    is not None
                )
                else None
            ),
            new_stage=(
                str(new_value)
                if (
                    field == "stage"
                    and new_value
                    is not None
                )
                else None
            ),
            commit=False,
        )

        if field == "stage":
            execute_automation_trigger(
                db=db,
                trigger_type=(
                    "opportunity_stage_changed"
                ),
                opportunity=opportunity,
                context={
                    "stage": str(
                        new_value,
                    ),
                    "old_stage": (
                        str(
                            old_value,
                        )
                        if old_value
                        is not None
                        else None
                    ),
                    "priority": (
                        opportunity.priority
                    ),
                    "probability": (
                        opportunity.probability
                    ),
                    "value": (
                        opportunity.value
                    ),
                    "loss_reason": (
                        opportunity.loss_reason
                    ),
                },
            )

    db.commit()
    db.refresh(
        opportunity,
    )

    return opportunity


def remove_opportunity(
    db: Session,
    opportunity_id: int,
) -> None:
    opportunity = get_opportunity(
        db,
        opportunity_id,
    )

    db.delete(
        opportunity,
    )

    db.commit()