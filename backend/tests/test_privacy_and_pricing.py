from decimal import Decimal
from uuid import uuid4

import pytest

from tests.test_products_and_quotes import (
    auto_options,
    clean_catalog,  # noqa: F401
    excel,
    new_customer,
    new_product,
    quote_data,
    upload,
)


def me(client, headers):
    return client.get("/auth/me", headers=headers).json()


@pytest.fixture
def pricing_rules(client, login):
    """Fija reglas de ganancia y las retira al terminar."""
    admin = login("admin")
    before = client.get("/settings/company", headers=admin).json()

    def apply(default=None, **categories):
        saved = client.put(
            "/settings/company", headers=admin, json={**before, "default_markup_percent": default}
        )
        assert saved.status_code == 200
        rules = [{"category": k, "markup_percent": v} for k, v in categories.items()]
        assert client.put("/settings/markups", headers=admin, json=rules).status_code == 200

    yield apply
    client.put("/settings/company", headers=admin, json=before)
    client.put("/settings/markups", headers=admin, json=[])


def test_change_own_password(client, login):
    headers = login("sales")
    email = me(client, headers)["email"]

    def change(current, new):
        data = {"current_password": current, "new_password": new}
        return client.post("/auth/change-password", headers=headers, json=data).status_code

    assert change("incorrecta", "ClaveNueva123") == 400
    assert change("Password123", "corta") == 422
    assert change("Password123", "ClaveNueva123") == 204

    def enter(password):
        return client.post("/auth/login", data={"username": email, "password": password})

    assert enter("Password123").status_code == 401
    assert enter("ClaveNueva123").status_code == 200


def test_sales_only_see_their_customers_and_everything_under_them(client, login):
    admin, ana, luis = login("admin"), login("sales"), login("sales")
    customer_id = new_customer(client, ana)
    opportunity = client.post(
        "/opportunities",
        headers=ana,
        json={"title": "Obra", "value": "100", "customer_id": customer_id},
    ).json()
    activity = client.post(
        "/activities",
        headers=ana,
        json={
            "title": "Llamar",
            "activity_type": "call",
            "scheduled_at": "2030-01-01T10:00:00Z",
            "customer_id": customer_id,
            "opportunity_id": opportunity["id"],
        },
    ).json()
    line = {"name": "Servicio", "quantity": "1", "unit_price": "10"}
    quote = client.post("/quotes", headers=ana, json=quote_data(customer_id, line)).json()

    def visible(headers):
        def ids(path):
            return {item["id"] for item in client.get(path, headers=headers).json()}

        stages = client.get("/pipeline", headers=headers).json()
        return (
            customer_id in ids("/customers"),
            opportunity["id"] in ids("/opportunities"),
            activity["id"] in ids("/activities"),
            activity["id"] in ids("/activities/upcoming"),
            quote["id"] in ids("/quotes"),
            opportunity["id"] in {o["id"] for stage in stages.values() for o in stage},
        )

    assert all(visible(ana)) and all(visible(admin))
    assert not any(visible(luis))

    for path in (
        f"/opportunities/{opportunity['id']}",
        f"/opportunities/{opportunity['id']}/events",
        f"/opportunities/customer/{customer_id}",
        f"/activities/{activity['id']}",
        f"/activities/customer/{customer_id}",
        f"/activities/opportunity/{opportunity['id']}",
        f"/quotes/{quote['id']}",
    ):
        assert client.get(path, headers=ana).status_code == 200, path
        assert client.get(path, headers=luis).status_code == 404, path

    # Tampoco puede cambiar lo ajeno ni crear algo sobre un cliente ajeno.
    other = new_customer(client, luis)
    attempts = [
        client.put(f"/customers/{customer_id}", headers=luis, json={"phone": "999999999"}),
        client.put(f"/opportunities/{opportunity['id']}", headers=luis, json={"title": "Mía"}),
        client.put(f"/activities/{activity['id']}", headers=luis, json={"title": "Mía"}),
        client.put(f"/quotes/{quote['id']}", headers=luis, json=quote_data(other, line)),
        client.patch(f"/quotes/{quote['id']}/status", headers=luis, json={"status": "sent"}),
        client.post("/quotes", headers=luis, json=quote_data(customer_id, line)),
        client.post(
            "/opportunities",
            headers=luis,
            json={"title": "Obra", "value": "1", "customer_id": customer_id},
        ),
        client.post(
            "/quotes/price", headers=luis, json={"customer_id": customer_id, "product_id": 1}
        ),
    ]
    assert [r.status_code for r in attempts] == [404] * len(attempts)

    # Al reasignar el cliente, todo lo suyo pasa al otro vendedor.
    moved = client.put(
        f"/customers/{customer_id}", headers=admin, json={"owner_id": me(client, luis)["id"]}
    )
    assert moved.json()["owner_name"] == "Prueba sales"
    assert all(visible(luis)) and not any(visible(ana))


def test_sales_cannot_set_owner_or_markup(client, login):
    admin, sales = login("admin"), login("sales")
    customer_id = new_customer(client, sales)
    client.put(f"/customers/{customer_id}", headers=admin, json={"markup_percent": "12"})
    edited = client.put(
        f"/customers/{customer_id}",
        headers=sales,
        json={"phone": "988777666", "owner_id": None, "markup_percent": "0"},
    ).json()
    assert edited["phone"] == "988777666"
    assert edited["markup_percent"] is None
    seen = next(c for c in client.get("/customers", headers=admin).json() if c["id"] == customer_id)
    assert Decimal(seen["markup_percent"]) == 12
    assert seen["owner_id"] == me(client, sales)["id"]

    assert client.get("/settings/markups", headers=sales).status_code == 403
    assert client.get("/users/options", headers=sales).status_code == 403
    assert client.get("/users/options", headers=login("supervisor")).status_code == 200
    bad = client.put(f"/customers/{customer_id}", headers=admin, json={"owner_id": 999999999})
    assert bad.status_code == 409


def test_markup_priority(client, login, pricing_rules):
    admin, sales = login("admin"), login("sales")
    customer_id = new_customer(client, sales)
    at_cost = new_product(client, admin, price="100", cost="100", category="Cables")
    manual = new_product(client, admin, price="180", cost="100", category="Otros")
    no_cost = new_product(client, admin, price="50", cost=None, category="Cables")

    def prices():
        return [
            Decimal(
                client.post(
                    "/quotes/price",
                    headers=sales,
                    json={"customer_id": customer_id, "product_id": product["id"]},
                ).json()["price"]
            )
            for product in (at_cost, manual, no_cost)
        ]

    assert prices() == [100, 180, 50]
    pricing_rules(default="10")
    assert prices() == [110, 180, 50]
    pricing_rules(default="10", cables="20")
    assert prices() == [120, 180, 50]
    client.put(f"/customers/{customer_id}", headers=admin, json={"markup_percent": "5"})
    assert prices() == [105, 105, 50]
    assert client.get("/settings/company", headers=sales).json()["default_markup_percent"] is None


def test_order_uses_configured_markup(client, login, pricing_rules):
    admin, sales = login("admin"), login("sales")
    new_product(client, admin, sku="ZZ1", price="100", cost="100", category="Cables")
    content = excel(
        ["Codigo", "Descripcion", "Cant", "p unit"],
        ["ZZ1", "CABLE", 1, None],
        ["ZZ1", "CABLE", 1, 200],
        ["ZZ9", "NUEVO", 1, 10],
    )

    def order(**changes):
        options = auto_options(client, sales, content, **changes)
        lines = upload(client, sales, "/products/order-lines", content, options).json()["lines"]
        return [Decimal(line["unit_price"]) for line in lines]

    assert order() == [100, 0, 0]
    pricing_rules(default="10", cables="20")
    assert order() == [120, 240, 11]
    assert order(markup_percent=50) == [150, 300, 15]

    customer_id = new_customer(client, sales)
    client.put(f"/customers/{customer_id}", headers=admin, json={"markup_percent": "30"})
    assert order(customer_id=customer_id) == [130, 260, 13]
    assert client.put(
        "/settings/markups",
        headers=admin,
        json=[{"category": c, "markup_percent": 1} for c in ("A", "a")],
    ).status_code == 400


def test_company_logo(client, login):
    admin, sales = login("admin"), login("sales")
    png = b"\x89PNG\r\n\x1a\n" + uuid4().bytes

    def put(headers, content):
        return client.put("/settings/logo", headers=headers, files={"file": ("l.png", content)})

    assert put(sales, png).status_code == 403
    assert put(admin, b"<svg onload=alert(1)>").status_code == 400
    assert put(admin, png + b"0" * (2 * 1024 * 1024)).status_code == 413
    assert put(admin, png).status_code == 204
    logo = client.get("/settings/logo", headers=sales)
    assert (logo.content, logo.headers["content-type"]) == (png, "image/png")
    assert client.delete("/settings/logo", headers=admin).status_code == 204
    assert client.get("/settings/logo", headers=sales).status_code == 204
