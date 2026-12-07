import re
from os import getenv

from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = getenv("DATABASE_URL", "sqlite:///./linklist-dev.db")
DATABASE_SCHEMA = getenv("DATABASE_SCHEMA")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql://" + DATABASE_URL[len("postgres://"):]

if DATABASE_SCHEMA and not re.fullmatch(r"linklist(?:_[a-z0-9_]{1,54})?", DATABASE_SCHEMA):
    raise RuntimeError("DATABASE_SCHEMA must be a private LinkList schema")

url = make_url(DATABASE_URL)
pool_options = {}
if DATABASE_SCHEMA and url.get_backend_name() != "postgresql":
    raise RuntimeError("A private LinkList schema requires PostgreSQL")
if url.get_backend_name() == "postgresql":
    pool_options = {
        "pool_size": 3, "max_overflow": 2, "pool_timeout": 10,
        "connect_args": {"connect_timeout": 8},
    }
    if DATABASE_SCHEMA:
        sslmode = url.query.get("sslmode", "require")
        if sslmode not in {"require", "verify-ca", "verify-full"}:
            raise RuntimeError("The private LinkList database connection requires TLS")
        url = url.update_query_dict({"sslmode": sslmode})
engine = create_engine(url, pool_pre_ping=True, **pool_options)
if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def configure_sqlite(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA busy_timeout=5000")
elif DATABASE_SCHEMA:
    @event.listens_for(engine, "connect")
    def set_private_schema(connection, _record):
        original = connection.autocommit
        connection.autocommit = True
        try:
            with connection.cursor() as cursor:
                cursor.execute(f'SET SESSION search_path TO "{DATABASE_SCHEMA}"')
                cursor.execute("SELECT current_schema()")
                if cursor.fetchone()[0] != DATABASE_SCHEMA:
                    raise RuntimeError("The LinkList database schema is missing or inaccessible")
        finally:
            connection.autocommit = original

SessionLocal = sessionmaker(autoflush=False, bind=engine)
Base = declarative_base()
