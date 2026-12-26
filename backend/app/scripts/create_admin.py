import os

from dotenv import find_dotenv, load_dotenv
from sqlalchemy import select

from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.user import User

MIN_PASSWORD_LENGTH = 12


def create_admin() -> None:
    """Crea el primer administrador con ADMIN_EMAIL y ADMIN_PASSWORD del entorno."""
    load_dotenv(find_dotenv(usecwd=True))

    admin_email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "")

    if not admin_email or len(admin_password) < MIN_PASSWORD_LENGTH:
        raise SystemExit(
            "Define ADMIN_EMAIL y ADMIN_PASSWORD "
            f"(mínimo {MIN_PASSWORD_LENGTH} caracteres) antes de ejecutar este script."
        )

    db = SessionLocal()

    try:
        existing_admin = db.scalar(
            select(User).where(
                User.email == admin_email,
            ),
        )

        if existing_admin:
            print(
                "El administrador ya existe:",
                existing_admin.email,
            )
            return

        admin = User(
            full_name="Administrador TitanCRM",
            email=admin_email,
            hashed_password=hash_password(
                admin_password,
            ),
            role="admin",
            is_active=True,
        )

        db.add(admin)
        db.commit()
        db.refresh(admin)

        print("Administrador creado correctamente.")
        print(f"ID: {admin.id}")
        print(f"Correo: {admin.email}")
        print(f"Rol: {admin.role}")

    finally:
        db.close()


if __name__ == "__main__":
    create_admin()