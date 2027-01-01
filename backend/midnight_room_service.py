import json
import os
import uuid
from pathlib import Path
from typing import Optional, Tuple

from sqlalchemy.orm import Session

import models
from special_service import get_ist_now

MIDNIGHT_META_KEY = "cozy_midnight_room_v1"
MIDNIGHT_MEDIA_DIR = Path(__file__).resolve().parent.parent / "storage" / "special" / "midnight"
MIDNIGHT_MEDIA_ALLOWLIST = {
    "room_wide.jpg",
    "rainy_window.jpg",
    "vinyl_player.jpg",
    "desk_lamp.jpg",
    "open_diary.jpg",
    "diary_sketch.jpg",
}

DEFAULT_SECRET_NOTE = "[INSERT MY SECRET LOVE NOTE HERE]"
VALID_OBJECTS = ("vinyl", "window", "diary")
MAX_DRAWING_LEN = 1_200_000  # safe upper bound for compressed PNG data URL
MAX_DIARY_LEN = 6000


DEFAULT_LOCKED = False


def is_locked(db: Session) -> bool:
    env_flag = os.getenv("YOUR_TURN_LOCKED")
    if env_flag is not None and env_flag.strip() != "":
        return env_flag.strip().lower() not in ("0", "false", "no", "off")
    state = _load_state(db)
    if "locked" in state and state["locked"] is not None:
        return bool(state["locked"])
    return DEFAULT_LOCKED


def _default_state() -> dict:
    return {
        "locked": None,
        "explored": [],
        "window_drawing": "",
        "window_updated_at": None,
        "window_notes": [],
        "diary_text": "",
        "diary_draft": "",
        "diary_updated_at": None,
        "last_song_id": None,
        "lamp_note": os.getenv("MIDNIGHT_SECRET_NOTE") or DEFAULT_SECRET_NOTE,
    }


def _load_state(db: Session) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == MIDNIGHT_META_KEY).first()
    state = _default_state()
    if row and row.value:
        try:
            saved = json.loads(row.value)
            if isinstance(saved, dict):
                if "locked" in saved and saved["locked"] is not None:
                    state["locked"] = bool(saved["locked"])
                state["explored"] = sorted({str(x) for x in saved.get("explored", []) if str(x) in VALID_OBJECTS})
                state["window_drawing"] = str(saved.get("window_drawing") or "")[:MAX_DRAWING_LEN]
                state["window_updated_at"] = saved.get("window_updated_at")
                raw_notes = saved.get("window_notes")
                if isinstance(raw_notes, list):
                    state["window_notes"] = [
                        {
                            "id": str(n.get("id") or uuid.uuid4().hex[:8]),
                            "text": str(n.get("text") or "")[:600],
                            "saved_at": n.get("saved_at"),
                        }
                        for n in raw_notes
                        if isinstance(n, dict) and str(n.get("text") or "").strip()
                    ][:60]
                state["diary_text"] = str(saved.get("diary_text") or "")[:MAX_DIARY_LEN]
                state["diary_draft"] = str(saved.get("diary_draft") or "")[:MAX_DIARY_LEN]
                state["diary_updated_at"] = saved.get("diary_updated_at")
                state["last_song_id"] = saved.get("last_song_id")
                if saved.get("lamp_note"):
                    state["lamp_note"] = str(saved["lamp_note"])[:2000]
        except Exception:
            pass
    return state


def _save_state(db: Session, state: dict) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == MIDNIGHT_META_KEY).first()
    raw = json.dumps(state, ensure_ascii=False)
    if not row:
        row = models.SpecialMeta(key=MIDNIGHT_META_KEY, value=raw)
        db.add(row)
    else:
        row.value = raw
    db.commit()
    return state


def resolve_media_file(filename: str) -> Optional[Path]:
    safe_name = (filename or "").strip()
    if safe_name not in MIDNIGHT_MEDIA_ALLOWLIST:
        return None
    target = (MIDNIGHT_MEDIA_DIR / safe_name).resolve()
    try:
        target.relative_to(MIDNIGHT_MEDIA_DIR.resolve())
    except ValueError:
        return None
    if not target.is_file():
        return None
    return target


def available_media_map() -> dict:
    return {
        name: resolve_media_file(name) is not None
        for name in MIDNIGHT_MEDIA_ALLOWLIST
    }


def build_public_state(db: Session) -> dict:
    state = _load_state(db)
    locked = is_locked(db)
    if locked:
        return {
            "locked": True,
            "explored": [],
            "explored_count": 0,
            "total_objects": len(VALID_OBJECTS),
            "window_drawing": "",
            "window_updated_at": None,
            "window_notes": [],
            "diary_text": "",
            "diary_draft": "",
            "diary_updated_at": None,
            "last_song_id": None,
            "available_media": available_media_map(),
        }
    return {
        "locked": False,
        "explored": state["explored"],
        "explored_count": len(state["explored"]),
        "total_objects": len(VALID_OBJECTS),
        "window_drawing": state["window_drawing"],
        "window_updated_at": state["window_updated_at"],
        "window_notes": state["window_notes"],
        "diary_text": state["diary_text"],
        "diary_draft": state["diary_draft"],
        "diary_updated_at": state["diary_updated_at"],
        "last_song_id": state["last_song_id"],
        "lamp_note": state["lamp_note"],
        "available_media": available_media_map(),
    }


def mark_explored(db: Session, object_id: str, song_id: Optional[int] = None) -> Tuple[int, dict]:
    if is_locked(db):
        return 403, {"ok": False, "detail": "Diary is coming soon."}
    obj = (object_id or "").strip().lower()
    if obj not in VALID_OBJECTS:
        return 400, {"ok": False, "detail": "Invalid object id."}
    state = _load_state(db)
    if obj not in state["explored"]:
        state["explored"].append(obj)
        state["explored"] = sorted(set(state["explored"]))
    if song_id is not None:
        state["last_song_id"] = int(song_id)
    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def save_window_drawing(db: Session, data_url: str) -> Tuple[int, dict]:
    if is_locked(db):
        return 403, {"ok": False, "detail": "Diary is coming soon."}
    clean = (data_url or "").strip()
    if clean and not clean.startswith("data:image/png;base64,"):
        return 400, {"ok": False, "detail": "Drawing must be a PNG data URL."}
    if len(clean) > MAX_DRAWING_LEN:
        return 413, {"ok": False, "detail": "Drawing payload too large."}
    state = _load_state(db)
    state["window_drawing"] = clean
    state["window_updated_at"] = get_ist_now().isoformat() if clean else None
    if clean and "window" not in state["explored"]:
        state["explored"].append("window")
        state["explored"] = sorted(set(state["explored"]))
    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def save_diary_entry(db: Session, text: str, is_draft: bool = False) -> Tuple[int, dict]:
    if is_locked(db):
        return 403, {"ok": False, "detail": "Diary is coming soon."}
    clean = (text or "")[:MAX_DIARY_LEN]
    state = _load_state(db)
    if is_draft:
        state["diary_draft"] = clean
    else:
        state["diary_text"] = clean
        state["diary_draft"] = ""
        state["diary_updated_at"] = get_ist_now().isoformat()
        if "diary" not in state["explored"]:
            state["explored"].append("diary")
            state["explored"] = sorted(set(state["explored"]))
    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def add_window_note(db: Session, text: str) -> Tuple[int, dict]:
    if is_locked(db):
        return 403, {"ok": False, "detail": "Diary is coming soon."}
    clean = (text or "").strip()[:600]
    if not clean:
        return 400, {"ok": False, "detail": "Write something first ❤️"}
    state = _load_state(db)
    note = {
        "id": uuid.uuid4().hex[:10],
        "text": clean,
        "saved_at": get_ist_now().isoformat(),
    }
    state["window_notes"].append(note)
    state["window_notes"] = state["window_notes"][-60:]
    if "window" not in state["explored"]:
        state["explored"].append("window")
        state["explored"] = sorted(set(state["explored"]))
    _save_state(db, state)
    return 200, {"ok": True, "note": note, "state": build_public_state(db)}


def delete_window_note(db: Session, note_id: str) -> Tuple[int, dict]:
    if is_locked(db):
        return 403, {"ok": False, "detail": "Diary is coming soon."}
    target = (note_id or "").strip()
    state = _load_state(db)
    before = len(state["window_notes"])
    state["window_notes"] = [n for n in state["window_notes"] if n.get("id") != target]
    if len(state["window_notes"]) == before:
        return 404, {"ok": False, "detail": "Note not found."}
    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def update_window_note(db: Session, note_id: str, text: str) -> Tuple[int, dict]:
    if is_locked(db):
        return 403, {"ok": False, "detail": "Diary is coming soon."}
    clean = (text or "").strip()[:600]
    if not clean:
        return 400, {"ok": False, "detail": "Write something first ❤️"}
    target = (note_id or "").strip()
    state = _load_state(db)
    updated_note = None
    for n in state["window_notes"]:
        if n.get("id") == target:
            n["text"] = clean
            n["saved_at"] = get_ist_now().isoformat()
            updated_note = n
            break
    if updated_note is None:
        return 404, {"ok": False, "detail": "Note not found."}
    _save_state(db, state)
    return 200, {"ok": True, "note": updated_note, "state": build_public_state(db)}
