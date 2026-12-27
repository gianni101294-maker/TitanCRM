from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

import app.models
from app.api.routes.activities import router as activities_router
from app.api.routes.auth import router as auth_router
from app.api.routes.automations import router as automations_router
from app.api.routes.customers import router as customers_router
from app.api.routes.dashboard import (
    router as dashboard_router,
)
from app.api.routes.opportunities import (
    router as opportunities_router,
)
from app.api.routes.pipeline import (
    router as pipeline_router,
)
from app.api.routes.products import router as products_router
from app.api.routes.quotes import router as quotes_router
from app.api.routes.quotes import settings_router
from app.api.routes.reports import (
    router as reports_router,
)
from app.api.routes.users import router as users_router
from app.core.config import settings

app = FastAPI(
    title="CRM JFG SAC",
    version="2.0.0",
    docs_url="/docs" if settings.ENABLE_DOCS else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.ENABLE_DOCS else None,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://titancrm.onrender.com",
        *(
            origin.strip().rstrip("/")
            for origin in settings.CORS_ORIGINS.split(",")
            if origin.strip()
        ),
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)
app.include_router(automations_router)
app.include_router(users_router)
app.include_router(customers_router)
app.include_router(opportunities_router)
app.include_router(activities_router)
app.include_router(pipeline_router)
app.include_router(dashboard_router)
app.include_router(reports_router)
app.include_router(products_router)
app.include_router(quotes_router)
app.include_router(settings_router)


@app.get("/")
def root():
    return {
        "name": "TitanCRM API",
        "status": "running",
    }


@app.head("/")
def root_head():
    return Response(status_code=200)


@app.get("/health")
def health():
    return {
        "status": "ok",
    }


@app.head("/health")
def health_head():
    return Response(status_code=200)