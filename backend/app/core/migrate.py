from os import getenv

from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.database import Base, DATABASE_SCHEMA, engine
from app.scripts.seed_demo_providers import seed_demo_providers


def prepare_database():
    with engine.begin() as connection:
        if connection.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(1823068171)"))
        Base.metadata.create_all(bind=connection)
        verification_columns = {column["name"] for column in inspect(connection).get_columns("provider_verifications")}
        if "content_type" not in verification_columns:
            connection.execute(text("ALTER TABLE provider_verifications ADD COLUMN content_type VARCHAR(40)"))
        notification_columns = {column["name"] for column in inspect(connection).get_columns("notifications")}
        if "kind" not in notification_columns:
            connection.execute(text("ALTER TABLE notifications ADD COLUMN kind VARCHAR(40)"))
        if "target_id" not in notification_columns:
            connection.execute(text("ALTER TABLE notifications ADD COLUMN target_id INTEGER"))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_notifications_user_id_id ON notifications (user_id, id)"))
        saved_columns = {column["name"] for column in inspect(connection).get_columns("saved_providers")}
        if "example_provider_id" not in saved_columns:
            connection.execute(text("ALTER TABLE saved_providers ADD COLUMN example_provider_id INTEGER REFERENCES demo_providers(id)"))
        existing = {column["name"] for column in inspect(connection).get_columns("users")}
        for name in ("address", "locality", "district", "state", "pin_code"):
            if name not in existing:
                connection.execute(text(f"ALTER TABLE users ADD COLUMN {name} VARCHAR"))
        job_columns = {column["name"] for column in inspect(connection).get_columns("jobs")}
        for name in (
            "provider_id", "service_id", "payment_type", "booking_date", "booking_time",
            "address", "image_url", "estimated_price", "created_at",
        ):
            if name not in job_columns:
                column = Base.metadata.tables["jobs"].c[name]
                definition = column.type.compile(dialect=connection.dialect)
                foreign_key = next(iter(column.foreign_keys), None)
                reference = f" REFERENCES {foreign_key.column.table.name}({foreign_key.column.name})" if foreign_key else ""
                connection.execute(text(f"ALTER TABLE jobs ADD COLUMN {name} {definition}{reference}"))
        if DATABASE_SCHEMA:
            unprotected = connection.scalars(text("""
                SELECT relname FROM pg_catalog.pg_class
                WHERE relnamespace = current_schema()::regnamespace
                  AND relkind = 'r' AND NOT relrowsecurity
            """))
            for table in set(unprotected).intersection(Base.metadata.tables):
                connection.execute(text(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY'))
        if getenv("LINKLIST_SEED_DEMO") == "true":
            with Session(bind=connection) as db:
                seed_demo_providers(db)
                db.flush()
