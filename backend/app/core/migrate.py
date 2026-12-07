from sqlalchemy import inspect, text

from app.core.database import Base, engine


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
