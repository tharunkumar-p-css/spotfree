import os
import shutil
import uuid
from pathlib import Path
from typing import Optional
from urllib.parse import quote

from fastapi import Body, Cookie, Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from sqlalchemy.orm import Session

import config
import catch_hearts_service
import memory_match_service
import models
import midnight_room_service
import museum_service
import song_service
import special_service
import time_capsule_service
import treasure_service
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
        return FileResponse(
            index_file,
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
            },
        )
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


@app.get("/api/special/status")
def special_status(
    x_special_tokens: Optional[str] = Header(default=None),
    spotfree_special_tokens: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    return special_service.build_status_payload(db, x_special_tokens, spotfree_special_tokens)


@app.post("/api/special/unlock")
def special_unlock(
    payload: dict = Body(...),
    x_special_tokens: Optional[str] = Header(default=None),
    spotfree_special_tokens: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    section = str(payload.get("section") or "").strip().lower()
    password = str(payload.get("password") or "")
    status_code, body = special_service.attempt_unlock(
        db,
        section=section,
        password=password,
        raw_header=x_special_tokens,
        raw_cookie=spotfree_special_tokens,
    )
    merged_cookie = body.pop("merged_cookie", None)
    resp = JSONResponse(status_code=status_code, content=body)
    if status_code == 200 and merged_cookie:
        resp.set_cookie(
            key=special_service.SPECIAL_COOKIE_NAME,
            value=merged_cookie,
            httponly=True,
            samesite="lax",
            max_age=60 * 60 * 24 * 45,
        )
    return resp


@app.post("/api/special/lock")
def special_lock(
    payload: dict = Body(...),
    x_special_tokens: Optional[str] = Header(default=None),
    spotfree_special_tokens: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    section = str(payload.get("section") or "").strip().lower()
    status_code, body = special_service.lock_section(
        db,
        section=section,
        raw_header=x_special_tokens,
        raw_cookie=spotfree_special_tokens,
    )
    merged_cookie = body.pop("merged_cookie", "")
    resp = JSONResponse(status_code=status_code, content=body)
    if status_code == 200:
        if merged_cookie:
            resp.set_cookie(
                key=special_service.SPECIAL_COOKIE_NAME,
                value=merged_cookie,
                httponly=True,
                samesite="lax",
                max_age=60 * 60 * 24 * 45,
            )
        else:
            resp.delete_cookie(key=special_service.SPECIAL_COOKIE_NAME, path="/")
    return resp


@app.get("/api/special/hearts/status")
def special_hearts_status(
    x_special_hearts: Optional[str] = Header(default=None),
    spotfree_special_hearts: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    return special_service.build_hearts_status_payload(db, x_special_hearts, spotfree_special_hearts)


@app.post("/api/special/hearts/unlock")
def special_hearts_unlock(
    payload: dict = Body(...),
    x_special_hearts: Optional[str] = Header(default=None),
    spotfree_special_hearts: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    try:
        heart_id = int(payload.get("heart_id"))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid heart_id")

    status_code, body = special_service.unlock_hidden_heart(
        db,
        heart_id=heart_id,
        raw_header=x_special_hearts,
        raw_cookie=spotfree_special_hearts,
    )
    merged_cookie = body.pop("merged_cookie", None)
    resp = JSONResponse(status_code=status_code, content=body)
    if status_code == 200 and merged_cookie:
        resp.set_cookie(
            key=special_service.HEARTS_COOKIE_NAME,
            value=merged_cookie,
            httponly=True,
            samesite="lax",
            max_age=60 * 60 * 24 * 90,
        )
    return resp


@app.get("/api/special/museum/state")
def museum_state(
    request: Request,
    x_museum_token: Optional[str] = Header(default=None),
    spotfree_museum_progress: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    return museum_service.build_museum_state(
        db, x_museum_token, spotfree_museum_progress, request_host=request.headers.get("host")
    )


@app.post("/api/special/museum/stage")
def museum_stage(
    request: Request,
    payload: dict = Body(...),
    x_museum_token: Optional[str] = Header(default=None),
    spotfree_museum_progress: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    action = str(payload.get("action") or "").strip()
    exhibit_id = payload.get("exhibit_id")
    if exhibit_id is not None:
        try:
            exhibit_id = int(exhibit_id)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Invalid exhibit_id")
    status_code, body = museum_service.advance_stage(
        db,
        action=action,
        exhibit_id=exhibit_id,
        raw_header=x_museum_token,
        raw_cookie=spotfree_museum_progress,
        request_host=request.headers.get("host"),
    )
    resp = JSONResponse(status_code=status_code, content=body)
    if status_code == 200:
        if action == "reset":
            resp.delete_cookie(key=museum_service.MUSEUM_COOKIE_NAME, path="/")
        elif body.get("token"):
            resp.set_cookie(
                key=museum_service.MUSEUM_COOKIE_NAME,
                value=body["token"],
                httponly=True,
                samesite="lax",
                max_age=60 * 60 * 24 * 90,
            )
    return resp


@app.post("/api/special/museum/riddle")
def museum_riddle(
    request: Request,
    payload: dict = Body(...),
    x_museum_token: Optional[str] = Header(default=None),
    spotfree_museum_progress: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    answer = str(payload.get("answer") or "")
    status_code, body = museum_service.check_riddle_answer(
        db,
        answer=answer,
        raw_header=x_museum_token,
        raw_cookie=spotfree_museum_progress,
        request_host=request.headers.get("host"),
    )
    resp = JSONResponse(status_code=status_code, content=body)
    if status_code == 200 and body.get("token"):
        resp.set_cookie(
            key=museum_service.MUSEUM_COOKIE_NAME,
            value=body["token"],
            httponly=True,
            samesite="lax",
            max_age=60 * 60 * 24 * 90,
        )
    return resp


@app.get("/api/special/museum/artworks/{filename}")
def museum_artwork_file(
    filename: str,
    request: Request,
    mt: Optional[str] = Query(default=None),
    x_museum_token: Optional[str] = Header(default=None),
    spotfree_museum_progress: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    status_code, file_path = museum_service.resolve_museum_image(
        db,
        filename=filename,
        raw_header=x_museum_token,
        raw_cookie=spotfree_museum_progress,
        raw_query=mt,
        request_host=request.headers.get("host"),
    )
    if status_code == 403:
        raise HTTPException(status_code=403, detail="Secret museum artwork is still locked.")
    if status_code == 404 or file_path is None:
        raise HTTPException(status_code=404, detail="Artwork not found.")
    return FileResponse(file_path, media_type="image/jpeg")


@app.put("/api/special/museum/config")
def update_museum_cfg(
    request: Request,
    payload: dict = Body(...),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not museum_service.is_museum_visible(request.headers.get("host")):
        raise HTTPException(status_code=404, detail="Not found")
    _require_admin(x_admin_token, authorization)
    cfg = museum_service.update_museum_config(db, payload)
    return {"message": "Museum configuration updated", "config": cfg}


@app.put("/api/special/museum/artworks/{artwork_id}")
def update_museum_art(
    artwork_id: int,
    request: Request,
    payload: dict = Body(...),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not museum_service.is_museum_visible(request.headers.get("host")):
        raise HTTPException(status_code=404, detail="Not found")
    _require_admin(x_admin_token, authorization)
    updated = museum_service.update_artwork(db, artwork_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Artwork not found")
    return {"message": "Artwork updated", "artwork": updated}


@app.post("/api/special/puzzle/complete")
def special_puzzle_complete(db: Session = Depends(get_db)):
    tok = special_service.sign_puzzle_token(db)
    resp = JSONResponse(
        status_code=200,
        content={
            "unlocked": True,
            "token": tok,
            "external_url": config.SPECIAL_VIDEO_URL or None,
        },
    )
    resp.set_cookie(
        key=special_service.PUZZLE_COOKIE_NAME,
        value=tok,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 30,
    )
    return resp


@app.post("/api/special/puzzle/reset")
def special_puzzle_reset():
    resp = JSONResponse(status_code=200, content={"ok": True})
    resp.delete_cookie(key=special_service.PUZZLE_COOKIE_NAME, path="/")
    return resp


@app.get("/api/special/video")
def special_video_stream(
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if not special_service.verify_puzzle_token(db, x_puzzle_token, spotfree_puzzle_token, pt):
        raise HTTPException(
            status_code=403,
            detail="Complete the heart puzzle first to unlock your special video.",
        )
    if config.SPECIAL_VIDEO_URL:
        return RedirectResponse(url=config.SPECIAL_VIDEO_URL, status_code=302)
    video_path = special_service.resolve_special_video_file()
    if video_path is None:
        raise HTTPException(status_code=404, detail="Special video file not found.")
    return FileResponse(video_path, media_type="video/mp4")


@app.get("/api/special/finale/{filename}")
def special_finale_image(
    filename: str,
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if not special_service.verify_puzzle_token(db, x_puzzle_token, spotfree_puzzle_token, pt):
        raise HTTPException(
            status_code=403,
            detail="Complete the heart puzzle first to unlock the ending scene.",
        )
    img_path = special_service.resolve_finale_image_file(filename)
    if img_path is None:
        raise HTTPException(status_code=404, detail="Finale scene not found.")
    return FileResponse(img_path, media_type="image/png")


def _puzzle_or_admin_allowed(
    db: Session,
    pt: Optional[str],
    x_puzzle_token: Optional[str],
    spotfree_puzzle_token: Optional[str],
    x_admin_token: Optional[str],
    authorization: Optional[str],
) -> bool:
    if special_service.verify_puzzle_token(db, x_puzzle_token, spotfree_puzzle_token, pt):
        return True
    tok = x_admin_token or authorization or ""
    if config.ADMIN_TOKEN and song_service.check_admin_token(tok):
        return True
    return False


@app.get("/api/special/final-hearts")
def get_final_hearts(
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not _puzzle_or_admin_allowed(db, pt, x_puzzle_token, spotfree_puzzle_token, x_admin_token, authorization):
        raise HTTPException(status_code=403, detail="Complete the heart puzzle first.")
    return special_service.get_final_hearts_data(db)


@app.post("/api/special/final-hearts/permission")
def save_final_heart_perm(
    payload: dict = Body(...),
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not _puzzle_or_admin_allowed(db, pt, x_puzzle_token, spotfree_puzzle_token, x_admin_token, authorization):
        raise HTTPException(status_code=403, detail="Complete the heart puzzle first.")
    updated = special_service.save_final_heart_permission(
        db,
        choice=payload.get("choice"),
        custom_answer=str(payload.get("custom_answer") or ""),
    )
    return {"ok": True, "data": updated}


@app.post("/api/special/final-hearts/message")
def post_final_heart_msg(
    payload: dict = Body(...),
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not _puzzle_or_admin_allowed(db, pt, x_puzzle_token, spotfree_puzzle_token, x_admin_token, authorization):
        raise HTTPException(status_code=403, detail="Complete the heart puzzle first.")
    code, body = special_service.add_final_heart_message(db, str(payload.get("text") or ""))
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/final-hearts/draft")
def post_final_heart_draft(
    payload: dict = Body(...),
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not _puzzle_or_admin_allowed(db, pt, x_puzzle_token, spotfree_puzzle_token, x_admin_token, authorization):
        raise HTTPException(status_code=403, detail="Complete the heart puzzle first.")
    updated = special_service.save_final_heart_draft(db, str(payload.get("text") or ""))
    return {"ok": True, "data": updated}


@app.put("/api/special/final-hearts/message/{msg_id}")
@app.patch("/api/special/final-hearts/message/{msg_id}")
def update_final_heart_msg(
    msg_id: str,
    payload: dict = Body(...),
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not _puzzle_or_admin_allowed(db, pt, x_puzzle_token, spotfree_puzzle_token, x_admin_token, authorization):
        raise HTTPException(status_code=403, detail="Complete the heart puzzle first.")
    code, body = special_service.update_final_heart_message(db, msg_id, str(payload.get("text") or ""))
    return JSONResponse(status_code=code, content=body)


@app.delete("/api/special/final-hearts/message/{msg_id}")
def remove_final_heart_msg(
    msg_id: str,
    pt: Optional[str] = Query(default=None),
    x_puzzle_token: Optional[str] = Header(default=None),
    spotfree_puzzle_token: Optional[str] = Cookie(default=None),
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not _puzzle_or_admin_allowed(db, pt, x_puzzle_token, spotfree_puzzle_token, x_admin_token, authorization):
        raise HTTPException(status_code=403, detail="Complete the heart puzzle first.")
    code, body = special_service.delete_final_heart_message(db, msg_id)
    return JSONResponse(status_code=code, content=body)


@app.get("/api/special/treasure/gate")
def treasure_gate_status(
    x_lnw_token: Optional[str] = Header(default=None),
    spotfree_lnw_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    unlocked = treasure_service.verify_gate_token(db, x_lnw_token, spotfree_lnw_token)
    return {"unlocked": unlocked}


@app.post("/api/special/treasure/unlock")
def treasure_gate_unlock(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = treasure_service.unlock_gate(db, str(payload.get("name") or ""))
    resp = JSONResponse(status_code=code, content=body)
    if code == 200 and body.get("token"):
        resp.set_cookie(
            key=treasure_service.GATE_COOKIE_NAME,
            value=body["token"],
            httponly=True,
            samesite="lax",
            max_age=60 * 60 * 24 * 90,
        )
    return resp


@app.post("/api/special/treasure/lock")
def treasure_gate_lock():
    resp = JSONResponse(status_code=200, content={"ok": True})
    resp.delete_cookie(key=treasure_service.GATE_COOKIE_NAME, path="/")
    return resp


@app.get("/api/special/treasure/state")
def treasure_state(db: Session = Depends(get_db)):
    return treasure_service.build_public_state(db)


@app.get("/api/special/treasure/media/{filename}")
def treasure_media_file(filename: str):
    media_path = treasure_service.resolve_treasure_media_file(filename)
    if media_path is None:
        raise HTTPException(status_code=404, detail="Treasure media not found.")
    return FileResponse(media_path, media_type="image/jpeg")


@app.post("/api/special/treasure/start")
def treasure_start(db: Session = Depends(get_db)):
    return {"ok": True, "state": treasure_service.start_adventure(db)}


@app.post("/api/special/treasure/answer")
def treasure_answer(payload: dict = Body(...), db: Session = Depends(get_db)):
    try:
        loc_id = int(payload.get("location_id"))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid location_id")
    code, body = treasure_service.submit_answer(db, loc_id, str(payload.get("answer") or ""))
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/treasure/discover")
def treasure_discover(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = treasure_service.record_cloud_discovery(
        db,
        item_key=payload.get("item_key"),
        unlock=bool(payload.get("unlock", False)),
    )
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/treasure/chest")
def treasure_chest(db: Session = Depends(get_db)):
    code, body = treasure_service.open_final_chest(db)
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/treasure/heart")
def treasure_heart_save(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = treasure_service.save_special_heart(
        db,
        heart=str(payload.get("heart") or "").strip(),
        reply=payload.get("reply"),
        words=payload.get("words"),
        confirmed_positive=payload.get("confirmed_positive"),
        is_draft=bool(payload.get("is_draft", False)),
    )
    return JSONResponse(status_code=code, content=body)


@app.get("/api/special/midnight/state")
def midnight_state(db: Session = Depends(get_db)):
    return midnight_room_service.build_public_state(db)


@app.get("/api/special/midnight/media/{filename}")
def midnight_media_file(filename: str):
    media_path = midnight_room_service.resolve_media_file(filename)
    if media_path is None:
        raise HTTPException(status_code=404, detail="Midnight room media not found.")
    return FileResponse(media_path, media_type="image/jpeg")


@app.post("/api/special/midnight/explore")
def midnight_explore(payload: dict = Body(...), db: Session = Depends(get_db)):
    song_id = payload.get("song_id")
    if song_id is not None:
        try:
            song_id = int(song_id)
        except (TypeError, ValueError):
            song_id = None
    code, body = midnight_room_service.mark_explored(db, str(payload.get("object_id") or ""), song_id=song_id)
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/midnight/window")
def midnight_window_save(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = midnight_room_service.save_window_drawing(db, str(payload.get("drawing") or ""))
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/midnight/window/note")
def midnight_window_note_add(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = midnight_room_service.add_window_note(db, str(payload.get("text") or ""))
    return JSONResponse(status_code=code, content=body)


@app.put("/api/special/midnight/window/note/{note_id}")
def midnight_window_note_update(note_id: str, payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = midnight_room_service.update_window_note(db, note_id, str(payload.get("text") or ""))
    return JSONResponse(status_code=code, content=body)


@app.delete("/api/special/midnight/window/note/{note_id}")
def midnight_window_note_delete(note_id: str, db: Session = Depends(get_db)):
    code, body = midnight_room_service.delete_window_note(db, note_id)
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/midnight/diary")
def midnight_diary_save(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = midnight_room_service.save_diary_entry(
        db,
        text=str(payload.get("text") or ""),
        is_draft=bool(payload.get("is_draft", False)),
    )
    return JSONResponse(status_code=code, content=body)


@app.get("/api/special/catch-hearts/state")
def catch_hearts_state(db: Session = Depends(get_db)):
    return catch_hearts_service.build_public_state(db)


@app.post("/api/special/catch-hearts/catch")
def catch_hearts_catch(payload: dict = Body(...), db: Session = Depends(get_db)):
    elapsed = payload.get("elapsed_sec")
    try:
        elapsed_val = float(elapsed) if elapsed is not None else None
    except (TypeError, ValueError):
        elapsed_val = None
    code, body = catch_hearts_service.record_catch(
        db,
        heart_uid=str(payload.get("heart_uid") or ""),
        elapsed_sec=elapsed_val,
    )
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/catch-hearts/lose-one")
def catch_hearts_lose_one(db: Session = Depends(get_db)):
    code, body = catch_hearts_service.lose_one_heart(db)
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/catch-hearts/restart")
def catch_hearts_restart(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = catch_hearts_service.restart_round(db, confirm=bool(payload.get("confirm", False)))
    return JSONResponse(status_code=code, content=body)


@app.get("/api/special/memory-match/state")
def memory_match_state(db: Session = Depends(get_db)):
    return memory_match_service.build_public_state(db)


@app.post("/api/special/memory-match/complete")
def memory_match_complete(payload: dict = Body(...), db: Session = Depends(get_db)):
    try:
        moves = int(payload.get("moves"))
        time_sec = int(payload.get("time_sec"))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid moves or time_sec.")
    code, body = memory_match_service.record_completion(
        db,
        difficulty=str(payload.get("difficulty") or ""),
        moves=moves,
        time_sec=time_sec,
    )
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/memory-match/comment")
def memory_match_comment(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = memory_match_service.save_comment(
        db,
        difficulty=str(payload.get("difficulty") or ""),
        text=str(payload.get("text") or ""),
    )
    return JSONResponse(status_code=code, content=body)


@app.get("/api/special/time-capsule/state")
def time_capsule_state(db: Session = Depends(get_db)):
    return time_capsule_service.build_public_state(db)


@app.post("/api/special/time-capsule/discover")
def time_capsule_discover(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = time_capsule_service.record_discovery(db, str(payload.get("target") or ""))
    return JSONResponse(status_code=code, content=body)


@app.post("/api/special/time-capsule/reply")
def time_capsule_reply(payload: dict = Body(...), db: Session = Depends(get_db)):
    code, body = time_capsule_service.save_reply(db, str(payload.get("text") or ""))
    return JSONResponse(status_code=code, content=body)


@app.get("/api/special/time-capsule/media/{filename}")
def time_capsule_media(filename: str):
    path = time_capsule_service.resolve_media_file(filename)
    if not path:
        raise HTTPException(status_code=404, detail="Media not found")
    return FileResponse(str(path), media_type="image/jpeg")


@app.get("/api/special/time-capsule/admin/replies")
def time_capsule_admin_replies(
    x_admin_token: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    token = x_admin_token or authorization or ""
    code, body = time_capsule_service.get_admin_payload(db, token)
    return JSONResponse(status_code=code, content=body)


@app.get("/admin/time-capsule", response_class=HTMLResponse)
def time_capsule_admin_page():
    return HTMLResponse(content=time_capsule_service.ADMIN_DASHBOARD_HTML)


@app.get("/api/songs")
def get_songs(
    q: Optional[str] = Query(default=None),
    x_special_tokens: Optional[str] = Header(default=None),
    spotfree_special_tokens: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    unlocked_special, _ = special_service.unlocked_sections_for_request(
        db, x_special_tokens, spotfree_special_tokens
    )
    songs = db.query(models.Song).order_by(models.Song.id.asc()).all()
    songs = [
        s for s in songs
        if (sec := special_service.song_special_section(s)) is None or sec in unlocked_special
    ]
    if q and q.strip():
        needle = q.strip().lower()
        songs = [s for s in songs if needle in (s.title or "").lower() or needle in (s.artist or "").lower()]
    return [song_service.serialize_song(s) for s in songs]


@app.get("/api/songs/{song_id}/stream")
def stream_song(
    song_id: int,
    st: Optional[str] = Query(default=None),
    x_special_tokens: Optional[str] = Header(default=None),
    spotfree_special_tokens: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    song = db.query(models.Song).filter(models.Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    special_sec = special_service.song_special_section(song)
    if special_sec is not None:
        unlocked_special, _ = special_service.unlocked_sections_for_request(
            db, x_special_tokens, spotfree_special_tokens, st
        )
        if special_sec not in unlocked_special:
            raise HTTPException(status_code=403, detail="This Birthday Surprise song is still locked.")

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
