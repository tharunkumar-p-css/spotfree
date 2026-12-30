import hashlib
import hmac
import json
import os
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy.orm import Session

import config
import models
import special_service

MUSEUM_DIR = config.STORAGE_DIR / "museum"
MUSEUM_COOKIE_NAME = "spotfree_museum_progress"

DEFAULT_RIDDLE_QUESTION = (
    "I was a place where our conversations slowly began. "
    "Where questions turned into memories and ordinary days became special. What am I?"
)
DEFAULT_RIDDLE_ANSWERS = [
    "technical class",
    "tech class",
    "class",
    "classroom",
    "first bench",
    "college",
    "whatsapp",
]
DEFAULT_RIDDLE_HINTS = [
    "Think back to Day 1 — before WhatsApp, before the guide search…",
    "It's where you gave me a seat on the first bench and patiently answered every question.",
]
LEGACY_FINAL_LETTER = (
    "Some people create beautiful paintings. I created these little drawings, "
    "but every one of them carries a little piece of my feelings for you.\n\n"
    "Welcome to my little world, Ennodaiya Angry Bird! 💝"
)
DEFAULT_FINAL_LETTER = (
    "Some people express their feelings through beautiful words, some through songs, and some through little drawings. "
    "I may not be perfect at expressing everything, but every song, every drawing, and every little memory here carries a piece of my heart.\n\n"
    "From our first meeting to all our silly conversations, cute fights, endless chats, and unforgettable moments, "
    "everything has become special to me.\n\n"
    "Welcome to my little world, where every little thing reminds me of you.\n\n"
    "Ennodaiya Angry Bird! ❤️🫂"
)

DEFAULT_ARTWORKS: List[dict] = [
    {
        "id": 1,
        "number": "01",
        "title": "Angry Bird",
        "description": "Fierce on the outside, unforgettable in my heart — the very spark behind my favorite name for you.",
        "why_drew": "I sketched this first Angry Bird thinking of your cute little expressions — even when you get angry, you are the prettiest sight in my day 💝",
        "images": ["drawing_01.jpg"],
        "is_paired": False,
    },
    {
        "id": 2,
        "number": "02",
        "title": "Sorry Angry Bird",
        "description": "Teardrops under furrowed brows — even a stubborn little bird softens when saying an honest sorry.",
        "why_drew": "Whenever I hurt you even by mistake, my heart looks just like this crying Angry Bird waiting for your smile back 🥺💝",
        "images": ["drawing_02.jpg"],
        "is_paired": False,
    },
    {
        "id": 3,
        "number": "03",
        "title": "Bamboo Panda",
        "description": "Soft, peaceful, and holding tight to its bamboo — a calm little sketch meant to bring an instant smile.",
        "why_drew": "Soft, chubby, and quietly holding onto what matters most — I drew this gentle panda hoping it makes you smile on tired days 🎋💝",
        "images": ["drawing_03.jpg"],
        "is_paired": False,
    },
    {
        "id": 4,
        "number": "04",
        "title": "Sorry Penguin",
        "description": "Wrapped in soft pencil shade with a quiet SORRY written across its heart.",
        "why_drew": "Some sorrys feel too heavy for plain text messages, so I shaded this shy penguin holding my apology right over its chest 🐧💝",
        "images": ["drawing_04.jpg"],
        "is_paired": False,
    },
    {
        "id": 5,
        "number": "05",
        "title": "Soaring Eagle",
        "description": "Fearless wings in full flight — capturing your bold confidence when you set your mind on something.",
        "why_drew": "Beyond all our cute moments, I deeply admire how fearless and focused you are — like an eagle rising above everything 🦅💝",
        "images": ["drawing_05.jpg"],
        "is_paired": False,
    },
    {
        "id": 6,
        "number": "06",
        "title": "Little Elephant",
        "description": "Sweet innocent footsteps with a temple tilak — gentle, warm, and carrying quiet blessings.",
        "why_drew": "Every line of this baby elephant felt like wishing peace, happiness, and gentle blessings around your every step 🐘💝",
        "images": ["drawing_06.jpg"],
        "is_paired": False,
    },
    {
        "id": 7,
        "number": "07",
        "title": "Traditional Doll",
        "description": "Classic grace, tiny jhumkas, and simple charm drawn slowly line by delicate line.",
        "why_drew": "Watching you look effortlessly graceful is my favorite kind of magic — this little traditional bommai reminded me of your sweet charm ✨💝",
        "images": ["drawing_07.jpg"],
        "is_paired": False,
    },
    {
        "id": 8,
        "number": "08",
        "title": "Crown Princess",
        "description": "Folded arms, playful smirk, and a diamond crown — royalty with a bit of cute attitude.",
        "why_drew": "That playful folded-arm attitude with a crown on top could only belong to one queen — my own bossy, adorable princess 👑💝",
        "images": ["drawing_08.jpg"],
        "is_paired": False,
    },
    {
        "id": 9,
        "number": "09",
        "title": "Rare Pearl / P Queen",
        "description": "Cradled beneath a starry crescent moon — dedicated to my Rare Pearl & P_Queen.",
        "why_drew": "Because among millions of people in this world, finding someone like you truly felt like discovering a Rare Pearl beneath the stars 🌙💝",
        "images": ["drawing_09.jpg"],
        "is_paired": False,
    },
    {
        "id": 10,
        "number": "10",
        "title": "Lighthouse by the Sea",
        "description": "Palm leaves, drifting birds, sunset horizon, and a steady lighthouse standing through calm waves.",
        "why_drew": "No matter how busy or noisy life gets, talking to you always feels like that steady lighthouse guiding my heart back to calm 🌊💝",
        "images": ["drawing_10.jpg"],
        "is_paired": False,
    },
    {
        "id": 11,
        "number": "11",
        "title": "Pearl in the Shell",
        "description": "Guarded inside a shaded seashell — precious things are kept close and protected from the world.",
        "why_drew": "Just like a pearl hidden safely inside its shell, you are something rare and priceless that I always want to protect and cherish 🐚💝",
        "images": ["drawing_11.jpg"],
        "is_paired": False,
    },
    {
        "id": 12,
        "number": "12",
        "title": "Cute Little Pug",
        "description": "Bright eyes, tiny tongue out, and pure innocence waiting to greet you with happiness.",
        "why_drew": "Just a bundle of pure loyalty and goofy joy — sketched solely to bring that bright little laugh to your face 🐾💝",
        "images": ["drawing_12.jpg"],
        "is_paired": False,
    },
    {
        "id": 13,
        "number": "13",
        "title": "Imagine As Pug",
        "description": "Holding a tiny 'Sorry for hurting you' note — an imperfect pencil try made just for my Angry Bird.",
        "why_drew": "Pug maari irukaa theriyala… aana idhu unga kovatha koraika en Angry Bird-kaaga potta chinna sincere try ❤️💝",
        "images": ["drawing_13.jpg"],
        "is_paired": False,
    },
    {
        "id": 14,
        "number": "14",
        "title": "Dairy Milk Silk Ganache",
        "description": "Nee first time en kitta ketta chocolate, apram adha namma share panni saapta moment romba special.",
        "why_drew": "Nee first time en kitta ketta chocolate, apram adha namma share panni saapta moment romba special. 🍫💝",
        "images": ["drawing_14.jpg", "drawing_15.jpg"],
        "is_paired": True,
    },
]

ALLOWED_IMAGES: Set[str] = {f"drawing_{i:02d}.jpg" for i in range(1, 16)}


def ensure_museum_seeded(db: Session) -> None:
    """Seed museum artworks and editable config if empty and fill default copy when still unedited."""
    if db.query(models.MuseumArtwork).count() == 0:
        for item in DEFAULT_ARTWORKS:
            db.add(
                models.MuseumArtwork(
                    id=item["id"],
                    number=item["number"],
                    title=item["title"],
                    description=item["description"],
                    why_drew=item["why_drew"],
                    images_json=json.dumps(item["images"]),
                    is_paired=1 if item["is_paired"] else 0,
                )
            )
        db.commit()
    else:
        art_dirty = False
        defaults_by_id = {item["id"]: item for item in DEFAULT_ARTWORKS}
        for row in db.query(models.MuseumArtwork).all():
            item = defaults_by_id.get(row.id)
            if not item:
                continue
            if not (row.description or "").strip():
                row.description = item["description"]
                art_dirty = True
            if not (row.why_drew or "").strip():
                row.why_drew = item["why_drew"]
                art_dirty = True
        if art_dirty:
            db.commit()

    defaults = {
        "riddle_question": DEFAULT_RIDDLE_QUESTION,
        "riddle_answers": json.dumps(DEFAULT_RIDDLE_ANSWERS),
        "riddle_hints": json.dumps(DEFAULT_RIDDLE_HINTS),
        "final_letter": DEFAULT_FINAL_LETTER,
    }
    changed = False
    for k, v in defaults.items():
        existing = db.query(models.MuseumConfig).filter(models.MuseumConfig.key == k).first()
        if not existing:
            db.add(models.MuseumConfig(key=k, value=v))
            changed = True
        elif k == "final_letter" and existing.value.strip() == LEGACY_FINAL_LETTER.strip():
            existing.value = v
            changed = True
    if changed:
        db.commit()


def _get_config_map(db: Session) -> Dict[str, str]:
    ensure_museum_seeded(db)
    rows = db.query(models.MuseumConfig).all()
    return {r.key: r.value for r in rows}


def _sign_progress(db: Session, state: dict) -> str:
    secret = special_service._get_hmac_secret(db)
    stage = int(state.get("stage", 1))
    explored = sorted({int(x) for x in state.get("explored", []) if 1 <= int(x) <= 14})
    explored_str = "-".join(str(x) for x in explored) if explored else "none"
    payload = f"m:{stage}:{explored_str}"
    sig = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def parse_progress_token(db: Session, raw_header: Optional[str], raw_cookie: Optional[str]) -> dict:
    secret = special_service._get_hmac_secret(db)
    best = {"stage": 1, "explored": []}
    for raw in (raw_header, raw_cookie):
        if not raw or "." not in raw:
            continue
        payload, sig = raw.strip().rsplit(".", 1)
        expected = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            continue
        parts = payload.split(":")
        if len(parts) != 3 or parts[0] != "m":
            continue
        try:
            stage = max(1, min(5, int(parts[1])))
        except ValueError:
            continue
        explored: List[int] = []
        if parts[2] != "none":
            for item in parts[2].split("-"):
                try:
                    n = int(item)
                    if 1 <= n <= 14 and n not in explored:
                        explored.append(n)
                except ValueError:
                    pass
        if stage > best["stage"] or (stage == best["stage"] and len(explored) > len(best["explored"])):
            best = {"stage": stage, "explored": sorted(explored)}
    return best


def _serialize_artwork(row: models.MuseumArtwork, explored_set: Set[int], max_unlocked_num: int) -> dict:
    images = json.loads(row.images_json or "[]")
    is_explored = row.id in explored_set
    is_available = row.id <= max_unlocked_num
    return {
        "id": row.id,
        "number": row.number,
        "title": row.title,
        "description": row.description or "",
        "why_drew": row.why_drew or "",
        "images": images if is_available else [],
        "is_paired": bool(row.is_paired),
        "explored": is_explored,
        "available": is_available,
    }


def is_museum_visible(request_host: Optional[str] = None) -> bool:
    """Only expose Secret Love Museum on localhost unless explicitly enabled for live."""
    if os.getenv("MUSEUM_LIVE_ENABLED", "false").strip().lower() == "true":
        return True
    if os.getenv("PYTHONANYWHERE_DOMAIN") or os.getenv("PYTHONANYWHERE_SITE"):
        return False
    if request_host is not None:
        raw = request_host.strip().lower()
        if raw.startswith("["):
            host_only = raw.split("]")[0] + "]"
        else:
            host_only = raw.split(":")[0]
        return host_only in ("127.0.0.1", "localhost", "::1", "[::1]", "testserver")
    return True


def build_museum_state(
    db: Session,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
    request_host: Optional[str] = None,
) -> dict:
    if not is_museum_visible(request_host):
        return {
            "visible": False,
            "stage": 0,
            "symbol_found": False,
            "riddle_solved": False,
            "key_found": False,
            "door_unlocked": False,
            "explored": [],
            "explored_count": 0,
            "total_artworks": 0,
            "final_room_unlocked": False,
            "riddle_question": None,
            "riddle_hints": [],
            "artworks": [],
            "final_letter": None,
        }
    cfg = _get_config_map(db)
    progress = parse_progress_token(db, raw_header, raw_cookie)
    stage = progress["stage"]
    explored = progress["explored"]
    explored_set = set(explored)

    riddle_hints = json.loads(cfg.get("riddle_hints", "[]"))
    artworks_rows = db.query(models.MuseumArtwork).order_by(models.MuseumArtwork.id.asc()).all()
    total_artworks = len(artworks_rows)

    # Sequential one-by-one unlock inside museum: exhibit N unlocks after N-1 is explored
    max_unlocked_num = min(total_artworks, len(explored_set) + 1) if stage >= 5 else 0
    all_explored = stage >= 5 and len(explored_set) >= total_artworks

    payload = {
        "visible": True,
        "stage": stage,
        "symbol_found": stage >= 2,
        "riddle_solved": stage >= 3,
        "key_found": stage >= 4,
        "door_unlocked": stage >= 5,
        "explored": explored,
        "explored_count": len(explored_set),
        "total_artworks": total_artworks,
        "final_room_unlocked": all_explored,
        "riddle_question": cfg.get("riddle_question", DEFAULT_RIDDLE_QUESTION) if stage >= 2 else None,
        "riddle_hints": riddle_hints if stage >= 2 else [],
        "artworks": [_serialize_artwork(r, explored_set, max_unlocked_num) for r in artworks_rows] if stage >= 5 else [],
        "final_letter": cfg.get("final_letter", DEFAULT_FINAL_LETTER) if all_explored else None,
        "token": _sign_progress(db, progress),
    }
    return payload


def advance_stage(
    db: Session,
    action: str,
    exhibit_id: Optional[int] = None,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
    request_host: Optional[str] = None,
) -> Tuple[int, dict]:
    if not is_museum_visible(request_host):
        return 404, {"ok": False, "message": "Not found."}
    ensure_museum_seeded(db)
    progress = parse_progress_token(db, raw_header, raw_cookie)
    stage = progress["stage"]
    explored = list(progress["explored"])

    if action == "discover_symbol":
        if stage < 2:
            stage = 2
    elif action == "find_key":
        if stage < 3:
            return 403, {"ok": False, "message": "Solve the mystery riddle first."}
        if stage < 4:
            stage = 4
    elif action == "unlock_door":
        if stage < 4:
            return 403, {"ok": False, "message": "Find the antique museum key first."}
        if stage < 5:
            stage = 5
    elif action == "explore_artwork":
        if stage < 5:
            return 403, {"ok": False, "message": "Unlock the secret museum door first."}
        if exhibit_id is None or exhibit_id < 1 or exhibit_id > 14:
            return 400, {"ok": False, "message": "Invalid artwork exhibit."}
        max_allowed = len(set(explored)) + 1
        if exhibit_id > max_allowed:
            return 403, {"ok": False, "message": f"Explore Exhibit {max_allowed:02d} first."}
        if exhibit_id not in explored:
            explored.append(exhibit_id)
            explored.sort()
    elif action == "reset":
        stage = 1
        explored = []
    else:
        return 400, {"ok": False, "message": "Unknown museum action."}

    new_progress = {"stage": stage, "explored": explored}
    tok = _sign_progress(db, new_progress)
    state = build_museum_state(db, tok, None)
    return 200, {"ok": True, "token": tok, "state": state}


def check_riddle_answer(
    db: Session,
    answer: str,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
    request_host: Optional[str] = None,
) -> Tuple[int, dict]:
    if not is_museum_visible(request_host):
        return 404, {"solved": False, "message": "Not found."}
    cfg = _get_config_map(db)
    progress = parse_progress_token(db, raw_header, raw_cookie)
    if progress["stage"] < 2:
        return 403, {"solved": False, "message": "Discover the hidden 💝 entrance first."}

    accepted = json.loads(cfg.get("riddle_answers", "[]"))
    cleaned = " ".join((answer or "").strip().lower().split())
    if not cleaned:
        return 400, {"solved": False, "message": "Please enter your answer 💝"}

    matched = any(
        cleaned == ans.strip().lower() or (len(cleaned) >= 4 and ans.strip().lower() in cleaned)
        for ans in accepted
        if ans and ans.strip()
    )
    if not matched:
        return 401, {
            "solved": False,
            "message": "Not quite, my Angry Bird… close your eyes and remember where it all began 💝",
        }

    new_stage = max(progress["stage"], 3)
    new_progress = {"stage": new_stage, "explored": progress["explored"]}
    tok = _sign_progress(db, new_progress)
    return 200, {
        "solved": True,
        "token": tok,
        "message": "Yes! That memory started everything… 💝",
        "state": build_museum_state(db, tok, None),
    }


def resolve_museum_image(
    db: Session,
    filename: str,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
    raw_query: Optional[str] = None,
    request_host: Optional[str] = None,
) -> Tuple[int, Optional[Path]]:
    if not is_museum_visible(request_host):
        return 404, None
    clean_name = Path(filename).name
    if clean_name not in ALLOWED_IMAGES:
        return 404, None
    progress = parse_progress_token(db, raw_header or raw_query, raw_cookie)
    if progress["stage"] < 5:
        return 403, None

    # Enforce one-by-one sequential access unless already reached or final Angry Bird frame unlocked
    num = int(clean_name.split("_")[1].split(".")[0])
    exhibit_num = 14 if num == 15 else num
    max_unlocked = min(14, len(set(progress["explored"])) + 1)
    if exhibit_num > max_unlocked:
        return 403, None

    path = MUSEUM_DIR / clean_name
    if not path.is_file():
        return 404, None
    return 200, path


def update_museum_config(db: Session, payload: dict) -> dict:
    ensure_museum_seeded(db)
    if "riddle_question" in payload and isinstance(payload["riddle_question"], str) and payload["riddle_question"].strip():
        _set_cfg(db, "riddle_question", payload["riddle_question"].strip())
    if "riddle_answers" in payload:
        ans_list = payload["riddle_answers"]
        if isinstance(ans_list, str):
            ans_list = [a.strip() for a in ans_list.split(",") if a.strip()]
        if isinstance(ans_list, list) and ans_list:
            _set_cfg(db, "riddle_answers", json.dumps([str(a).strip() for a in ans_list if str(a).strip()]))
    if "riddle_hints" in payload:
        hints = payload["riddle_hints"]
        if isinstance(hints, str):
            hints = [h.strip() for h in hints.splitlines() if h.strip()]
        if isinstance(hints, list):
            _set_cfg(db, "riddle_hints", json.dumps([str(h).strip() for h in hints if str(h).strip()]))
    if "final_letter" in payload and isinstance(payload["final_letter"], str):
        _set_cfg(db, "final_letter", payload["final_letter"].strip() or DEFAULT_FINAL_LETTER)
    db.commit()
    return _get_config_map(db)


def update_artwork(db: Session, artwork_id: int, payload: dict) -> Optional[dict]:
    ensure_museum_seeded(db)
    row = db.query(models.MuseumArtwork).filter(models.MuseumArtwork.id == artwork_id).first()
    if not row:
        return None
    if "title" in payload and isinstance(payload["title"], str) and payload["title"].strip():
        row.title = payload["title"].strip()
    if "description" in payload and isinstance(payload["description"], str):
        row.description = payload["description"].strip()
    if "why_drew" in payload and isinstance(payload["why_drew"], str):
        row.why_drew = payload["why_drew"].strip()
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "number": row.number,
        "title": row.title,
        "description": row.description or "",
        "why_drew": row.why_drew or "",
        "images": json.loads(row.images_json or "[]"),
        "is_paired": bool(row.is_paired),
    }


def _set_cfg(db: Session, key: str, value: str) -> None:
    row = db.query(models.MuseumConfig).filter(models.MuseumConfig.key == key).first()
    if row:
        row.value = value
    else:
        db.add(models.MuseumConfig(key=key, value=value))
