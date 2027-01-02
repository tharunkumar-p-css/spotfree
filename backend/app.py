import os
from urllib.parse import quote

from flask import Flask, Response, jsonify, redirect, request, send_file, send_from_directory
from flask_cors import CORS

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
from database import SessionLocal, ensure_schema

ensure_schema()

app = Flask(__name__)
CORS(
    app,
    resources={r"/api/*": {"origins": config.CORS_ORIGINS}},
    allow_headers=["Content-Type", "Authorization", "X-Admin-Token", "X-Special-Tokens", "X-Special-Hearts", "X-Museum-Token", "X-Puzzle-Token"],
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
)


def _extract_admin_token() -> str:
    return (
        request.headers.get("X-Admin-Token")
        or request.headers.get("Authorization")
        or request.form.get("admin_token")
        or ""
    )


def _require_admin():
    if not song_service.check_admin_token(_extract_admin_token()):
        return jsonify({"detail": "Unauthorized: invalid or missing admin token"}), 401
    return None


@app.get("/")
def read_root():
    index_file = song_service.get_frontend_index()
    if index_file is not None:
        resp = send_file(str(index_file))
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        resp.headers["Pragma"] = "no-cache"
        return resp
    return jsonify({"status": "success", "message": "SpotFree Flask API is running!"})


@app.get("/assets/<path:filename>")
def serve_assets(filename: str):
    dist_dir = song_service.get_frontend_dist_dir()
    if dist_dir is None:
        return jsonify({"detail": "Frontend assets not built"}), 404
    assets_dir = dist_dir / "assets"
    if not assets_dir.is_dir():
        return jsonify({"detail": "Assets directory not found"}), 404
    return send_from_directory(str(assets_dir), filename)


@app.get("/api/health")
def health_check():
    db = SessionLocal()
    try:
        count = db.query(models.Song).count()
    finally:
        db.close()
    return jsonify({
        "status": "ok",
        "backend": "flask",
        "songs_count": count,
        "storage_mode": "external" if config.AUDIO_BASE_URL else "local",
        "audio_base_url_configured": bool(config.AUDIO_BASE_URL),
        "allow_local_upload": config.ALLOW_LOCAL_UPLOAD,
        "admin_required": bool(config.ADMIN_TOKEN),
    })


@app.get("/api/admin/status")
def admin_status():
    return jsonify({
        "admin_required": bool(config.ADMIN_TOKEN),
        "authorized": song_service.check_admin_token(_extract_admin_token()),
        "allow_local_upload": config.ALLOW_LOCAL_UPLOAD,
        "audio_base_url_configured": bool(config.AUDIO_BASE_URL),
    })


@app.post("/api/admin/verify")
def admin_verify():
    payload = request.get_json(silent=True) or {}
    token = _extract_admin_token() or payload.get("token", "")
    if not song_service.check_admin_token(token):
        return jsonify({"authorized": False, "detail": "Invalid admin token"}), 401
    return jsonify({"authorized": True, "admin_required": bool(config.ADMIN_TOKEN)})


@app.get("/api/special/status")
def special_status():
    db = SessionLocal()
    try:
        payload = special_service.build_status_payload(
            db,
            request.headers.get("X-Special-Tokens"),
            request.cookies.get(special_service.SPECIAL_COOKIE_NAME),
        )
        return jsonify(payload)
    finally:
        db.close()


@app.post("/api/special/unlock")
def special_unlock():
    data = request.get_json(silent=True) or {}
    section = str(data.get("section") or "").strip().lower()
    password = str(data.get("password") or "")
    db = SessionLocal()
    try:
        status_code, body = special_service.attempt_unlock(
            db,
            section=section,
            password=password,
            raw_header=request.headers.get("X-Special-Tokens"),
            raw_cookie=request.cookies.get(special_service.SPECIAL_COOKIE_NAME),
        )
        merged_cookie = body.pop("merged_cookie", None)
        resp = jsonify(body)
        resp.status_code = status_code
        if status_code == 200 and merged_cookie:
            resp.set_cookie(
                special_service.SPECIAL_COOKIE_NAME,
                merged_cookie,
                httponly=True,
                samesite="Lax",
                max_age=60 * 60 * 24 * 45,
            )
        return resp
    finally:
        db.close()


@app.post("/api/special/lock")
def special_lock():
    data = request.get_json(silent=True) or {}
    section = str(data.get("section") or "").strip().lower()
    db = SessionLocal()
    try:
        status_code, body = special_service.lock_section(
            db,
            section=section,
            raw_header=request.headers.get("X-Special-Tokens"),
            raw_cookie=request.cookies.get(special_service.SPECIAL_COOKIE_NAME),
        )
        merged_cookie = body.pop("merged_cookie", "")
        resp = jsonify(body)
        resp.status_code = status_code
        if status_code == 200:
            if merged_cookie:
                resp.set_cookie(
                    special_service.SPECIAL_COOKIE_NAME,
                    merged_cookie,
                    httponly=True,
                    samesite="Lax",
                    max_age=60 * 60 * 24 * 45,
                )
            else:
                resp.delete_cookie(special_service.SPECIAL_COOKIE_NAME, path="/")
        return resp
    finally:
        db.close()


@app.get("/api/special/museum/state")
def museum_state():
    db = SessionLocal()
    try:
        payload = museum_service.build_museum_state(
            db,
            request.headers.get("X-Museum-Token"),
            request.cookies.get(museum_service.MUSEUM_COOKIE_NAME),
            request_host=request.headers.get("Host"),
        )
        return jsonify(payload)
    finally:
        db.close()


@app.post("/api/special/museum/stage")
def museum_stage():
    data = request.get_json(silent=True) or {}
    action = str(data.get("action") or "").strip()
    exhibit_id = data.get("exhibit_id")
    if exhibit_id is not None:
        try:
            exhibit_id = int(exhibit_id)
        except (TypeError, ValueError):
            return jsonify({"ok": False, "message": "Invalid exhibit_id"}), 400
    db = SessionLocal()
    try:
        status_code, body = museum_service.advance_stage(
            db,
            action=action,
            exhibit_id=exhibit_id,
            raw_header=request.headers.get("X-Museum-Token"),
            raw_cookie=request.cookies.get(museum_service.MUSEUM_COOKIE_NAME),
            request_host=request.headers.get("Host"),
        )
        resp = jsonify(body)
        resp.status_code = status_code
        if status_code == 200:
            if action == "reset":
                resp.delete_cookie(museum_service.MUSEUM_COOKIE_NAME, path="/")
            elif body.get("token"):
                resp.set_cookie(
                    museum_service.MUSEUM_COOKIE_NAME,
                    body["token"],
                    httponly=True,
                    samesite="Lax",
                    max_age=60 * 60 * 24 * 90,
                )
        return resp
    finally:
        db.close()


@app.post("/api/special/museum/riddle")
def museum_riddle():
    data = request.get_json(silent=True) or {}
    answer = str(data.get("answer") or "")
    db = SessionLocal()
    try:
        status_code, body = museum_service.check_riddle_answer(
            db,
            answer=answer,
            raw_header=request.headers.get("X-Museum-Token"),
            raw_cookie=request.cookies.get(museum_service.MUSEUM_COOKIE_NAME),
            request_host=request.headers.get("Host"),
        )
        resp = jsonify(body)
        resp.status_code = status_code
        if status_code == 200 and body.get("token"):
            resp.set_cookie(
                museum_service.MUSEUM_COOKIE_NAME,
                body["token"],
                httponly=True,
                samesite="Lax",
                max_age=60 * 60 * 24 * 90,
            )
        return resp
    finally:
        db.close()


@app.get("/api/special/museum/artworks/<path:filename>")
def museum_artwork_file(filename: str):
    db = SessionLocal()
    try:
        status_code, file_path = museum_service.resolve_museum_image(
            db,
            filename=filename,
            raw_header=request.headers.get("X-Museum-Token"),
            raw_cookie=request.cookies.get(museum_service.MUSEUM_COOKIE_NAME),
            raw_query=request.args.get("mt"),
            request_host=request.headers.get("Host"),
        )
        if status_code == 403:
            return jsonify({"detail": "Secret museum artwork is still locked."}), 403
        if status_code == 404 or file_path is None:
            return jsonify({"detail": "Artwork not found."}), 404
        return send_file(str(file_path), mimetype="image/jpeg")
    finally:
        db.close()


@app.put("/api/special/museum/config")
def update_museum_cfg():
    if not museum_service.is_museum_visible(request.headers.get("Host")):
        return jsonify({"detail": "Not found"}), 404
    auth_error = _require_admin()
    if auth_error:
        return auth_error
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        cfg = museum_service.update_museum_config(db, data)
        return jsonify({"message": "Museum configuration updated", "config": cfg})
    finally:
        db.close()


@app.put("/api/special/museum/artworks/<int:artwork_id>")
def update_museum_art(artwork_id: int):
    if not museum_service.is_museum_visible(request.headers.get("Host")):
        return jsonify({"detail": "Not found"}), 404
    auth_error = _require_admin()
    if auth_error:
        return auth_error
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        updated = museum_service.update_artwork(db, artwork_id, data)
        if not updated:
            return jsonify({"detail": "Artwork not found"}), 404
        return jsonify({"message": "Artwork updated", "artwork": updated})
    finally:
        db.close()


@app.get("/api/special/hearts/status")
def special_hearts_status():
    db = SessionLocal()
    try:
        payload = special_service.build_hearts_status_payload(
            db,
            request.headers.get("X-Special-Hearts"),
            request.cookies.get(special_service.HEARTS_COOKIE_NAME),
        )
        return jsonify(payload)
    finally:
        db.close()


@app.post("/api/special/hearts/unlock")
def special_hearts_unlock():
    data = request.get_json(silent=True) or {}
    try:
        heart_id = int(data.get("heart_id"))
    except (TypeError, ValueError):
        return jsonify({"unlocked": False, "message": "Invalid heart_id"}), 400

    db = SessionLocal()
    try:
        status_code, body = special_service.unlock_hidden_heart(
            db,
            heart_id=heart_id,
            raw_header=request.headers.get("X-Special-Hearts"),
            raw_cookie=request.cookies.get(special_service.HEARTS_COOKIE_NAME),
        )
        merged_cookie = body.pop("merged_cookie", None)
        resp = jsonify(body)
        resp.status_code = status_code
        if status_code == 200 and merged_cookie:
            resp.set_cookie(
                special_service.HEARTS_COOKIE_NAME,
                merged_cookie,
                httponly=True,
                samesite="Lax",
                max_age=60 * 60 * 24 * 90,
            )
        return resp
    finally:
        db.close()


@app.post("/api/special/puzzle/complete")
def special_puzzle_complete():
    db = SessionLocal()
    try:
        tok = special_service.sign_puzzle_token(db)
        resp = jsonify({
            "unlocked": True,
            "token": tok,
            "external_url": config.SPECIAL_VIDEO_URL or None,
        })
        resp.set_cookie(
            special_service.PUZZLE_COOKIE_NAME,
            tok,
            httponly=True,
            samesite="Lax",
            max_age=60 * 60 * 24 * 30,
        )
        return resp
    finally:
        db.close()


@app.post("/api/special/puzzle/reset")
def special_puzzle_reset():
    resp = jsonify({"ok": True})
    resp.delete_cookie(special_service.PUZZLE_COOKIE_NAME, path="/")
    return resp


@app.get("/api/special/video")
def special_video_stream():
    db = SessionLocal()
    try:
        allowed = special_service.verify_puzzle_token(
            db,
            request.headers.get("X-Puzzle-Token"),
            request.cookies.get(special_service.PUZZLE_COOKIE_NAME),
            request.args.get("pt"),
        )
        if not allowed:
            return jsonify({"detail": "Complete the heart puzzle first to unlock your special video."}), 403
        if config.SPECIAL_VIDEO_URL:
            return redirect(config.SPECIAL_VIDEO_URL, code=302)
        video_path = special_service.resolve_special_video_file()
        if video_path is None:
            return jsonify({"detail": "Special video file not found."}), 404
        return send_file(str(video_path), mimetype="video/mp4", conditional=True)
    finally:
        db.close()


@app.get("/api/special/finale/<path:filename>")
def special_finale_image(filename: str):
    db = SessionLocal()
    try:
        allowed = special_service.verify_puzzle_token(
            db,
            request.headers.get("X-Puzzle-Token"),
            request.cookies.get(special_service.PUZZLE_COOKIE_NAME),
            request.args.get("pt"),
        )
        if not allowed:
            return jsonify({"detail": "Complete the heart puzzle first to unlock the ending scene."}), 403
        img_path = special_service.resolve_finale_image_file(filename)
        if img_path is None:
            return jsonify({"detail": "Finale scene not found."}), 404
        return send_file(str(img_path), mimetype="image/png", conditional=True)
    finally:
        db.close()


def _puzzle_or_admin_allowed(db) -> bool:
    if special_service.verify_puzzle_token(
        db,
        request.headers.get("X-Puzzle-Token"),
        request.cookies.get(special_service.PUZZLE_COOKIE_NAME),
        request.args.get("pt"),
    ):
        return True
    if config.ADMIN_TOKEN and song_service.check_admin_token(_extract_admin_token()):
        return True
    return False


@app.get("/api/special/final-hearts")
def get_final_hearts():
    db = SessionLocal()
    try:
        if not _puzzle_or_admin_allowed(db):
            return jsonify({"detail": "Complete the heart puzzle first."}), 403
        return jsonify(special_service.get_final_hearts_data(db))
    finally:
        db.close()


@app.post("/api/special/final-hearts/permission")
def save_final_heart_perm():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        if not _puzzle_or_admin_allowed(db):
            return jsonify({"detail": "Complete the heart puzzle first."}), 403
        updated = special_service.save_final_heart_permission(
            db,
            choice=data.get("choice"),
            custom_answer=str(data.get("custom_answer") or ""),
        )
        return jsonify({"ok": True, "data": updated})
    finally:
        db.close()


@app.post("/api/special/final-hearts/message")
def post_final_heart_msg():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        if not _puzzle_or_admin_allowed(db):
            return jsonify({"detail": "Complete the heart puzzle first."}), 403
        code, body = special_service.add_final_heart_message(db, str(data.get("text") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/final-hearts/draft")
def post_final_heart_draft():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        if not _puzzle_or_admin_allowed(db):
            return jsonify({"detail": "Complete the heart puzzle first."}), 403
        updated = special_service.save_final_heart_draft(db, str(data.get("text") or ""))
        return jsonify({"ok": True, "data": updated})
    finally:
        db.close()


@app.route("/api/special/final-hearts/message/<msg_id>", methods=["PUT", "PATCH"])
def update_final_heart_msg(msg_id: str):
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        if not _puzzle_or_admin_allowed(db):
            return jsonify({"detail": "Complete the heart puzzle first."}), 403
        code, body = special_service.update_final_heart_message(db, msg_id, str(data.get("text") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.delete("/api/special/final-hearts/message/<msg_id>")
def remove_final_heart_msg(msg_id: str):
    db = SessionLocal()
    try:
        if not _puzzle_or_admin_allowed(db):
            return jsonify({"detail": "Complete the heart puzzle first."}), 403
        code, body = special_service.delete_final_heart_message(db, msg_id)
        return jsonify(body), code
    finally:
        db.close()


@app.get("/api/special/treasure/gate")
def treasure_gate_status():
    db = SessionLocal()
    try:
        unlocked = treasure_service.verify_gate_token(
            db,
            request.headers.get("X-LNW-Token"),
            request.cookies.get(treasure_service.GATE_COOKIE_NAME),
        )
        return jsonify({"unlocked": unlocked})
    finally:
        db.close()


@app.post("/api/special/treasure/unlock")
def treasure_gate_unlock():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = treasure_service.unlock_gate(db, str(data.get("name") or ""))
        resp = jsonify(body)
        resp.status_code = code
        if code == 200 and body.get("token"):
            resp.set_cookie(
                treasure_service.GATE_COOKIE_NAME,
                body["token"],
                httponly=True,
                samesite="Lax",
                max_age=60 * 60 * 24 * 90,
            )
        return resp
    finally:
        db.close()


@app.post("/api/special/treasure/lock")
def treasure_gate_lock():
    resp = jsonify({"ok": True})
    resp.delete_cookie(treasure_service.GATE_COOKIE_NAME, path="/")
    return resp


@app.get("/api/special/treasure/state")
def treasure_state():
    db = SessionLocal()
    try:
        return jsonify(treasure_service.build_public_state(db))
    finally:
        db.close()


@app.get("/api/special/treasure/media/<filename>")
def treasure_media_file(filename: str):
    media_path = treasure_service.resolve_treasure_media_file(filename)
    if media_path is None:
        return jsonify({"detail": "Treasure media not found."}), 404
    return send_file(str(media_path), mimetype="image/jpeg", conditional=True, max_age=3600)


@app.post("/api/special/treasure/start")
def treasure_start():
    db = SessionLocal()
    try:
        return jsonify({"ok": True, "state": treasure_service.start_adventure(db)})
    finally:
        db.close()


@app.post("/api/special/treasure/answer")
def treasure_answer():
    data = request.get_json(silent=True) or {}
    try:
        loc_id = int(data.get("location_id"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "detail": "Invalid location_id"}), 400
    db = SessionLocal()
    try:
        code, body = treasure_service.submit_answer(db, loc_id, str(data.get("answer") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/treasure/discover")
def treasure_discover():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = treasure_service.record_cloud_discovery(
            db,
            item_key=data.get("item_key"),
            unlock=bool(data.get("unlock", False)),
        )
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/treasure/chest")
def treasure_chest():
    db = SessionLocal()
    try:
        code, body = treasure_service.open_final_chest(db)
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/treasure/heart")
def treasure_heart_save():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = treasure_service.save_special_heart(
            db,
            heart=str(data.get("heart") or "").strip(),
            reply=data.get("reply"),
            words=data.get("words"),
            confirmed_positive=data.get("confirmed_positive"),
            is_draft=bool(data.get("is_draft", False)),
        )
        return jsonify(body), code
    finally:
        db.close()


@app.get("/api/special/midnight/state")
def midnight_state():
    db = SessionLocal()
    try:
        return jsonify(midnight_room_service.build_public_state(db))
    finally:
        db.close()


@app.get("/api/special/midnight/media/<filename>")
def midnight_media_file(filename: str):
    media_path = midnight_room_service.resolve_media_file(filename)
    if media_path is None:
        return jsonify({"detail": "Midnight room media not found."}), 404
    return send_file(str(media_path), mimetype="image/jpeg", conditional=True, max_age=3600)


@app.post("/api/special/midnight/explore")
def midnight_explore():
    data = request.get_json(silent=True) or {}
    song_id = data.get("song_id")
    if song_id is not None:
        try:
            song_id = int(song_id)
        except (TypeError, ValueError):
            song_id = None
    db = SessionLocal()
    try:
        code, body = midnight_room_service.mark_explored(db, str(data.get("object_id") or ""), song_id=song_id)
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/midnight/window")
def midnight_window_save():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = midnight_room_service.save_window_drawing(db, str(data.get("drawing") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/midnight/window/note")
def midnight_window_note_add():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = midnight_room_service.add_window_note(db, str(data.get("text") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.route("/api/special/midnight/window/note/<note_id>", methods=["PUT", "PATCH"])
def midnight_window_note_update(note_id: str):
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = midnight_room_service.update_window_note(db, note_id, str(data.get("text") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.delete("/api/special/midnight/window/note/<note_id>")
def midnight_window_note_delete(note_id: str):
    db = SessionLocal()
    try:
        code, body = midnight_room_service.delete_window_note(db, note_id)
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/midnight/diary")
def midnight_diary_save():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = midnight_room_service.save_diary_entry(
            db,
            text=str(data.get("text") or ""),
            is_draft=bool(data.get("is_draft", False)),
        )
        return jsonify(body), code
    finally:
        db.close()


@app.get("/api/special/catch-hearts/state")
def catch_hearts_state():
    db = SessionLocal()
    try:
        return jsonify(catch_hearts_service.build_public_state(db))
    finally:
        db.close()


@app.post("/api/special/catch-hearts/catch")
def catch_hearts_catch():
    data = request.get_json(silent=True) or {}
    elapsed = data.get("elapsed_sec")
    try:
        elapsed_val = float(elapsed) if elapsed is not None else None
    except (TypeError, ValueError):
        elapsed_val = None
    db = SessionLocal()
    try:
        code, body = catch_hearts_service.record_catch(
            db,
            heart_uid=str(data.get("heart_uid") or ""),
            elapsed_sec=elapsed_val,
        )
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/catch-hearts/lose-one")
def catch_hearts_lose_one():
    db = SessionLocal()
    try:
        code, body = catch_hearts_service.lose_one_heart(db)
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/catch-hearts/restart")
def catch_hearts_restart():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = catch_hearts_service.restart_round(db, confirm=bool(data.get("confirm", False)))
        return jsonify(body), code
    finally:
        db.close()


@app.get("/api/special/memory-match/state")
def memory_match_state():
    db = SessionLocal()
    try:
        return jsonify(memory_match_service.build_public_state(db))
    finally:
        db.close()


@app.post("/api/special/memory-match/complete")
def memory_match_complete():
    data = request.get_json(silent=True) or {}
    try:
        moves = int(data.get("moves"))
        time_sec = int(data.get("time_sec"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "detail": "Invalid moves or time_sec."}), 400
    db = SessionLocal()
    try:
        code, body = memory_match_service.record_completion(
            db,
            difficulty=str(data.get("difficulty") or ""),
            moves=moves,
            time_sec=time_sec,
        )
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/memory-match/comment")
def memory_match_comment():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = memory_match_service.save_comment(
            db,
            difficulty=str(data.get("difficulty") or ""),
            text=str(data.get("text") or ""),
        )
        return jsonify(body), code
    finally:
        db.close()


@app.get("/api/special/time-capsule/state")
def time_capsule_state():
    db = SessionLocal()
    try:
        return jsonify(time_capsule_service.build_public_state(db))
    finally:
        db.close()


@app.post("/api/special/time-capsule/discover")
def time_capsule_discover():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = time_capsule_service.record_discovery(db, str(data.get("target") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.post("/api/special/time-capsule/reply")
def time_capsule_reply():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        code, body = time_capsule_service.save_reply(db, str(data.get("text") or ""))
        return jsonify(body), code
    finally:
        db.close()


@app.get("/api/special/time-capsule/media/<filename>")
def time_capsule_media(filename: str):
    path = time_capsule_service.resolve_media_file(filename)
    if not path:
        return jsonify({"detail": "Media not found"}), 404
    return send_file(str(path), mimetype="image/jpeg", conditional=True)


@app.get("/api/special/time-capsule/admin/replies")
def time_capsule_admin_replies():
    db = SessionLocal()
    try:
        code, body = time_capsule_service.get_admin_payload(db, _extract_admin_token())
        return jsonify(body), code
    finally:
        db.close()


@app.get("/admin/time-capsule")
def time_capsule_admin_page():
    return Response(time_capsule_service.ADMIN_DASHBOARD_HTML, mimetype="text/html")


@app.get("/api/songs")
def get_songs():
    query_text = (request.args.get("q") or "").strip().lower()
    db = SessionLocal()
    try:
        unlocked_special, _ = special_service.unlocked_sections_for_request(
            db,
            request.headers.get("X-Special-Tokens"),
            request.cookies.get(special_service.SPECIAL_COOKIE_NAME),
        )
        songs = db.query(models.Song).order_by(models.Song.id.asc()).all()
        songs = [
            s for s in songs
            if (sec := special_service.song_special_section(s)) is None or sec in unlocked_special
        ]
        if query_text:
            songs = [
                s for s in songs
                if query_text in (s.title or "").lower() or query_text in (s.artist or "").lower()
            ]
        return jsonify([song_service.serialize_song(s) for s in songs])
    finally:
        db.close()


@app.get("/api/songs/<int:song_id>/stream")
def stream_song(song_id: int):
    db = SessionLocal()
    try:
        song = db.query(models.Song).filter(models.Song.id == song_id).first()
        if not song:
            return jsonify({"detail": "Song not found"}), 404

        special_sec = special_service.song_special_section(song)
        if special_sec is not None:
            unlocked_special, _ = special_service.unlocked_sections_for_request(
                db,
                request.headers.get("X-Special-Tokens"),
                request.cookies.get(special_service.SPECIAL_COOKIE_NAME),
                request.args.get("st"),
            )
            if special_sec not in unlocked_special:
                return jsonify({"detail": "This Birthday Surprise song is still locked."}), 403

        external_url = song_service.resolve_external_url(song)
        if external_url:
            return redirect(external_url, code=302)

        local_file = song_service.resolve_local_file(song)
        if local_file is not None:
            return send_file(
                str(local_file),
                mimetype=song_service.media_type_for(song.file_path),
                conditional=True,
            )

        return jsonify({
            "detail": "Audio file not found on disk and no external audio_url / AUDIO_BASE_URL is configured."
        }), 404
    finally:
        db.close()


@app.post("/api/songs/upload")
def upload_song():
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    db = SessionLocal()
    try:
        if request.is_json:
            data = request.get_json(silent=True) or {}
            audio_url = (data.get("audio_url") or "").strip()
            if not audio_url:
                return jsonify({"detail": "audio_url is required for JSON upload"}), 400
            song = song_service.create_external_song(
                db,
                title=data.get("title") or "",
                artist=data.get("artist"),
                audio_url=audio_url,
                file_path=data.get("file_path"),
            )
            return jsonify({
                "message": "External song added successfully",
                "song_id": song.id,
                "song": song_service.serialize_song(song),
            }), 201

        audio_url = (request.form.get("audio_url") or "").strip()
        title = request.form.get("title")
        artist = request.form.get("artist")

        if audio_url:
            song = song_service.create_external_song(
                db,
                title=title or "",
                artist=artist,
                audio_url=audio_url,
                file_path=request.form.get("file_path"),
            )
            return jsonify({
                "message": "External song added successfully",
                "song_id": song.id,
                "song": song_service.serialize_song(song),
            }), 201

        if not config.ALLOW_LOCAL_UPLOAD:
            return jsonify({
                "detail": "Direct file uploads are disabled on this host to save disk space. Provide a permanent external audio_url instead."
            }), 400

        uploaded_file = request.files.get("file")
        if uploaded_file is None or not uploaded_file.filename:
            return jsonify({"detail": "No file or audio_url provided"}), 400

        song = song_service.save_local_upload(uploaded_file, db, title=title, artist=artist)
        return jsonify({
            "message": "Song uploaded successfully",
            "song_id": song.id,
            "song": song_service.serialize_song(song),
        }), 201
    except ValueError as exc:
        return jsonify({"detail": str(exc)}), 400
    finally:
        db.close()


@app.route("/api/songs/<int:song_id>", methods=["PUT", "PATCH"])
def update_song(song_id: int):
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        song = db.query(models.Song).filter(models.Song.id == song_id).first()
        if not song:
            return jsonify({"detail": "Song not found"}), 404

        if "title" in data and isinstance(data["title"], str) and data["title"].strip():
            song.title = data["title"].strip()
        if "artist" in data and isinstance(data["artist"], str) and data["artist"].strip():
            song.artist = data["artist"].strip()
        if "audio_url" in data:
            raw_url = (data["audio_url"] or "").strip()
            if raw_url and not song_service.is_valid_http_url(raw_url):
                return jsonify({"detail": "Invalid audio_url; must start with http:// or https://"}), 400
            song.audio_url = raw_url or None

        db.commit()
        db.refresh(song)
        return jsonify({"message": "Song updated successfully", "song": song_service.serialize_song(song)})
    finally:
        db.close()


@app.delete("/api/songs/<int:song_id>")
def delete_song(song_id: int):
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    db = SessionLocal()
    try:
        song = db.query(models.Song).filter(models.Song.id == song_id).first()
        if not song:
            return jsonify({"detail": "Song not found"}), 404

        local_file = song_service.resolve_local_file(song)
        if local_file is not None:
            try:
                os.remove(local_file)
            except OSError as exc:
                print(f"Error removing file {local_file}: {exc}")

        db.delete(song)
        db.commit()
        return jsonify({"message": "Song deleted successfully", "id": song_id})
    finally:
        db.close()


@app.post("/api/admin/bulk-audio-urls")
def bulk_update_audio_urls():
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        updated, total = song_service.bulk_apply_audio_urls(
            db,
            base_url=data.get("base_url") or "",
            mappings=data.get("mappings"),
            overwrite=bool(data.get("overwrite", False)),
        )
        return jsonify({"message": "Bulk audio URLs updated", "updated": updated, "total": total})
    except ValueError as exc:
        return jsonify({"detail": str(exc)}), 400
    finally:
        db.close()


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    app.run(host="127.0.0.1", port=port, debug=False)
