import os
import shutil
import uuid
from pathlib import Path
from typing import Optional
from urllib.parse import quote

from fastapi import Body, Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy.orm import Session

import config
import models
import song_service
from database import ensure_schema, get_db

ensure_schema()

app = FastAPI(title="SpotFree Music Streaming API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS if config.CORS_ORIGINS != "*" else ["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _require_admin(x_admin_token: Optional[str], authorization: Optional[str]):
    token = x_admin_token or authorization or ""
    if not song_service.check_admin_token(token):
        raise HTTPException(status_code=401, detail="Unauthorized: invalid or missing admin token")


@app.get("/")
def read_root():
    index_file = song_service.get_frontend_index()
    if index_file is not None:
        return FileResponse(index_file)
    return {"status": "success", "message": "SpotFree API is running with SQLite!"}


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "backend": "fastapi",
        "songs_count": db.query(models.Song).count(),
        "storage_mode": "external" if config.AUDIO_BASE_URL else "local",
        "audio_base_url_configured": bool(config.AUDIO_BASE_URL),
        "allow_local_upload": config.ALLOW_LOCAL_UPLOAD,
        "admin_required": bool(config.ADMIN_TOKEN),
    }


@app.get("/api/admin/status")
def admin_status(
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    token = x_admin_token or authorization or ""
    return {
        "admin_required": bool(config.ADMIN_TOKEN),
        "authorized": song_service.check_admin_token(token),
        "allow_local_upload": config.ALLOW_LOCAL_UPLOAD,
        "audio_base_url_configured": bool(config.AUDIO_BASE_URL),
    }


@app.post("/api/admin/verify")
def admin_verify(
    payload: Optional[dict] = Body(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    token = x_admin_token or authorization or (payload or {}).get("token", "")
    if not song_service.check_admin_token(token):
        raise HTTPException(status_code=401, detail="Invalid admin token")
    return {"authorized": True, "admin_required": bool(config.ADMIN_TOKEN)}


@app.post("/api/songs/upload")
async def upload_song(
    file: Optional[UploadFile] = File(default=None),
    title: Optional[str] = Form(default=None),
    artist: Optional[str] = Form(default=None),
    audio_url: Optional[str] = Form(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _require_admin(x_admin_token, authorization)

    if audio_url and audio_url.strip():
        try:
            new_song = song_service.create_external_song(db, title=title or "", artist=artist, audio_url=audio_url)
            return {
                "message": "External song added successfully",
                "song_id": new_song.id,
                "song": song_service.serialize_song(new_song),
            }
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    if not config.ALLOW_LOCAL_UPLOAD:
        raise HTTPException(
            status_code=400,
            detail="Direct file uploads are disabled on this host to save disk space. Provide a permanent external audio_url instead.",
        )

    if not file or not file.filename:
        raise HTTPException(status_code=400, detail="No file or audio_url provided")

    clean_name = Path(file.filename).name
    if not clean_name.lower().endswith(song_service.ALLOWED_EXTENSIONS):
        raise HTTPException(status_code=400, detail="Invalid file type")

    os.makedirs(config.MUSIC_DIR, exist_ok=True)
    unique_filename = f"{uuid.uuid4()}_{clean_name}"
    file_path = config.MUSIC_DIR / unique_filename

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    song_title = song_service.infer_title(clean_name, title)
    song_artist = song_service.infer_artist(clean_name, song_title, artist)
    new_song = models.Song(
        title=song_title,
        artist=song_artist,
        file_path=unique_filename,
        audio_url=f"{config.AUDIO_BASE_URL}/{quote(unique_filename)}" if config.AUDIO_BASE_URL else None,
    )
    db.add(new_song)
    db.commit()
    db.refresh(new_song)

    return {
        "message": "Song uploaded successfully",
        "song_id": new_song.id,
        "song": song_service.serialize_song(new_song),
    }


@app.get("/api/songs")
def get_songs(q: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    songs = db.query(models.Song).order_by(models.Song.id.asc()).all()
    if q and q.strip():
        needle = q.strip().lower()
        songs = [s for s in songs if needle in (s.title or "").lower() or needle in (s.artist or "").lower()]
    return [song_service.serialize_song(s) for s in songs]


@app.get("/api/songs/{song_id}/stream")
def stream_song(song_id: int, db: Session = Depends(get_db)):
    song = db.query(models.Song).filter(models.Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    external_url = song_service.resolve_external_url(song)
    if external_url:
        return RedirectResponse(url=external_url, status_code=302)

    local_file = song_service.resolve_local_file(song)
    if local_file is None:
        raise HTTPException(
            status_code=404,
            detail="Audio file not found on disk and no external audio_url / AUDIO_BASE_URL is configured.",
        )

    return FileResponse(local_file, media_type=song_service.media_type_for(song.file_path))


@app.put("/api/songs/{song_id}")
@app.patch("/api/songs/{song_id}")
def update_song(
    song_id: int,
    payload: dict = Body(...),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _require_admin(x_admin_token, authorization)
    song = db.query(models.Song).filter(models.Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    if "title" in payload and isinstance(payload["title"], str) and payload["title"].strip():
        song.title = payload["title"].strip()
    if "artist" in payload and isinstance(payload["artist"], str) and payload["artist"].strip():
        song.artist = payload["artist"].strip()
    if "audio_url" in payload:
        raw_url = (payload["audio_url"] or "").strip()
        if raw_url and not song_service.is_valid_http_url(raw_url):
            raise HTTPException(status_code=400, detail="Invalid audio_url; must start with http:// or https://")
        song.audio_url = raw_url or None

    db.commit()
    db.refresh(song)
    return {"message": "Song updated successfully", "song": song_service.serialize_song(song)}


@app.delete("/api/songs/{song_id}")
def delete_song(
    song_id: int,
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _require_admin(x_admin_token, authorization)
    song = db.query(models.Song).filter(models.Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    local_file = song_service.resolve_local_file(song)
    if local_file is not None:
        try:
            os.remove(local_file)
        except OSError as exc:
            print(f"Error removing file: {exc}")

    db.delete(song)
    db.commit()
    return {"message": "Song deleted successfully", "id": song_id}


@app.post("/api/admin/bulk-audio-urls")
def bulk_update_audio_urls(
    payload: dict = Body(...),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _require_admin(x_admin_token, authorization)

    try:
        updated, total = song_service.bulk_apply_audio_urls(
            db,
            base_url=payload.get("base_url") or "",
            mappings=payload.get("mappings"),
            overwrite=bool(payload.get("overwrite", False)),
        )
        return {"message": "Bulk audio URLs updated", "updated": updated, "total": total}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
