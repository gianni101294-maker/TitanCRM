from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    BUSINESS_TIMEZONE: str = "America/Lima"
    # Direcciones web desde las que se abre el CRM, separadas por comas.
    CORS_ORIGINS: str = ""
    # Muestra la documentación técnica de la API en /docs. Solo para desarrollo.
    ENABLE_DOCS: bool = False

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()