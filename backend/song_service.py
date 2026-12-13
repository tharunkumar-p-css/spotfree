import hmac
import os
import uuid
from pathlib import Path
from typing import Optional
from urllib.parse import quote, urlparse

import config
import models

ALLOWED_EXTENSIONS = (".mp3", ".wav", ".flac", ".m4a", ".ogg", ".webm", ".opus")

MEDIA_TYPES = {
    "mp3": "audio/mpeg",
    "webm": "audio/webm",
    "m4a": "audio/mp4",
    "ogg": "audio/ogg",
    "opus": "audio/opus",
    "wav": "audio/wav",
    "flac": "audio/flac",
}


def is_valid_http_url(value: str) -> bool:
    parsed = urlparse(value.strip())
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


def infer_title(source_name: str, explicit_title: Optional[str] = None) -> str:
    if explicit_title and explicit_title.strip():
        return explicit_title.strip()
    clean_name = Path(source_name.split("?")[0]).name
    stem = clean_name.rsplit(".", 1)[0] if "." in clean_name else clean_name
    return stem.replace("_", " ").replace("-", " ").strip().title() or "Untitled Track"


def infer_artist(source_name: str, song_title: str, explicit_artist: Optional[str] = None) -> str:
    if explicit_artist and explicit_artist.strip():
        return explicit_artist.strip()
    combined = f"{source_name} {song_title}".lower()
    if "ilaiyaraaja" in combined or "ilayaraja" in combined:
        return "Ilaiyaraaja"
    if "anirudh" in combined:
        return "Anirudh Ravichander"
    if "yuvan" in combined:
        return "Yuvan Shankar Raja"
    if "ashu" in combined:
        return "Ashu"
    return "Unknown Artist"


def resolve_external_url(song: models.Song) -> Optional[str]:
    if getattr(song, "audio_url", None):
        raw = song.audio_url.strip()
        if is_valid_http_url(raw):
            return raw
    if config.AUDIO_BASE_URL and song.file_path:
        clean_path = song.file_path.lstrip("/")
        return f"{config.AUDIO_BASE_URL}/{quote(clean_path, safe='/')}"
    return None


def resolve_local_file(song: models.Song) -> Optional[Path]:
    if not song.file_path:
        return None
    for candidate in (config.MUSIC_DIR / song.file_path, config.STORAGE_DIR / song.file_path):
        if candidate.is_file():
            return candidate
    return None


def serialize_song(song: models.Song) -> dict:
    return {
        "id": song.id,
        "title": song.title,
        "artist": song.artist,
        "file_path": song.file_path,
        "duration": song.duration,
        "audio_url": resolve_external_url(song),
    }


def media_type_for(file_path: str) -> str:
    ext = file_path.rsplit(".", 1)[-1].lower() if "." in file_path else "mp3"
    return MEDIA_TYPES.get(ext, "audio/mpeg")


def check_admin_token(provided_token: Optional[str]) -> bool:
    if not config.ADMIN_TOKEN:
        return True
    if not provided_token:
        return False
    token = provided_token.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    return hmac.compare_digest(token, config.ADMIN_TOKEN)


def get_frontend_dist_dir() -> Optional[Path]:
    dist_dir = config.PROJECT_ROOT / "frontend" / "dist"
    if (dist_dir / "index.html").is_file():
        return dist_dir
    return None


def get_frontend_index() -> Optional[Path]:
    dist_dir = get_frontend_dist_dir()
    if dist_dir is not None:
        return dist_dir / "index.html"
    standalone = config.PROJECT_ROOT / "frontend" / "index.html"
    if standalone.is_file():
        return standalone
    return None


def create_external_song(db, title: str, artist: Optional[str], audio_url: str, file_path: Optional[str] = None) -> models.Song:
    clean_url = audio_url.strip()
    if not is_valid_http_url(clean_url):
        raise ValueError("Invalid external audio_url; must start with http:// or https://")
    song_title = infer_title(clean_url, title)
    song_artist = infer_artist(clean_url, song_title, artist)
    parsed_name = Path(urlparse(clean_url).path).name or f"{uuid.uuid4().hex}.mp3"
    stored_path = (file_path or "").strip() or f"ext_{uuid.uuid4().hex[:12]}_{parsed_name}"
    existing = db.query(models.Song).filter(models.Song.file_path == stored_path).first()
    if existing:
        stored_path = f"ext_{uuid.uuid4().hex[:12]}_{parsed_name}"
    new_song = models.Song(
        title=song_title,
        artist=song_artist,
        file_path=stored_path,
        audio_url=clean_url,
    )
    db.add(new_song)
    db.commit()
    db.refresh(new_song)
    return new_song


def bulk_apply_audio_urls(db, base_url: str = "", mappings: Optional[dict] = None, overwrite: bool = False) -> tuple[int, int]:
    """Assign external audio_url values in bulk without deleting or overwriting existing track rows."""
    clean_base = (base_url or "").strip().rstrip("/")
    mapping_dict = mappings or {}
    if not clean_base and not isinstance(mapping_dict, dict):
        raise ValueError("Provide base_url or mappings dict")
    if clean_base and not is_valid_http_url(clean_base):
        raise ValueError("Invalid base_url; must start with http:// or https://")

    songs = db.query(models.Song).all()
    updated = 0
    for song in songs:
        if song.file_path in mapping_dict:
            target_url = str(mapping_dict[song.file_path]).strip()
            if is_valid_http_url(target_url):
                song.audio_url = target_url
                updated += 1
        elif clean_base and (overwrite or not song.audio_url):
            song.audio_url = f"{clean_base}/{quote(song.file_path.lstrip('/'), safe='/')}"
            updated += 1
    db.commit()
    return updated, len(songs)


def save_local_upload(file_storage, db, title: Optional[str] = None, artist: Optional[str] = None) -> models.Song:
    filename = Path(file_storage.filename or "").name
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise ValueError("Invalid file type. Allowed: MP3, WAV, FLAC, M4A, OGG, WEBM, OPUS")
    os.makedirs(config.MUSIC_DIR, exist_ok=True)
    unique_filename = f"{uuid.uuid4()}_{filename}"
    dest = config.MUSIC_DIR / unique_filename
    file_storage.save(str(dest))
    song_title = infer_title(filename, title)
    song_artist = infer_artist(filename, song_title, artist)
    new_song = models.Song(
        title=song_title,
        artist=song_artist,
        file_path=unique_filename,
        audio_url=f"{config.AUDIO_BASE_URL}/{quote(unique_filename)}" if config.AUDIO_BASE_URL else None,
    )
    db.add(new_song)
    db.commit()
    db.refresh(new_song)
    return new_song


def bulk_apply_audio_urls(db, base_url: str = "", mappings: Optional[dict] = None, overwrite: bool = False) -> tuple[int, int]:
    """Assign external audio_url values in bulk without deleting or overwriting existing track rows."""
    clean_base = (base_url or "").strip().rstrip("/")
    mapping_dict = mappings or {}
    if not clean_base and not isinstance(mapping_dict, dict):
        raise ValueError("Provide base_url or mappings dict")
    if clean_base and not is_valid_http_url(clean_base):
        raise ValueError("Invalid base_url; must start with http:// or https://")

    songs = db.query(models.Song).all()
    updated = 0
    for song in songs:
        if song.file_path in mapping_dict:
            target_url = str(mapping_dict[song.file_path]).strip()
            if is_valid_http_url(target_url):
                song.audio_url = target_url
                updated += 1
        elif clean_base and (overwrite or not song.audio_url):
            song.audio_url = f"{clean_base}/{quote(song.file_path.lstrip('/'), safe='/')}"
            updated += 1
    db.commit()
    return updated, len(songs)
