import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env")
except ImportError:
    pass

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

DB_PATH = Path(os.getenv("DB_PATH", str(BASE_DIR / "musicapp.db")))
DATABASE_URL = os.getenv("DATABASE_URL") or f"sqlite:///{DB_PATH.as_posix()}"

STORAGE_DIR = Path(os.getenv("STORAGE_DIR", str(PROJECT_ROOT / "storage")))
MUSIC_DIR = Path(os.getenv("MUSIC_DIR", str(STORAGE_DIR / "music")))
SPECIAL_VIDEO_DIR = Path(os.getenv("SPECIAL_VIDEO_DIR", str(STORAGE_DIR / "special")))
SPECIAL_VIDEO_FILENAME = os.getenv("SPECIAL_VIDEO_FILENAME", "dudu_bubu_new_year.mp4").strip()
SPECIAL_VIDEO_URL = os.getenv("SPECIAL_VIDEO_URL", "").strip()

AUDIO_BASE_URL = os.getenv("AUDIO_BASE_URL", "").strip().rstrip("/")
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "").strip()
ALLOW_LOCAL_UPLOAD = os.getenv("ALLOW_LOCAL_UPLOAD", "true").strip().lower() in ("1", "true", "yes")

DEFAULT_CORS_ORIGINS = [
    "https://spotfree.pythonanywhere.com",
    "http://spotfree.pythonanywhere.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:5000",
    "http://127.0.0.1:5000",
]

_raw_cors = os.getenv("CORS_ORIGINS", "").strip()
if _raw_cors == "*":
    CORS_ORIGINS = "*"
elif _raw_cors:
    CORS_ORIGINS = [origin.strip().rstrip("/") for origin in _raw_cors.split(",") if origin.strip()]
else:
    CORS_ORIGINS = DEFAULT_CORS_ORIGINS
