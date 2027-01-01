import json
import os
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

import models
from special_service import get_ist_now

CATCH_HEARTS_META_KEY = "catch_my_hearts_v1"
TOTAL_HEARTS = 20
DEFAULT_LOCKED = False


def is_locked() -> bool:
    env_flag = os.getenv("CATCH_HEARTS_LOCKED")
    if env_flag is not None and env_flag.strip() != "":
        return env_flag.strip().lower() not in ("0", "false", "no", "off")
    return DEFAULT_LOCKED

MILESTONES: Dict[int, str] = {
    5: "You're collecting my little hearts! ❤️",
    10: "Halfway there, my Angry Bird! 🥹",
    15: "Just a few more hearts! 💝",
    19: "One last heart is waiting for you...",
    20: "All 20 hearts collected! ❤️",
}

FINAL_MYSTERY_MESSAGE = (
    "You collected all my hearts! 💝\n\n"
    "One little surprise is waiting for you...\n\n"
    "Next week, one special message is coming for you...\n\n"
    "I am also waiting for your response. 🥹❤️"
)


def _default_state() -> dict:
    return {
        "caught_uids": [],
        "collected_count": 0,
        "completed": False,
        "completed_at": None,
        "completed_collection_saved": False,
        "best_time_sec": None,
        "started_at": None,
    }


def _load_state(db: Session) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == CATCH_HEARTS_META_KEY).first()
    state = _default_state()
    if row and row.value:
        try:
            saved = json.loads(row.value)
            if isinstance(saved, dict):
                uids: List[str] = []
                for u in saved.get("caught_uids", []):
                    su = str(u).strip()
                    if su and su not in uids:
                        uids.append(su)
                state["caught_uids"] = uids[:TOTAL_HEARTS]
                state["collected_count"] = len(state["caught_uids"])
                state["completed"] = state["collected_count"] >= TOTAL_HEARTS
                state["completed_at"] = saved.get("completed_at")
                state["completed_collection_saved"] = bool(
                    saved.get("completed_collection_saved", False) or state["completed"]
                )
                best = saved.get("best_time_sec")
                if isinstance(best, (int, float)) and best > 0:
                    state["best_time_sec"] = round(float(best), 1)
                state["started_at"] = saved.get("started_at")
        except Exception:
            pass
    return state


def _save_state(db: Session, state: dict) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == CATCH_HEARTS_META_KEY).first()
    raw = json.dumps(state, ensure_ascii=False)
    if not row:
        row = models.SpecialMeta(key=CATCH_HEARTS_META_KEY, value=raw)
        db.add(row)
    else:
        row.value = raw
    db.commit()
    return state


def build_public_state(db: Session) -> dict:
    if is_locked():
        return {
            "locked": True,
            "collected_count": 0,
            "total_hearts": TOTAL_HEARTS,
            "completed": False,
            "completed_at": None,
            "completed_collection_saved": False,
            "best_time_sec": None,
            "compartments": [
                {"slot": i + 1, "label": f"{i + 1:02d}", "filled": False, "uid": None}
                for i in range(TOTAL_HEARTS)
            ],
            "final_message": None,
            "final_unlocked": False,
        }
    state = _load_state(db)
    count = state["collected_count"]
    completed = count >= TOTAL_HEARTS
    compartments = [
        {
            "slot": i + 1,
            "label": f"{i + 1:02d}",
            "filled": i < count,
            "uid": state["caught_uids"][i] if i < count else None,
        }
        for i in range(TOTAL_HEARTS)
    ]
    return {
        "locked": False,
        "collected_count": count,
        "total_hearts": TOTAL_HEARTS,
        "completed": completed,
        "completed_at": state["completed_at"],
        "completed_collection_saved": state["completed_collection_saved"],
        "best_time_sec": state["best_time_sec"],
        "compartments": compartments,
        "final_message": FINAL_MYSTERY_MESSAGE if (completed or state["completed_collection_saved"]) else None,
        "final_unlocked": completed,
    }


def record_catch(
    db: Session,
    heart_uid: str,
    elapsed_sec: Optional[float] = None,
) -> Tuple[int, dict]:
    if is_locked():
        return 403, {"ok": False, "detail": "Catch My Hearts is coming soon."}
    uid = (heart_uid or "").strip()[:80]
    if not uid:
        return 400, {"ok": False, "detail": "Missing heart_uid."}

    state = _load_state(db)
    # Deduplicate: never allow the same falling heart to fill two slots
    if uid in state["caught_uids"]:
        return 200, {
            "ok": True,
            "duplicate": True,
            "slot_filled": state["caught_uids"].index(uid) + 1,
            "milestone": None,
            "state": build_public_state(db),
        }

    if len(state["caught_uids"]) >= TOTAL_HEARTS:
        return 200, {
            "ok": True,
            "duplicate": False,
            "already_complete": True,
            "milestone": None,
            "state": build_public_state(db),
        }

    if not state["started_at"]:
        state["started_at"] = get_ist_now().isoformat()

    state["caught_uids"].append(uid)
    new_count = len(state["caught_uids"])
    state["collected_count"] = new_count
    milestone = MILESTONES.get(new_count)

    if new_count >= TOTAL_HEARTS:
        state["completed"] = True
        state["completed_collection_saved"] = True
        state["completed_at"] = get_ist_now().isoformat()
        if isinstance(elapsed_sec, (int, float)) and elapsed_sec > 0:
            sec = round(float(elapsed_sec), 1)
            if state["best_time_sec"] is None or sec < state["best_time_sec"]:
                state["best_time_sec"] = sec

    _save_state(db, state)
    return 200, {
        "ok": True,
        "duplicate": False,
        "slot_filled": new_count,
        "milestone": milestone,
        "state": build_public_state(db),
    }


def lose_one_heart(db: Session) -> Tuple[int, dict]:
    if is_locked():
        return 403, {"ok": False, "detail": "Catch My Hearts is coming soon."}
    state = _load_state(db)
    if state["completed"] or state["collected_count"] <= 0:
        return 200, {"ok": True, "lost": False, "state": build_public_state(db)}
    state["caught_uids"].pop()
    state["collected_count"] = len(state["caught_uids"])
    _save_state(db, state)
    return 200, {"ok": True, "lost": True, "state": build_public_state(db)}


def restart_round(db: Session, confirm: bool = False) -> Tuple[int, dict]:
    if is_locked():
        return 403, {"ok": False, "detail": "Catch My Hearts is coming soon."}
    state = _load_state(db)
    if state["collected_count"] > 0 and not confirm:
        return 400, {"ok": False, "detail": "Confirmation required to restart."}
    # Reset active round while preserving best record & completed collection flag
    best = state["best_time_sec"]
    ever_done = state["completed_collection_saved"]
    new_state = _default_state()
    new_state["best_time_sec"] = best
    new_state["completed_collection_saved"] = ever_done
    new_state["started_at"] = get_ist_now().isoformat()
    _save_state(db, new_state)
    return 200, {"ok": True, "state": build_public_state(db)}
