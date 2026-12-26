from collections.abc import Callable, Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.database.session import SessionLocal
from app.main import app
from app.models.user import User

PASSWORD = "Password123"


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def login(client: TestClient) -> Iterator[Callable[[str], dict[str, str]]]:
    """Crea un usuario con el rol indicado y devuelve sus cabeceras de sesión."""
    created: list[int] = []

    def _login(role: str = "admin") -> dict[str, str]:
        with SessionLocal() as db:
            user = User(
                full_name=f"Prueba {role}",
                email=f"{role}_{uuid4().hex}@example.com",
                hashed_password=hash_password(PASSWORD),
                role=role,
                is_active=True,
            )
            db.add(user)
            db.commit()
            created.append(user.id)
            email = user.email

        response = client.post(
            "/auth/login", data={"username": email, "password": PASSWORD}
        )
        assert response.status_code == 200
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    yield _login

    with SessionLocal() as db:
        for user_id in created:
            user = db.get(User, user_id)
            if user:
                db.delete(user)
        db.commit()
