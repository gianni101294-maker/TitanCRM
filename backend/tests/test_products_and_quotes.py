import json
from decimal import Decimal
from io import BytesIO
from uuid import uuid4

import pytest
from openpyxl import Workbook

from app.database.session import SessionLocal
from app.models.product import Product
from app.models.quote import Quote
from app.services.product_import_service import detect_currency, parse_amount

SOLES = '_-"S/"\\ * #,##0.00_-'
DOLLARS = "_-[$$-240A]\\ * #,##0.00_-"


@pytest.fixture(autouse=True)
def clean_catalog():
    yield
    with SessionLocal() as db:
        for quote in db.query(Quote).all():
            db.delete(quote)
        db.flush()
        db.query(Product).delete()
        db.commit()


def excel(*rows, formats=None):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Lista"
    for row in rows:
        sheet.append(row)
    for cell, number_format in (formats or {}).items():
        sheet[cell].number_format = number_format
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def upload(client, headers, path, content, options=None):
    return client.post(
        path,
        headers=headers,
        files={"file": ("lista.xlsx", content)},
        data={"options": json.dumps(options)} if options else None,
    )


def auto_options(client, headers, content, **changes):
    preview = upload(client, headers, "/products/import/preview", content)
    assert preview.status_code == 200, preview.text
    sheet = preview.json()[0]
    return {
        "sheet": sheet["name"],
        "header_row": sheet["header_row"],
        "mapping": sheet["mapping"],
        "currency": sheet["currency"] or "PEN",
        "dry_run": False,
        **changes,
    }


def new_product(client, headers, **changes):
    data = {"sku": f"MA{uuid4().int % 10**9}", "name": "Cable", "price": "10", "cost": "6", **changes}
    response = client.post("/products", headers=headers, json=data)
    assert response.status_code == 201, response.text
    return response.json()


def new_customer(client, headers):
    response = client.post(
        "/customers",
        headers=headers,
        json={
            "company_name": "Cliente SAC",
            "contact_name": "Ana",
            "email": f"q_{uuid4().hex}@example.com",
            "phone": "+51 999 888 777",
        },
    )
    return response.json()["id"]


def quote_data(customer_id, *items, **changes):
    return {
        "title": "Materiales",
        "customer_id": customer_id,
        "issue_date": "2026-12-25",
        "items": list(items),
        **changes,
    }


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("S/ 1,234.50", "1234.50"),
        ("US$ 1.234,50", "1234.50"),
        ("1,234", "1234"),
        ("12,5", "12.5"),
        (3.33995, "3.34"),
        (2.24818, "2.2482"),
        ("-", None),
        (None, None),
    ],
)
def test_parse_amount(value, expected):
    assert parse_amount(value) == (Decimal(expected) if expected else None)


def test_parse_amount_rejects_text():
    with pytest.raises(ValueError, match="no es un importe"):
        parse_amount("consultar")


def test_detect_currency():
    assert detect_currency(SOLES) == "PEN"
    assert detect_currency(DOLLARS) == "USD"
    assert detect_currency("[$-409]#,##0.00") is None


def test_import_price_list_and_update_prices(client, login):
    headers = login("supervisor")
    rows = [
        ["TIPO", "Material", "ODDO", "Texto breve de material", "p unit"],
        ["PROPIO", "451", "MA001", "PERNO", 0.90],
        ["PROPIO", "452", 452, "ARANDELA", 0.20],
        ["PROPIO", "451", "MA001", "PERNO", 5],
        ["PROPIO", "453", "MA003", "TUERCA", "consultar"],
    ]
    content = excel(*rows, formats={"E2": SOLES})
    options = auto_options(client, headers, content, markup_percent=0)
    assert options["mapping"] == {"category": 0, "client_code": 1, "sku": 2, "name": 3, "cost": 4}

    trial = upload(client, headers, "/products/import", content, {**options, "dry_run": True}).json()
    assert (trial["created"], trial["skipped"]) == (2, 2)
    assert client.get("/products", headers=headers).json()["total"] == 0

    upload(client, headers, "/products/import", content, options)
    page = client.get("/products", headers=headers, params={"search": "451"}).json()
    assert page["total"] == 1
    assert page["items"][0]["sku"] == "MA001"
    assert Decimal(page["items"][0]["price"]) == Decimal("0.90")

    prices = excel(["Codigo", "Precio"], ["MA001", 1.5], ["452", 0.20])
    result = upload(
        client, headers, "/products/import", prices, auto_options(client, headers, prices)
    ).json()
    assert (result["created"], result["updated"], result["unchanged"]) == (0, 1, 1)
    perno = client.get("/products", headers=headers, params={"search": "MA001"}).json()["items"][0]
    assert Decimal(perno["price"]) == Decimal("1.5")
    assert perno["name"] == "PERNO"


def test_import_cost_with_markup(client, login):
    headers = login("admin")
    content = excel(["Código", "Nombre", "Costo"], ["A1", "Sensor", 100])
    options = auto_options(client, headers, content, markup_percent=30, brand="ABB")
    upload(client, headers, "/products/import", content, options)
    item = client.get("/products", headers=headers, params={"brand": "ABB"}).json()["items"][0]
    assert Decimal(item["price"]) == 130
    assert client.get("/products/filters", headers=headers).json()["brands"] == ["ABB"]


def test_read_order_with_sections_codes_and_currencies(client, login):
    admin, sales = login("admin"), login("sales")
    known = new_product(client, admin, sku="ZZ0000001", name="SOGA", price="7")
    content = excel(
        [None, None, None, None, "sin igv", 999],
        ["item", "descripcion", "und", "cant", "p unit", "p total"],
        ["CATEGORÍA / PAQUETE: SOGAS (1 ÍTEMS)"],
        [1, "ZZ0000001 CUERDA 5/8", "mt", 60, None, 0],
        [2, "ZZ0000002 VISOR", "un", 2, 50, 100],
        [3, "ZZ0000003 CASCO", "un", 4, None, 0],
        formats={"E5": DOLLARS},
    )
    options = auto_options(client, sales, content, currency="PEN", markup_percent=20)
    assert options["header_row"] == 2
    lines = upload(client, sales, "/products/order-lines", content, options).json()["lines"]

    assert [(x["sku"], x["currency"], x["price_source"]) for x in lines] == [
        ("ZZ0000001", "PEN", "catalog"),
        ("ZZ0000002", "USD", "excel"),
        ("ZZ0000003", "PEN", "none"),
    ]
    assert lines[0]["product_id"] == known["id"]
    assert lines[0]["name"] == "CUERDA 5/8"
    assert Decimal(lines[0]["quantity"]) == 60
    # El costo de 50 con 20 % de recargo se vende a 60; el IGV va aparte.
    assert Decimal(lines[1]["unit_cost"]) == 50
    assert Decimal(lines[1]["unit_price"]) == 60
    assert lines[1]["cost_currency"] == "USD"


def test_order_cost_in_quote(client, login):
    admin, sales = login("admin"), login("sales")
    customer_id = new_customer(client, sales)
    product = new_product(client, admin, price="100", cost="60")
    line = {
        "product_id": product["id"],
        "name": "Cable",
        "quantity": "1",
        "unit_price": "100",
        "unit_cost": "80",
    }
    free = {"name": "Otro", "quantity": "1", "unit_price": "10", "unit_cost": "8"}

    def costs(headers):
        data = quote_data(customer_id, line, free)
        quote_id = client.post("/quotes", headers=headers, json=data).json()["id"]
        quote = client.get(f"/quotes/{quote_id}", headers=admin).json()
        assert Decimal(quote["total"]) == Decimal("129.80")
        return [Decimal(item["unit_cost"]) for item in quote["items"]]

    assert costs(admin) == [80, 8]
    assert costs(sales) == [60, 8]


def test_import_permissions_and_invalid_file(client, login):
    sales = login("sales")
    content = excel(["Codigo", "Nombre", "Precio"], ["A", "B", 1])
    options = auto_options(client, sales, content)
    assert upload(client, sales, "/products/import", content, options).status_code == 403
    assert upload(client, sales, "/products/import/preview", b"no es excel").status_code == 400
    assert client.post("/products", headers=sales, json={"name": "X", "price": 1}).status_code == 403
    assert client.get("/products").status_code == 401


def test_product_crud(client, login):
    headers = login("admin")
    product = new_product(client, headers)
    url = f"/products/{product['id']}"
    changed = client.put(url, headers=headers, json={"sku": product["sku"], "name": "Otro", "price": 0})
    assert changed.json()["name"] == "Otro"
    assert client.get("/products", headers=headers, params={"without_price": True}).json()["total"] == 1
    repeated = client.post(
        "/products", headers=headers, json={"sku": product["sku"].lower(), "name": "X", "price": 1}
    )
    assert repeated.status_code == 409
    assert client.delete(url, headers=headers).status_code == 204
    assert client.delete(url, headers=headers).status_code == 404


def test_quote_totals_margin_and_hidden_costs(client, login):
    admin, sales = login("admin"), login("sales")
    customer_id = new_customer(client, sales)
    product = new_product(client, admin, price="100", cost="60")
    assert client.get("/products", headers=sales).json()["items"][0]["cost"] is None

    line = {"product_id": product["id"], "name": "Cable", "quantity": "2", "unit_price": "90"}
    created = client.post(
        "/quotes", headers=sales, json=quote_data(customer_id, line, discount_percent="10")
    )
    assert created.status_code == 201, created.text
    quote = created.json()
    assert quote["number"].startswith("COT-")
    assert [Decimal(quote[k]) for k in ("subtotal", "discount", "tax", "total")] == [
        Decimal("180"),
        Decimal("18"),
        Decimal("29.16"),
        Decimal("191.16"),
    ]
    assert quote["margin"] is None and quote["items"][0]["unit_cost"] is None

    # Cambiar el catálogo no altera lo ya cotizado.
    client.put(f"/products/{product['id']}", headers=admin, json={"name": "Cable", "price": 500, "cost": 400})
    seen = client.get(f"/quotes/{quote['id']}", headers=admin).json()
    assert Decimal(seen["margin"]) == 42
    assert Decimal(seen["items"][0]["unit_price"]) == 90


def test_quote_edit_status_and_delete(client, login):
    admin, sales = login("admin"), login("sales")
    customer_id = new_customer(client, sales)
    free = {"name": "Mano de obra", "quantity": "1", "unit_price": "0"}
    quote = client.post("/quotes", headers=sales, json=quote_data(customer_id, free)).json()
    url = f"/quotes/{quote['id']}"

    def set_status(value):
        return client.patch(f"{url}/status", headers=sales, json={"status": value})

    assert set_status("sent").status_code == 400

    item = {**free, "id": quote["items"][0]["id"], "unit_price": "250.5"}
    saved = client.put(url, headers=sales, json=quote_data(customer_id, item, free | {"unit_price": "1"}))
    assert saved.status_code == 200
    assert saved.json()["items"][0]["id"] == item["id"]
    assert len(saved.json()["items"]) == 2

    assert set_status("sent").json()["status"] == "sent"
    assert client.put(url, headers=sales, json=quote_data(customer_id, item)).status_code == 400
    assert [q["id"] for q in client.get("/quotes?status=sent", headers=sales).json()] == [quote["id"]]

    assert client.delete(f"/customers/{customer_id}", headers=admin).status_code == 409
    assert client.delete(url, headers=sales).status_code == 403
    assert client.delete(url, headers=admin).status_code == 204
    assert client.get(url, headers=admin).status_code == 404


def test_quote_mixed_currency_needs_exchange_rate(client, login):
    admin = login("admin")
    customer_id = new_customer(client, admin)
    product = new_product(client, admin, currency="USD", price="10", cost="5")
    line = {"product_id": product["id"], "name": "Relé", "quantity": "1", "unit_price": "38"}
    assert client.post("/quotes", headers=admin, json=quote_data(customer_id, line)).status_code == 400
    quote = client.post(
        "/quotes", headers=admin, json=quote_data(customer_id, line, exchange_rate="3.8")
    ).json()
    assert Decimal(quote["items"][0]["unit_cost"]) == 19
    assert Decimal(quote["margin_percent"]) == 50


def test_company_settings(client, login):
    admin, sales = login("admin"), login("sales")
    before = client.get("/settings/company", headers=admin).json()
    data = {**before, "company_name": "Titan SAC", "exchange_rate": "3.75"}
    assert client.put("/settings/company", headers=sales, json=data).status_code == 403
    assert client.put("/settings/company", headers=admin, json=data).status_code == 200
    assert client.get("/settings/company", headers=sales).json()["company_name"] == "Titan SAC"
    client.put("/settings/company", headers=admin, json=before)


def test_reports_are_only_for_managers(client, login):
    assert client.get("/reports/closed-opportunities", headers=login("sales")).status_code == 403


def test_sales_cannot_send_below_minimum(client, login):
    admin, sales = login("admin"), login("sales")
    settings = client.get("/settings/company", headers=admin).json()
    strict = {**settings, "min_markup_percent": "10", "exchange_rate": "4"}
    assert client.put("/settings/company", headers=admin, json=strict).status_code == 200
    try:
        assert client.get("/settings/company", headers=sales).json()["min_markup_percent"] is None
        customer_id = new_customer(client, sales)
        product = new_product(client, admin, currency="USD", price="30", cost="25")
        line = {"product_id": product["id"], "name": "Visor", "quantity": "1"}

        def quote(price, **changes):
            data = quote_data(customer_id, {**line, "unit_price": price}, exchange_rate="1", **changes)
            return client.post("/quotes", headers=sales, json=data).json()

        def send(quote, headers, value="sent"):
            url = f"/quotes/{quote['id']}/status"
            return client.patch(url, headers=headers, json={"status": value}).status_code

        # Costo US$ 25 x 4 + 10 % = 110. Bajar el tipo de cambio no evita el límite.
        assert send(quote("110"), sales) == 200
        assert send(quote("110", discount_percent="1"), sales) == 400

        low = quote("109.99")
        assert low["items"][0]["below_minimum"] is True
        assert low["items"][0]["unit_cost"] is None
        assert send(low, sales) == 400
        assert send(low, sales, "accepted") == 400
        # Un supervisor la aprueba al enviarla; luego el vendedor puede cerrarla.
        assert send(low, login("supervisor")) == 200
        assert send(low, sales, "accepted") == 200
    finally:
        client.put("/settings/company", headers=admin, json=settings)
