import json
import os
import uuid
from datetime import datetime
from typing import Dict, Optional, Tuple

from sqlalchemy.orm import Session

import models
from special_service import get_ist_now

MEMORY_MATCH_META_KEY = "bubu_dudu_memory_match_v1"
UNLOCK_AT_ISO = "2027-01-02T07:00:00+05:30"
UNLOCK_AT = datetime.fromisoformat(UNLOCK_AT_ISO)


def is_locked(now: Optional[datetime] = None) -> bool:
    env_flag = os.getenv("MEMORY_MATCH_LOCKED")
    if env_flag is not None and env_flag.strip() != "":
        return env_flag.strip().lower() not in ("0", "false", "no", "off")
    current = now or get_ist_now()
    return current < UNLOCK_AT

DIFFICULTIES: Dict[str, dict] = {
    "easy": {"pairs": 4, "cards": 8, "label": "Easy Mode"},
    "medium": {"pairs": 8, "cards": 16, "label": "Medium Mode"},
    "hard": {"pairs": 10, "cards": 20, "label": "Hard Mode"},
}


def _default_state() -> dict:
    return {
        "completed_difficulties": [],
        "total_games_completed": 0,
        "best_scores": {
            "easy": None,
            "medium": None,
            "hard": None,
        },
        "comments": {
            "easy": [],
            "medium": [],
            "hard": [],
        },
        "last_completed_at": None,
    }


def _load_state(db: Session) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == MEMORY_MATCH_META_KEY).first()
    state = _default_state()
    if row and row.value:
        try:
            saved = json.loads(row.value)
            if isinstance(saved, dict):
                state["completed_difficulties"] = sorted(
                    {str(x) for x in saved.get("completed_difficulties", []) if str(x) in DIFFICULTIES}
                )
                state["total_games_completed"] = max(0, int(saved.get("total_games_completed", 0) or 0))
                if isinstance(saved.get("best_scores"), dict):
                    for k in DIFFICULTIES:
                        entry = saved["best_scores"].get(k)
                        if isinstance(entry, dict) and isinstance(entry.get("moves"), int) and isinstance(entry.get("time_sec"), int):
                            state["best_scores"][k] = {
                                "moves": entry["moves"],
                                "time_sec": entry["time_sec"],
                                "completed_at": entry.get("completed_at"),
                            }
                if isinstance(saved.get("comments"), dict):
                    for k in DIFFICULTIES:
                        raw_list = saved["comments"].get(k)
                        if isinstance(raw_list, list):
                            cleaned = []
                            for item in raw_list:
                                if isinstance(item, dict) and isinstance(item.get("text"), str) and item["text"].strip():
                                    cleaned.append({
                                        "id": str(item.get("id") or uuid.uuid4().hex[:10]),
                                        "text": item["text"],
                                        "saved_at": item.get("saved_at"),
                                    })
                            state["comments"][k] = cleaned
                state["last_completed_at"] = saved.get("last_completed_at")
        except Exception:
            pass
    return state


def _save_state(db: Session, state: dict) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == MEMORY_MATCH_META_KEY).first()
    raw = json.dumps(state, ensure_ascii=False)
    if not row:
        row = models.SpecialMeta(key=MEMORY_MATCH_META_KEY, value=raw)
        db.add(row)
    else:
        row.value = raw
    db.commit()
    return state


def build_public_state(db: Session) -> dict:
    now = get_ist_now()
    remaining_sec = max(0, int((UNLOCK_AT - now).total_seconds()))
    if is_locked(now):
        return {
            "locked": True,
            "unlock_at": UNLOCK_AT_ISO,
            "server_now": now.isoformat(),
            "remaining_sec": remaining_sec,
            "completed_difficulties": [],
            "total_games_completed": 0,
            "best_scores": {"easy": None, "medium": None, "hard": None},
            "comments": {"easy": [], "medium": [], "hard": []},
            "last_completed_at": None,
        }
    st = _load_state(db)
    st["locked"] = False
    st["unlock_at"] = UNLOCK_AT_ISO
    st["server_now"] = now.isoformat()
    st["remaining_sec"] = 0
    return st


def record_completion(
    db: Session,
    difficulty: str,
    moves: int,
    time_sec: int,
) -> Tuple[int, dict]:
    if is_locked():
        return 403, {"ok": False, "detail": "Memory Match is coming soon."}
    diff = (difficulty or "").strip().lower()
    if diff not in DIFFICULTIES:
        return 400, {"ok": False, "detail": "Invalid difficulty."}
    min_moves = DIFFICULTIES[diff]["pairs"]
    safe_moves = max(min_moves, min(999, int(moves)))
    safe_time = max(1, min(86400, int(time_sec)))

    state = _load_state(db)
    now_iso = get_ist_now().isoformat()

    if diff not in state["completed_difficulties"]:
        state["completed_difficulties"].append(diff)
        state["completed_difficulties"] = sorted(set(state["completed_difficulties"]))
    state["total_games_completed"] += 1
    state["last_completed_at"] = now_iso

    prev = state["best_scores"].get(diff)
    is_new_best = False
    if prev is None or safe_moves < prev["moves"] or (safe_moves == prev["moves"] and safe_time < prev["time_sec"]):
        state["best_scores"][diff] = {
            "moves": safe_moves,
            "time_sec": safe_time,
            "completed_at": now_iso,
        }
        is_new_best = True

    _save_state(db, state)
    return 200, {"ok": True, "is_new_best": is_new_best, "state": state}


def save_comment(
    db: Session,
    difficulty: str,
    text: str,
) -> Tuple[int, dict]:
    if is_locked():
        return 403, {"ok": False, "detail": "Memory Match is coming soon."}
    diff = (difficulty or "").strip().lower()
    if diff not in DIFFICULTIES:
        return 400, {"ok": False, "detail": "Invalid difficulty."}
    raw_text = (text or "").strip()
    if not raw_text:
        return 400, {"ok": False, "detail": "Please write a comment first."}
    if len(raw_text) > 2000:
        return 400, {"ok": False, "detail": "Comment is too long (max 2000 characters)."}

    state = _load_state(db)
    now_iso = get_ist_now().isoformat()
    entry = {
        "id": uuid.uuid4().hex[:10],
        "text": raw_text,
        "saved_at": now_iso,
    }
    state["comments"].setdefault(diff, []).append(entry)
    _save_state(db, state)
    return 200, {"ok": True, "comment": entry, "state": state}
