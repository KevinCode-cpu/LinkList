import os
import re
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker

supabase_url = os.getenv("LINKLIST_DATABASE_URL")
DATABASE_URL = supabase_url or os.getenv("DATABASE_URL")
DATABASE_SCHEMA = os.getenv("LINKLIST_DATABASE_SCHEMA") if supabase_url else None
if not DATABASE_URL:
    if os.getenv("RENDER") == "true":
        raise RuntimeError("DATABASE_URL is required on Render")
    DATABASE_URL = "sqlite:///./linklist-dev.db"

if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

url = make_url(DATABASE_URL)
engine_options = {}
if supabase_url:
    if not DATABASE_SCHEMA or not re.fullmatch(r"linklist(?:_[a-z0-9_]{1,54})?", DATABASE_SCHEMA):
        raise RuntimeError("LINKLIST_DATABASE_SCHEMA must identify the private LinkList schema")
    if url.get_backend_name() != "postgresql" or not (url.host or "").endswith(".pooler.supabase.com") or url.port != 5432:
        raise RuntimeError("LINKLIST_DATABASE_URL must use the Supabase session pooler on port 5432")
    cert = Path(__file__).resolve().parents[2] / "certs" / "supabase-root-2021.crt"
    engine_options = {
        "pool_size": 3,
        "max_overflow": 2,
        "pool_timeout": 10,
        "connect_args": {"connect_timeout": 8, "sslmode": "verify-full", "sslrootcert": str(cert)},
    }

engine = create_engine(url, pool_pre_ping=True, **engine_options)

if DATABASE_SCHEMA:
    @event.listens_for(engine, "connect")
    def select_private_schema(connection, _record):
        previous = connection.autocommit
        connection.autocommit = True
        try:
            with connection.cursor() as cursor:
                cursor.execute(f'SET SESSION search_path TO "{DATABASE_SCHEMA}"')
                cursor.execute("SELECT current_schema()")
                if cursor.fetchone()[0] != DATABASE_SCHEMA:
                    raise RuntimeError("The private LinkList database schema is missing or inaccessible")
        finally:
            connection.autocommit = previous

SessionLocal = sessionmaker(autoflush=False, bind=engine)
Base = declarative_base()
