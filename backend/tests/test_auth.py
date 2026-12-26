from uuid import uuid4


def new_user(**changes):
    return {
        "full_name": "Usuario de Prueba",
        "email": f"test_{uuid4().hex}@example.com",
        "password": "Password123",
        "role": "sales",
        **changes,
    }


def test_admin_creates_user_who_can_login(client, login):
    headers = login("admin")
    user = new_user()

    created = client.post("/users", headers=headers, json=user)
    assert created.status_code == 201
    data = created.json()
    assert data["email"] == user["email"]
    assert data["role"] == "sales"
    assert "password" not in data and "hashed_password" not in data

    session = client.post(
        "/auth/login",
        data={"username": user["email"], "password": user["password"]},
    )
    assert session.status_code == 200
    assert session.json()["token_type"] == "bearer"

    token = {"Authorization": f"Bearer {session.json()['access_token']}"}
    assert client.get("/auth/me", headers=token).json()["email"] == user["email"]


def test_user_management_requires_admin(client, login):
    assert client.post("/users", json=new_user()).status_code == 401
    for role in ("sales", "supervisor"):
        response = client.post("/users", headers=login(role), json=new_user())
        assert response.status_code == 403


def test_update_and_delete_user(client, login):
    headers = login("admin")
    user = new_user()
    user_id = client.post("/users", headers=headers, json=user).json()["id"]

    updated = client.put(
        f"/users/{user_id}",
        headers=headers,
        json={"role": "supervisor", "password": "OtraClave123"},
    )
    assert updated.status_code == 200
    assert updated.json()["role"] == "supervisor"
    assert any(u["id"] == user_id for u in client.get("/users", headers=headers).json())

    session = client.post(
        "/auth/login", data={"username": user["email"], "password": "OtraClave123"}
    )
    assert session.status_code == 200

    assert client.delete(f"/users/{user_id}", headers=headers).status_code == 204
    assert client.delete(f"/users/{user_id}", headers=headers).status_code == 404


def test_inactive_user_cannot_login(client, login):
    user = new_user(is_active=False)
    client.post("/users", headers=login("admin"), json=user)
    response = client.post(
        "/auth/login",
        data={"username": user["email"], "password": user["password"]},
    )
    assert response.status_code == 403


def test_login_with_incorrect_password(client, login):
    user = new_user()
    client.post("/users", headers=login("admin"), json=user)
    response = client.post(
        "/auth/login", data={"username": user["email"], "password": "Incorrecta123"}
    )
    assert response.status_code == 401


def test_register_duplicate_email(client, login):
    headers = login("admin")
    user = new_user()
    assert client.post("/users", headers=headers, json=user).status_code == 201
    assert client.post("/users", headers=headers, json=user).status_code == 409
