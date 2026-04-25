from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


settings = get_settings()

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, future=True)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_schema_compatibility() -> None:
    """Small SQLite-safe compatibility layer for local app upgrades.

    The project intentionally avoids a heavy migration system for the local
    simulator, but adding nullable/default columns must not break existing DBs.
    """
    if not settings.database_url.startswith("sqlite"):
        return
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    if not table_names:
        return
    with engine.begin() as connection:
        if "trades" in table_names:
            columns = {column["name"] for column in inspector.get_columns("trades")}
            if "order_type" not in columns:
                connection.execute(text("ALTER TABLE trades ADD COLUMN order_type VARCHAR(16) NOT NULL DEFAULT 'MARKET'"))
            if "order_id" not in columns:
                connection.execute(text("ALTER TABLE trades ADD COLUMN order_id INTEGER"))

        user_scoped_tables = {
            "accounts": "INTEGER",
            "positions": "INTEGER",
            "trades": "INTEGER",
            "equity_snapshots": "INTEGER",
            "orders": "INTEGER",
        }
        for table_name, sql_type in user_scoped_tables.items():
            if table_name not in table_names:
                continue
            columns = {column["name"] for column in inspector.get_columns(table_name)}
            if "user_id" not in columns:
                connection.execute(text(f"ALTER TABLE {table_name} ADD COLUMN user_id {sql_type}"))
