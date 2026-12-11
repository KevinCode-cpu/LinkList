from sqlalchemy import func, select

from app.models.provider_profile import ProviderProfile
from app.models.user import User


def provider_contact_number():
    profile_contact = func.nullif(func.trim(ProviderProfile.whatsapp), "")
    whatsapp = select(profile_contact).where(
        ProviderProfile.user_id == User.id,
        profile_contact.is_not(None),
    ).order_by(ProviderProfile.id.desc()).limit(1).correlate(User).scalar_subquery()
    return func.coalesce(func.nullif(func.trim(User.phone), ""), whatsapp)
