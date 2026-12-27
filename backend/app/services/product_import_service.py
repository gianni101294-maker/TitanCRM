"""Importación del catálogo desde Excel (.xlsx).

El archivo se analiza en el servidor y nunca se guarda. Las celdas vacías no borran
datos existentes, de modo que un Excel con solo código y precio sirve para
actualizar precios.
"""

import re
import unicodedata
from collections import Counter
from collections.abc import Iterator
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from io import BytesIO
from typing import Any
from zipfile import BadZipFile

from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.product import Product
from app.schemas.product import ImportOptions
from app.services.pricing_service import Pricing, with_markup

MAX_ROWS = 20_000
MAX_COLUMNS = 60
MAX_ORDER_LINES = 1000
HEADER_SEARCH_ROWS = 30
MAX_AMOUNT = Decimal("9999999999")
UNIT_PRICE = Decimal("0.0001")

LIMITS = {
    "sku": 80,
    "client_code": 80,
    "name": 255,
    "description": 4000,
    "brand": 100,
    "category": 100,
    "unit": 20,
}

# Gana la primera coincidencia de cada lista; cada columna se usa una sola vez.
HEADER_WORDS: dict[str, tuple[str, ...]] = {
    "sku": ("odoo", "oddo", "sku", "codigo interno", "codigo", "cod", "referencia", "ref", "order code", "part number"),
    "client_code": ("^material$", "codigo cliente", "codigo sap", "matricula"),
    "name": ("nombre", "texto breve", "producto", "descripcion", "description", "equipo", "articulo", "detalle", "modelo", "material"),
    "description": ("descripcion", "description", "detalle", "caracteristicas", "especificaciones", "observaciones"),
    # En las listas de la empresa, «p unit» es lo que cuesta el material, sin IGV.
    "cost": ("costo", "coste", "cost", "precio compra", "precio de compra", "precio proveedor", "p unitario", "p unit", "p u", "pu"),
    "price": ("precio venta", "precio de venta", "pvp", "precio unitario", "precio lista", "precio de lista", "precio", "price"),
    "quantity": ("cantidad", "cant", "qty", "quantity"),
    "brand": ("marca", "fabricante", "brand"),
    "category": ("categoria", "familia", "linea", "rubro", "grupo", "tipo", "category"),
    "unit": ("unidad", "und", "um", "u m", "unit"),
    "currency": ("moneda", "currency", "divisa"),
}

# «AB0000001 CASCO»: código pegado al inicio de la descripción.
LEADING_CODE = re.compile(r"^([A-Z]{2,4}\d{5,})\s+(\S.*)$")
SECTION_PREFIX = re.compile(r"^(categor[ií]a|paquete|familia|grupo)[^:]*:\s*", re.IGNORECASE)
SECTION_COUNT = re.compile(r"\s*\(\s*\d+\s+[ií]tems?\s*\)\s*$", re.IGNORECASE)


def normalize(value: Any) -> str:
    text = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def cell_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return re.sub(r"\s+", " ", str(value)).strip()


def parse_amount(value: Any) -> Decimal | None:
    """Acepta números y textos como «S/ 1,234.50», «US$ 1.234,50» o «1 234.5»."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int | float | Decimal):
        number = Decimal(str(value))
    else:
        text = re.sub(r"(?i)s/\.?|us\$|usd|pen|soles|\$|\s", "", str(value))
        if not text or text in {"-", "--"}:
            return None
        if "," in text and "." in text:
            decimal_mark = max(",", ".", key=text.rfind)
            thousands = "." if decimal_mark == "," else ","
            text = text.replace(thousands, "").replace(decimal_mark, ".")
        elif "," in text:
            # «1,234» son miles; «12,5» y «12,50» son decimales.
            text = (
                text.replace(",", "")
                if re.fullmatch(r"\d{1,3}(,\d{3})+", text)
                else text.replace(",", ".")
            )
        try:
            number = Decimal(text)
        except InvalidOperation:
            raise ValueError(f"«{value}» no es un importe válido") from None
    if not number.is_finite() or number < 0 or number > MAX_AMOUNT:
        raise ValueError(f"«{value}» no es un importe válido")
    return number.quantize(UNIT_PRICE, ROUND_HALF_UP)


def detect_currency(text: Any) -> str | None:
    # En los formatos de Excel, «[$-409]» indica idioma, no moneda.
    value = re.sub(r"\[\$-[^\]]*\]", "", str(text or "")).upper()
    if "US$" in value or "USD" in value or "DOLAR" in value or "DÓLAR" in value:
        return "USD"
    if "S/" in value or "PEN" in value or "SOLES" in value:
        return "PEN"
    return "USD" if "$" in value else None


def open_workbook(content: bytes):
    try:
        return load_workbook(BytesIO(content), read_only=True, data_only=True)
    except (BadZipFile, InvalidFileException, KeyError, OSError, ValueError) as error:
        raise ValueError(
            "No se pudo leer el archivo. Guárdalo en Excel como «Libro de Excel (.xlsx)»."
        ) from error


def guess_mapping(headers: list[Any]) -> dict[str, int]:
    names = [normalize(header) for header in headers]
    mapping: dict[str, int] = {}
    for field, words in HEADER_WORDS.items():
        for word in words:
            match = next(
                (
                    index
                    for index, name in enumerate(names)
                    if index not in mapping.values() and re.search(word if word.startswith("^") else rf"\b{word}\b", name)
                ),
                None,
            )
            if match is not None:
                mapping[field] = match
                break
    return mapping


def preview_workbook(content: bytes) -> list[dict[str, Any]]:
    workbook = open_workbook(content)
    try:
        previews = []
        for sheet in workbook.worksheets:
            cells = list(
                sheet.iter_rows(max_row=HEADER_SEARCH_ROWS + 8, max_col=MAX_COLUMNS)
            )
            rows = [[cell.value for cell in row] for row in cells]
            if not any(cell_text(value) for row in rows for value in row):
                continue

            # El encabezado es la fila donde se reconocen más columnas.
            scores = [len(guess_mapping(row)) for row in rows[:HEADER_SEARCH_ROWS]]
            header = scores.index(max(scores))
            if scores[header] < 2:
                header = next(
                    i for i, row in enumerate(rows) if any(cell_text(v) for v in row)
                )

            mapping = guess_mapping(rows[header])
            width = max(
                (i + 1 for row in rows for i, v in enumerate(row) if cell_text(v)),
                default=0,
            )
            currency = None
            for field in ("price", "cost"):
                if field in mapping and currency is None:
                    column = mapping[field]
                    sources = [rows[header][column]]
                    for row in cells[header + 1 :]:
                        if column < len(row) and row[column].value is not None:
                            sources += [row[column].value, row[column].number_format]
                    found = Counter(filter(None, map(detect_currency, sources)))
                    currency = found.most_common(1)[0][0] if found else None

            previews.append(
                {
                    "name": sheet.title,
                    "header_row": header + 1,
                    "columns": [cell_text(v) for v in (rows[header] + [None] * width)[:width]],
                    "rows": [
                        [cell_text(v) for v in (row + [None] * width)[:width]]
                        for row in rows[header + 1 : header + 7]
                    ],
                    "mapping": mapping,
                    "currency": currency,
                }
            )
        if not previews:
            raise ValueError("El archivo no tiene datos.")
        return previews
    finally:
        workbook.close()


def _read_rows(content: bytes, options: ImportOptions) -> Iterator[tuple[int, dict[str, Any]]]:
    """Entrega cada fila con sus textos, importes, moneda y sección ya interpretados.

    Si un importe no se entiende, la fila trae solo «error».
    """
    if "name" not in options.mapping and "sku" not in options.mapping:
        raise ValueError("Indica qué columna tiene el nombre o el código del equipo.")

    workbook = open_workbook(content)
    section: str | None = None
    try:
        if options.sheet not in workbook.sheetnames:
            raise ValueError("La hoja elegida no está en el archivo.")
        rows = workbook[options.sheet].iter_rows(
            min_row=options.header_row + 1, max_col=MAX_COLUMNS
        )
        for number, cells in enumerate(rows, start=options.header_row + 1):
            if number - options.header_row > MAX_ROWS:
                raise ValueError(f"La hoja supera las {MAX_ROWS:,} filas. Divídela en partes.")

            # Una fila con un único texto («CABLES Y CONDUCTORES») agrupa las que siguen.
            filled = [cell.value for cell in cells if cell_text(cell.value)]
            if len(filled) == 1 and isinstance(filled[0], str):
                title = SECTION_PREFIX.sub("", cell_text(filled[0]))
                section = SECTION_COUNT.sub("", title)[: LIMITS["category"]] or None
                continue

            raw = {
                field: cells[column]
                for field, column in options.mapping.items()
                if column < len(cells)
            }
            values: dict[str, Any] = {
                field: cell_text(raw[field].value)[:limit]
                for field, limit in LIMITS.items()
                if field in raw and cell_text(raw[field].value)
            }
            if "sku" not in options.mapping and "name" in values:
                match = LEADING_CODE.match(values["name"])
                if match:
                    values["sku"], values["name"] = match.groups()
            if not values.get("name") and not values.get("sku"):
                continue
            if section and "category" not in options.mapping:
                values["category"] = section

            try:
                for field in ("cost", "price", "quantity"):
                    amount = parse_amount(raw[field].value) if field in raw else None
                    if amount is not None:
                        values[field] = amount

                # La moneda de cada celda manda sobre la elegida para toda la hoja.
                found = {
                    detect_currency(raw[field].value) or detect_currency(raw[field].number_format)
                    for field in ("cost", "price")
                    if field in values
                } - {None}
                if "currency" in raw and detect_currency(raw["currency"].value):
                    found = {detect_currency(raw["currency"].value)}
                if len(found) > 1:
                    raise ValueError("El costo y el precio están en monedas distintas")
                if "cost" in values or "price" in values:
                    values["currency"] = found.pop() if found else options.currency
            except ValueError as error:
                yield number, {"error": f"{error}."}
                continue
            yield number, values
    finally:
        workbook.close()


class _Catalog:
    """Índices en memoria para no consultar la base por cada fila."""

    def __init__(self, db: Session) -> None:
        self.by_sku: dict[str, Product] = {}
        self.by_client_code: dict[str, Product | None] = {}
        self.by_name: dict[tuple[str, str], Product] = {}
        for product in db.scalars(select(Product).order_by(Product.id)):
            self.add(product)

    def add(self, product: Product) -> None:
        if product.sku:
            self.by_sku[product.sku.lower()] = product
        else:
            self.by_name[(product.name.lower(), (product.brand or "").lower())] = product
        if product.client_code:
            # Un código de cliente repetido no identifica a un solo equipo.
            key = product.client_code.lower()
            self.by_client_code[key] = None if key in self.by_client_code else product

    def find(self, values: dict[str, Any]) -> Product | None:
        if values.get("sku"):
            return self.by_sku.get(values["sku"].lower())
        return self.by_name.get((values["name"].lower(), values.get("brand", "").lower()))

    def find_for_order(self, values: dict[str, Any]) -> Product | None:
        product = self.find(values) if values.get("sku") or values.get("name") else None
        for code in (values.get("sku"), values.get("client_code")):
            if product is None and code:
                product = self.by_client_code.get(code.lower())
        return product


def apply_markup(values: dict[str, Any], options: ImportOptions) -> None:
    """Calcula el precio de venta desde el costo si el Excel no trae precio."""
    if "price" not in values and "cost" in values and options.markup_percent is not None:
        values["price"] = with_markup(values["cost"], options.markup_percent)


def import_products(db: Session, content: bytes, options: ImportOptions) -> dict[str, Any]:
    catalog = _Catalog(db)
    result = {"created": 0, "updated": 0, "unchanged": 0, "without_price": 0}
    issues: list[dict[str, Any]] = []
    seen: dict[int, tuple[int, dict[str, Any]]] = {}

    for number, values in _read_rows(content, options):
        if "error" in values:
            issues.append({"row": number, "message": values["error"]})
            continue
        values.pop("quantity", None)
        if options.brand:
            values.setdefault("brand", options.brand)
        apply_markup(values, options)

        product = catalog.find(values)
        if product is not None and id(product) in seen:
            first_row, first = seen[id(product)]
            if any(first.get(k) != values.get(k) for k in ("price", "cost", "currency")):
                issues.append(
                    {
                        "row": number,
                        "message": f"{product.sku or product.name} repite la fila {first_row} "
                        "con otro precio. Se conserva la primera.",
                    }
                )
            else:
                result["unchanged"] += 1
            continue

        if product is None:
            if not values.get("name"):
                issues.append(
                    {"row": number, "message": f"El código {values['sku']} es nuevo y no tiene nombre."}
                )
                continue
            product = Product(
                **{"unit": "und", "currency": options.currency, "price": Decimal(0), **values}
            )
            db.add(product)
            catalog.add(product)
            result["created"] += 1
        else:
            currency = values.get("currency", product.currency)
            if currency != product.currency and (
                ("price" not in values and product.price)
                or ("cost" not in values and product.cost is not None)
            ):
                issues.append(
                    {
                        "row": number,
                        "message": f"{product.sku or product.name} está en {product.currency} y el "
                        f"Excel en {currency}. Incluye precio y costo para cambiar la moneda.",
                    }
                )
                continue
            changes = {k: v for k, v in values.items() if getattr(product, k) != v}
            for field, value in changes.items():
                setattr(product, field, value)
            result["updated" if changes else "unchanged"] += 1
        result["without_price"] += not product.price
        seen[id(product)] = (number, values)

    if options.dry_run:
        db.rollback()
    else:
        db.commit()
    return {
        **result,
        "skipped": len(issues),
        "issues": issues[:200],
        "dry_run": options.dry_run,
    }


def read_order(db: Session, content: bytes, options: ImportOptions) -> dict[str, Any]:
    catalog = _Catalog(db)
    pricing = Pricing(db, options.customer_id)
    lines: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []

    for number, values in _read_rows(content, options):
        if "error" in values:
            issues.append({"row": number, "message": values["error"]})
            continue
        quantity = values.get("quantity", Decimal(1)).quantize(Decimal("0.01"), ROUND_HALF_UP)
        if quantity <= 0:
            issues.append({"row": number, "message": "La cantidad es cero."})
            continue

        product = catalog.find_for_order(values)
        # Un recargo escrito a mano vale para todo el pedido; si no, el configurado.
        markup = options.markup_percent
        if markup is None:
            markup = pricing.markup(product.category if product else None)

        price, currency, source = Decimal(0), options.currency, "none"
        if values.get("price"):
            price, currency, source = values["price"], values["currency"], "excel"
        elif "cost" in values and markup is not None:
            price, currency, source = (
                with_markup(values["cost"], markup),
                values["currency"],
                "excel",
            )
        elif "cost" not in values and product is not None:
            currency = product.currency
            if options.markup_percent is not None and product.cost is not None:
                price = with_markup(product.cost, options.markup_percent)
            else:
                price = pricing.price(product)
            source = "catalog" if price else "none"
        lines.append(
            {
                "row": number,
                "product_id": product.id if product else None,
                "sku": values.get("sku") or (product.sku if product else None),
                "name": values.get("name") or (product.name if product else values["sku"]),
                "unit": values.get("unit") or (product.unit if product else "und"),
                "quantity": quantity,
                "unit_price": price,
                "unit_cost": values.get("cost"),
                "cost_currency": values["currency"] if "cost" in values else None,
                "currency": currency,
                "price_source": source,
            }
        )
    if len(lines) > MAX_ORDER_LINES:
        raise ValueError(f"El pedido supera las {MAX_ORDER_LINES} partidas. Divídelo en partes.")
    return {"lines": lines, "issues": issues}
