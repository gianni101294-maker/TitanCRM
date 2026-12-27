from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.auth.permissions import (
    AdminOrSupervisorUser,
    AdminUser,
    AuthenticatedCommercialUser,
    can_view_costs,
)
from app.auth.scope import require_customer
from app.database.session import get_db
from app.models.product import Product
from app.models.user import User
from app.schemas.product import (
    ImportOptions,
    ImportResult,
    OrderResult,
    ProductFilters,
    ProductPage,
    ProductResponse,
    ProductSave,
    SheetPreview,
)
from app.services import product_import_service, product_service

MAX_FILE_BYTES = 10 * 1024 * 1024

router = APIRouter(prefix="/products", tags=["Products"])
Db = Annotated[Session, Depends(get_db)]


def respond(product: Product, user: User) -> ProductResponse:
    response = ProductResponse.model_validate(product)
    if not can_view_costs(user):
        response.cost = None
    return response


def find(db: Session, product_id: int) -> Product:
    try:
        return product_service.get_product(db, product_id)
    except LookupError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error


def read_file(file: Annotated[UploadFile, File()]) -> bytes:
    content = file.file.read(MAX_FILE_BYTES + 1)
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "El archivo supera los 10 MB.")
    return content


@router.get("", response_model=ProductPage)
def list_products(
    db: Db,
    current_user: AuthenticatedCommercialUser,
    search: Annotated[str, Query(max_length=200)] = "",
    brand: str | None = None,
    category: str | None = None,
    active: bool | None = None,
    without_price: bool = False,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    items, total = product_service.list_products(
        db,
        search=search,
        brand=brand,
        category=category,
        active=active,
        without_price=without_price,
        offset=offset,
        limit=limit,
    )
    return {"items": [respond(item, current_user) for item in items], "total": total}


@router.get("/filters", response_model=ProductFilters)
def get_filters(db: Db, current_user: AuthenticatedCommercialUser):
    return product_service.product_filters(db)


def read_options(options: Annotated[str, Form()]) -> ImportOptions:
    try:
        return ImportOptions.model_validate_json(options)
    except ValidationError as error:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Las opciones de importación no son válidas."
        ) from error


@router.post("/import/preview", response_model=list[SheetPreview])
def preview_import(
    content: Annotated[bytes, Depends(read_file)],
    current_user: AuthenticatedCommercialUser,
):
    try:
        return product_import_service.preview_workbook(content)
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error


@router.post("/import", response_model=ImportResult)
def run_import(
    db: Db,
    content: Annotated[bytes, Depends(read_file)],
    options: Annotated[ImportOptions, Depends(read_options)],
    current_user: AdminOrSupervisorUser,
):
    try:
        return product_import_service.import_products(db, content, options)
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error


@router.post("/order-lines", response_model=OrderResult)
def read_order_lines(
    db: Db,
    content: Annotated[bytes, Depends(read_file)],
    options: Annotated[ImportOptions, Depends(read_options)],
    current_user: AuthenticatedCommercialUser,
):
    """Lee un pedido en Excel y lo cruza con el catálogo, sin guardar nada."""
    try:
        require_customer(db, current_user, options.customer_id)
        return product_import_service.read_order(db, content, options)
    except ValueError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductSave, db: Db, current_user: AdminOrSupervisorUser):
    try:
        return respond(product_service.save_product(db, payload), current_user)
    except ValueError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error


@router.put("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int, payload: ProductSave, db: Db, current_user: AdminOrSupervisorUser
):
    product = find(db, product_id)
    try:
        return respond(product_service.save_product(db, payload, product), current_user)
    except ValueError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: int, db: Db, current_user: AdminUser):
    product_service.delete_product(db, find(db, product_id))
