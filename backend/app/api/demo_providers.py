from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.demo_provider import DemoProvider
from app.services.catalog import normalize_service_key

router = APIRouter(prefix="/demo-providers", tags=["Example Providers"])


def example_card(provider: DemoProvider) -> dict:
    return {**jsonable_encoder(provider, exclude={"whatsapp"}), "business_name": provider.display_name, "whatsapp": None}


@router.get("/detail/{provider_id}")
def get_example_provider(provider_id: int, db: Session = Depends(get_db)):
    provider = db.get(DemoProvider, provider_id)
    if provider is None:
        raise HTTPException(404, "Provider not found")
    return example_card(provider)


@router.get("/{category}")
def get_demo_providers(category: str, service_key: str | None = None, db: Session = Depends(get_db)):
    query = select(DemoProvider).where(DemoProvider.category == category)
    if service_key:
        query = query.where(DemoProvider.service_key == normalize_service_key(service_key))
    return [example_card(provider) for provider in db.scalars(query.order_by(DemoProvider.rating.desc()))]
