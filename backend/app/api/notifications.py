from datetime import timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.security import get_current_user
from app.models.notification import Notification
from app.models.user import User
from app.services.private_files import PRIVATE_HEADERS

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
def recent_notifications(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned = Notification.user_id == user.id
    rows = db.scalars(select(Notification).where(owned).order_by(Notification.id.desc()).limit(30)).all()
    unread = db.scalar(select(func.count()).select_from(Notification).where(owned, Notification.is_read.is_not(True)))
    response.headers.update(PRIVATE_HEADERS)
    return {"unread_count": unread, "items": [
        {
            "id": row.id, "kind": row.kind, "target_id": row.target_id, "title": row.title,
            "message": row.message, "is_read": bool(row.is_read),
            "created_at": row.created_at.replace(tzinfo=timezone.utc) if row.created_at else None,
        }
        for row in rows
    ]}


@router.put("/read-all", status_code=204)
def mark_all_read(
    through_id: Annotated[int, Query(gt=0, le=2147483647)],
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    db.execute(update(Notification).where(
        Notification.user_id == user.id, Notification.id <= through_id, Notification.is_read.is_not(True),
    ).values(is_read=True))
    db.commit()
    return Response(status_code=204, headers=PRIVATE_HEADERS)


@router.put("/{notification_id}/read", status_code=204)
def mark_read(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    result = db.execute(update(Notification).where(
        Notification.user_id == user.id, Notification.id == notification_id,
    ).values(is_read=True))
    if result.rowcount != 1:
        raise HTTPException(404, "Notification not found")
    db.commit()
    return Response(status_code=204, headers=PRIVATE_HEADERS)
