from fastapi import APIRouter

from app.api.v1.routes import (
    assistant,
    auth,
    batches,
    deliveries,
    forecasts,
    health,
    imports,
    products,
    reports,
    sales,
    store,
    suppliers,
    team,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(products.router)
api_router.include_router(suppliers.router)
api_router.include_router(team.router)
api_router.include_router(store.router)
api_router.include_router(batches.router)
api_router.include_router(deliveries.router)
api_router.include_router(sales.router)
api_router.include_router(reports.router)
api_router.include_router(imports.router)
api_router.include_router(forecasts.router)
api_router.include_router(assistant.router)
