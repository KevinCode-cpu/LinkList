from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.notification import Notification


ACTIVITY = {
    "callback_received": ("New callback request", "A customer requested a callback. Review it in My Service Posts."),
    "callback_accepted": ("Callback accepted", "Open My Callback Requests to see the provider’s contact details."),
    "callback_declined": ("Callback declined", "The provider declined your callback request."),
    "verification_approved": ("ID verified", "Your identity verification was approved."),
    "verification_declined": ("ID verification declined", "Open My Service Posts to check your review status."),
    "service_published": ("Service approved and published", "Your service is now visible in the LinkList catalogue."),
    "service_declined": ("Service listing declined", "Open your submission for the review details."),
}


def record_notification(db: Session, user_id: int, kind: str, target_id: int | None = None, subject: str | None = None):
    title, message = ACTIVITY[kind]
    if subject:
        message = f"“{subject}” · {message}"
    db.add(Notification(user_id=user_id, kind=kind, target_id=target_id, title=title, message=message,
                        created_at=datetime.now(timezone.utc).replace(tzinfo=None)))
