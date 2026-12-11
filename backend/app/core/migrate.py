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
        existing = {column["name"] for column in inspect(connection).get_columns("users")}
        for name in ("address", "locality", "district", "state", "pin_code"):
            if name not in existing:
                connection.execute(text(f"ALTER TABLE users ADD COLUMN {name} VARCHAR"))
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
