import os
from urllib.parse import quote

from flask import Flask, jsonify, redirect, request, send_file, send_from_directory
from flask_cors import CORS

import config
import models
import song_service
from database import SessionLocal, ensure_schema

ensure_schema()

app = Flask(__name__)
CORS(
    app,
    resources={r"/api/*": {"origins": config.CORS_ORIGINS}},
    allow_headers=["Content-Type", "Authorization", "X-Admin-Token"],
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
        return send_file(str(index_file))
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


@app.get("/api/songs")
def get_songs():
    query_text = (request.args.get("q") or "").strip().lower()
    db = SessionLocal()
    try:
        songs = db.query(models.Song).order_by(models.Song.id.asc()).all()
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
    base_url = (data.get("base_url") or "").strip().rstrip("/")
    mappings = data.get("mappings") or {}
    overwrite = bool(data.get("overwrite", False))

    if not base_url and not isinstance(mappings, dict):
        return jsonify({"detail": "Provide base_url or mappings dict"}), 400
    if base_url and not song_service.is_valid_http_url(base_url):
        return jsonify({"detail": "Invalid base_url; must start with http:// or https://"}), 400

    db = SessionLocal()
    try:
        songs = db.query(models.Song).all()
        updated = 0
        for song in songs:
            if song.file_path in mappings:
                target_url = str(mappings[song.file_path]).strip()
                if song_service.is_valid_http_url(target_url):
                    song.audio_url = target_url
                    updated += 1
            elif base_url and (overwrite or not song.audio_url):
                song.audio_url = f"{base_url}/{quote(song.file_path.lstrip('/'), safe='/')}"
                updated += 1
        db.commit()
        return jsonify({"message": "Bulk audio URLs updated", "updated": updated, "total": len(songs)})
    finally:
        db.close()


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    app.run(host="127.0.0.1", port=port, debug=False)
