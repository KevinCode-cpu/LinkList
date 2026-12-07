from sqlalchemy import inspect, text

from app.core.database import Base, DATABASE_SCHEMA, engine


def prepare_database():
    with engine.begin() as connection:
        if connection.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(1823068171)"))
        Base.metadata.create_all(bind=connection)
        existing = {column["name"] for column in inspect(connection).get_columns("users")}
        # The SQLite database supplied with older prototypes predates these profile fields.
        for name in ("address", "locality", "district", "state", "pin_code"):
            if name not in existing:
                connection.execute(text(f"ALTER TABLE users ADD COLUMN {name} VARCHAR"))
        if connection.dialect.name == "postgresql" and DATABASE_SCHEMA:
            unprotected = connection.scalars(text("""
                SELECT relname FROM pg_catalog.pg_class
                WHERE relnamespace = current_schema()::regnamespace
                  AND relkind = 'r' AND NOT relrowsecurity
            """))
            for table in set(unprotected).intersection(Base.metadata.tables):
                connection.execute(text(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY'))
