import json
from pathlib import Path
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker, declarative_base

from config import BASE_DIR, DATABASE_URL, DB_PATH

connect_args = {"check_same_thread": False, "timeout": 30} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _configure_sqlite(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=DELETE;")
        cursor.execute("PRAGMA busy_timeout=30000;")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def _seed_if_empty():
    """Populate initial 248 songs from seed_songs.json only when the songs table is empty."""
    seed_file = Path(BASE_DIR) / "seed_songs.json"
    if not seed_file.is_file():
        return

    import models

    db = SessionLocal()
    try:
        if db.query(models.Song).count() > 0:
            return
        records = json.loads(seed_file.read_text(encoding="utf-8"))
        for item in records:
            db.add(
                models.Song(
                    id=item.get("id"),
                    title=item.get("title"),
                    artist=item.get("artist"),
                    file_path=item.get("file_path"),
                    duration=item.get("duration"),
                    audio_url=item.get("audio_url"),
                )
            )
        db.commit()
    finally:
        db.close()


def ensure_schema():
    """Create missing tables, safely add new columns, and seed an empty database."""
    import models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    if DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(songs)")).fetchall()}
            if "audio_url" not in cols:
                conn.execute(text("ALTER TABLE songs ADD COLUMN audio_url VARCHAR"))

    _seed_if_empty()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
