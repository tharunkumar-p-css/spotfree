import hashlib
import hmac
import os
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Dict, Iterable, List, Optional, Set, Tuple

from sqlalchemy.orm import Session

import models

IST = timezone(timedelta(hours=5, minutes=30))
MAX_DAILY_ATTEMPTS = 3
LOCKOUT_MESSAGE = "ennodaiya Angry Bird inniku limit over nallaiku try pannu 🫶🏻"
BIRTHDAY_MESSAGE = "Finally, it's your special day, my Angry Bird! ❤️🎂"
SPECIAL_COOKIE_NAME = "spotfree_special_tokens"

SPECIAL_SECTIONS: Dict[str, dict] = {
    "jan8": {
        "id": "jan8",
        "month": 1,
        "day": 8,
        "label": "January 8",
        "emoji": "💗",
        "tagline": "Chapter 1 • The First Spark",
        "letter": (
            "Two days before your birthday, Angry Bird 💗 Every heartbeat of this countdown "
            "starts with you. Tap play whenever you miss me — this first surprise is yours."
        ),
        "password": os.getenv("SPECIAL_PASS_JAN8", "ash_thar"),
    },
    "jan9": {
        "id": "jan9",
        "month": 1,
        "day": 9,
        "label": "January 9",
        "emoji": "💞",
        "tagline": "Chapter 2 • Birthday Eve Magic",
        "letter": (
            "Just one sleep left until your day, my Angry Bird 💞 Thank you for making every "
            "ordinary moment feel softer, brighter, and endlessly special."
        ),
        "password": os.getenv("SPECIAL_PASS_JAN9", "aestheticalfind"),
    },
    "jan10": {
        "id": "jan10",
        "month": 1,
        "day": 10,
        "label": "January 10",
        "emoji": "❤️",
        "tagline": "Chapter 3 • Happy Birthday ❤️🎂",
        "letter": (
            "Happy Birthday, my Angry Bird ❤️🎂 You are my favourite person, my calmest place, "
            "and my everything — today and every day after."
        ),
        "password": os.getenv("SPECIAL_PASS_JAN10", "my everything"),
    },
}

SECTION_ORDER = ("jan8", "jan9", "jan10")


def get_ist_now() -> datetime:
    """Return current timezone-aware datetime in Indian Standard Time (IST)."""
    return datetime.now(IST)


def get_birthday_year(ist_now: datetime) -> int:
    """Return the active birthday cycle year (Dec targets upcoming January)."""
    return ist_now.year + 1 if ist_now.month == 12 else ist_now.year


def _get_hmac_secret(db: Session) -> bytes:
    """Load or generate a persistent DB-backed HMAC secret so client state cannot forge unlocks."""
    env_secret = os.getenv("SPECIAL_TOKEN_SECRET", "").strip()
    if env_secret:
        return hashlib.sha256(env_secret.encode("utf-8")).digest()

    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == "hmac_secret").first()
    if not row:
        row = models.SpecialMeta(key="hmac_secret", value=secrets.token_hex(32))
        db.add(row)
        db.commit()
        db.refresh(row)
    return bytes.fromhex(row.value)


def sign_section_token(db: Session, section: str, birthday_year: int) -> str:
    secret = _get_hmac_secret(db)
    payload = f"{section}:{birthday_year}"
    sig = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{section}.{birthday_year}.{sig}"


def parse_token_list(raw_header: Optional[str], raw_cookie: Optional[str] = None, raw_query: Optional[str] = None) -> List[str]:
    tokens: List[str] = []
    for raw in (raw_header, raw_cookie, raw_query):
        if not raw:
            continue
        for part in raw.replace("|", ",").split(","):
            cleaned = part.strip()
            if cleaned and cleaned not in tokens:
                tokens.append(cleaned)
    return tokens


def verified_token_sections(db: Session, tokens: Iterable[str], birthday_year: int) -> Set[str]:
    secret = _get_hmac_secret(db)
    unlocked: Set[str] = set()
    for tok in tokens:
        parts = tok.split(".")
        if len(parts) != 3:
            continue
        sec, yr_str, sig = parts
        if sec not in SPECIAL_SECTIONS:
            continue
        if yr_str != str(birthday_year):
            continue
        expected = hmac.new(secret, f"{sec}:{yr_str}".encode("utf-8"), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig, expected):
            unlocked.add(sec)
    return unlocked


def song_special_section(song: models.Song) -> Optional[str]:
    """Identify which birthday surprise section (jan8/jan9/jan10) a Special song belongs to."""
    text = f"{song.artist or ''} {song.title or ''}".lower()
    if "special" not in text:
        return None
    if "jan 10" in text or "jan10" in text or "january 10" in text:
        return "jan10"
    if "jan 9" in text or "jan9" in text or "january 9" in text:
        return "jan9"
    if "jan 8" in text or "jan8" in text or "january 8" in text:
        return "jan8"
    return "jan8"


def _get_attempt_row(db: Session, section: str, ist_date_str: str) -> models.SpecialAttempt:
    row = (
        db.query(models.SpecialAttempt)
        .filter(models.SpecialAttempt.section == section, models.SpecialAttempt.attempt_date == ist_date_str)
        .first()
    )
    if not row:
        row = models.SpecialAttempt(section=section, attempt_date=ist_date_str, attempts=0)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def is_section_date_unlocked(section: str, ist_today: date, birthday_year: int) -> bool:
    cfg = SPECIAL_SECTIONS[section]
    return ist_today >= date(birthday_year, cfg["month"], cfg["day"])


def unlocked_sections_for_request(
    db: Session,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
    raw_query: Optional[str] = None,
) -> Tuple[Set[str], int]:
    ist_now = get_ist_now()
    ist_today = ist_now.date()
    birthday_year = get_birthday_year(ist_now)
    tokens = parse_token_list(raw_header, raw_cookie, raw_query)
    token_sections = verified_token_sections(db, tokens, birthday_year)
    unlocked = {
        sec for sec in SECTION_ORDER
        if is_section_date_unlocked(sec, ist_today, birthday_year) or sec in token_sections
    }
    return unlocked, birthday_year


def build_status_payload(
    db: Session,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
) -> dict:
    ist_now = get_ist_now()
    ist_today = ist_now.date()
    ist_date_str = ist_today.isoformat()
    birthday_year = get_birthday_year(ist_now)

    tokens = parse_token_list(raw_header, raw_cookie)
    token_sections = verified_token_sections(db, tokens, birthday_year)

    target_dt = datetime(birthday_year, 1, 10, 0, 0, 0, tzinfo=IST)
    countdown_ms = max(0, int((target_dt - ist_now).total_seconds() * 1000))
    is_birthday = ist_today >= date(birthday_year, 1, 10)

    sections_payload = []
    for sec_id in SECTION_ORDER:
        cfg = SPECIAL_SECTIONS[sec_id]
        open_dt = date(birthday_year, cfg["month"], cfg["day"])
        date_unlocked = ist_today >= open_dt
        early_unlocked = (not date_unlocked) and (sec_id in token_sections)
        unlocked = date_unlocked or early_unlocked

        attempt_row = _get_attempt_row(db, sec_id, ist_date_str)
        attempts_used = min(MAX_DAILY_ATTEMPTS, max(0, int(attempt_row.attempts or 0)))
        attempts_remaining = max(0, MAX_DAILY_ATTEMPTS - attempts_used)
        locked_out = (not unlocked) and (attempts_used >= MAX_DAILY_ATTEMPTS)

        section_entry = {
            "id": sec_id,
            "label": cfg["label"],
            "emoji": cfg["emoji"],
            "tagline": cfg["tagline"],
            "open_date": open_dt.isoformat(),
            "date_unlocked": date_unlocked,
            "early_unlocked": early_unlocked,
            "unlocked": unlocked,
            "attempts_used": attempts_used,
            "attempts_remaining": attempts_remaining,
            "max_attempts": MAX_DAILY_ATTEMPTS,
            "locked_out": locked_out,
            "lockout_message": LOCKOUT_MESSAGE if locked_out else None,
            "letter": cfg["letter"] if unlocked else None,
        }
        sections_payload.append(section_entry)

    return {
        "ist_now": ist_now.isoformat(),
        "ist_date": ist_date_str,
        "birthday_year": birthday_year,
        "birthday_target_iso": target_dt.isoformat(),
        "countdown_ms": countdown_ms,
        "is_birthday": is_birthday,
        "birthday_message": BIRTHDAY_MESSAGE if is_birthday else None,
        "sections": sections_payload,
    }


def attempt_unlock(
    db: Session,
    section: str,
    password: str,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
) -> Tuple[int, dict]:
    if section not in SPECIAL_SECTIONS:
        return 400, {"unlocked": False, "message": "Invalid birthday section."}

    ist_now = get_ist_now()
    ist_today = ist_now.date()
    ist_date_str = ist_today.isoformat()
    birthday_year = get_birthday_year(ist_now)
    cfg = SPECIAL_SECTIONS[section]

    if is_section_date_unlocked(section, ist_today, birthday_year):
        token = sign_section_token(db, section, birthday_year)
        return 200, {
            "unlocked": True,
            "date_unlocked": True,
            "token": token,
            "message": f"{cfg['label']} is already open!",
            "status": build_status_payload(db, raw_header, raw_cookie),
        }

    attempt_row = _get_attempt_row(db, section, ist_date_str)
    if (attempt_row.attempts or 0) >= MAX_DAILY_ATTEMPTS:
        return 429, {
            "unlocked": False,
            "locked_out": True,
            "attempts_used": MAX_DAILY_ATTEMPTS,
            "attempts_remaining": 0,
            "message": LOCKOUT_MESSAGE,
            "status": build_status_payload(db, raw_header, raw_cookie),
        }

    provided = (password or "").strip()
    if hmac.compare_digest(provided, cfg["password"]):
        token = sign_section_token(db, section, birthday_year)
        existing_tokens = parse_token_list(raw_header, raw_cookie)
        if token not in existing_tokens:
            existing_tokens.append(token)
        merged_cookie = ",".join(existing_tokens)
        return 200, {
            "unlocked": True,
            "early_unlocked": True,
            "token": token,
            "merged_cookie": merged_cookie,
            "message": f"Surprise unlocked for {cfg['label']}! {cfg['emoji']}",
            "status": build_status_payload(db, merged_cookie, None),
        }

    attempt_row.attempts = (attempt_row.attempts or 0) + 1
    db.commit()
    db.refresh(attempt_row)

    used = int(attempt_row.attempts)
    remaining = max(0, MAX_DAILY_ATTEMPTS - used)
    locked_out = used >= MAX_DAILY_ATTEMPTS

    return (429 if locked_out else 401), {
        "unlocked": False,
        "locked_out": locked_out,
        "attempts_used": used,
        "attempts_remaining": remaining,
        "message": LOCKOUT_MESSAGE if locked_out else f"Wrong password! {remaining} {'attempt' if remaining == 1 else 'attempts'} left today.",
        "status": build_status_payload(db, raw_header, raw_cookie),
    }


def lock_section(
    db: Session,
    section: str,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
) -> Tuple[int, dict]:
    """Remove early-access token(s) for a section so the user can re-seal it after testing."""
    if section not in SPECIAL_SECTIONS:
        return 400, {"locked": False, "message": "Invalid birthday section."}
    remaining_tokens = [
        tok for tok in parse_token_list(raw_header, raw_cookie)
        if not tok.startswith(f"{section}.")
    ]
    merged_cookie = ",".join(remaining_tokens)
    return 200, {
        "locked": True,
        "section": section,
        "merged_cookie": merged_cookie,
        "status": build_status_payload(db, merged_cookie, None),
    }


HEARTS_COOKIE_NAME = "spotfree_special_hearts"

HIDDEN_HEARTS: List[dict] = [
    {
        "id": 1,
        "number": "01",
        "is_final": False,
        "message": (
            "First day technical class-la, naan kekkaamale enakku help panna vandhaai. "
            "Appo enakku puriyala, oru naal nee enakku ivvalavu favourite person-ah maaruvaai endru."
        ),
    },
    {
        "id": 2,
        "number": "02",
        "is_final": False,
        "message": (
            "Andha naal nee ennidam oru vaarthai kooda pesala. Appo enakku oru ennam thondriyadhu. "
            "Nee ennidam pesa maattaai pola endru."
        ),
    },
    {
        "id": 3,
        "number": "03",
        "is_final": False,
        "message": (
            "Naanum appuram silent-ah irundhu vitten. Aanaal andha naale unnidam pesa vendum endru "
            "en manasu aasai pattadhu. Aanaal ennaal pesa mudiyala."
        ),
    },
    {
        "id": 4,
        "number": "04",
        "is_final": False,
        "message": (
            "Adutha technical class-la first bench-la enakku place koduthaai. Naan ketta kelvigalukkellaam "
            "porumaiyaaga badhil sonnaai. Appodhum enakku puriyala, oru naal nee enakku ivvalavu important-ah maaruvaai endru."
        ),
    },
    {
        "id": 5,
        "number": "05",
        "is_final": False,
        "message": (
            "Konjam naatkal kadandhu ponadhu. Oru naal thideerendru WhatsApp message vandhadhu. "
            "Yaar endru theriyama yosithen. Piragudhaan adhu nee endru therindhadhu."
        ),
    },
    {
        "id": 6,
        "number": "06",
        "is_final": False,
        "message": (
            "Appuram konjam konjamaaga nam chat aarambithadhu. Andha chinna chinna conversations eppadi "
            "namakku oru nalla pazhakkamaaga maariduchu endre theriyala."
        ),
    },
    {
        "id": 7,
        "number": "07",
        "is_final": False,
        "message": (
            "Oru naal thideerendru Guide-ah search pannalaam endru aarambithom. Aanaal andha guide-ah "
            "thediya payanam, enakku marakka mudiyadha oru azhagiya payanamaaga maariduchu."
        ),
    },
    {
        "id": 8,
        "number": "08",
        "is_final": False,
        "message": (
            "Guide-ah thediya andha naatkalil, unnodu niraiya neram spend panna mudindhadhu. "
            "Appadiye naatkal nagara nagara, unnodu irukkum nerangal enakku romba special-ah maariduchu."
        ),
    },
    {
        "id": 9,
        "number": "09",
        "is_final": False,
        "message": (
            "Unnodu pazhaga aarambithadhukku piragudhaan en college life enakku pidikka aarambithadhu. "
            "Unmaiya sollanumna, en college life-ah pudikka vachadhu nee mattum dhaan."
        ),
    },
    {
        "id": 10,
        "number": "10",
        "is_final": True,
        "message": (
            "Ippo idhellaam thirumbi ninaikkumbodhu, nadandhadhu ellaame en Easan enakku kodutha oru azhagiya "
            "varam endru ninaikkiren. Andha varamae neethaan. En college life-la enakku kidaitha azhagiya uravu nee. "
            "Adhanaal dhaan indru unnai anbudan azhaikkiren…"
        ),
        "final_signature": "Ennodaiya Angry Bird! ❤️",
    },
]


def sign_heart_token(db: Session, heart_id: int) -> str:
    secret = _get_hmac_secret(db)
    sig = hmac.new(secret, f"heart:{heart_id}".encode("utf-8"), hashlib.sha256).hexdigest()
    return f"h{heart_id}.{sig}"


def verified_heart_ids(db: Session, tokens: Iterable[str]) -> Set[int]:
    secret = _get_hmac_secret(db)
    unlocked: Set[int] = set()
    for tok in tokens:
        if not tok.startswith("h") or "." not in tok:
            continue
        left, sig = tok.split(".", 1)
        try:
            hid = int(left[1:])
        except ValueError:
            continue
        if hid < 1 or hid > 10:
            continue
        expected = hmac.new(secret, f"heart:{hid}".encode("utf-8"), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig, expected):
            unlocked.add(hid)
    return unlocked


def build_hearts_status_payload(
    db: Session,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
) -> dict:
    tokens = parse_token_list(raw_header, raw_cookie)
    unlocked_ids = verified_heart_ids(db, tokens)
    hearts = []
    for item in HIDDEN_HEARTS:
        is_unlocked = item["id"] in unlocked_ids
        hearts.append({
            "id": item["id"],
            "number": item["number"],
            "is_final": item["is_final"],
            "unlocked": is_unlocked,
            "message": item["message"] if is_unlocked else None,
            "final_signature": item.get("final_signature") if is_unlocked else None,
        })
    return {
        "unlocked_count": len(unlocked_ids),
        "total_count": len(HIDDEN_HEARTS),
        "hearts": hearts,
    }


def unlock_hidden_heart(
    db: Session,
    heart_id: int,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
) -> Tuple[int, dict]:
    if heart_id < 1 or heart_id > len(HIDDEN_HEARTS):
        return 400, {"unlocked": False, "message": "Invalid heart number."}
    tok = sign_heart_token(db, heart_id)
    existing = parse_token_list(raw_header, raw_cookie)
    if tok not in existing:
        existing.append(tok)
    merged_cookie = ",".join(existing)
    status = build_hearts_status_payload(db, merged_cookie, None)
    unlocked_heart = next(h for h in status["hearts"] if h["id"] == heart_id)
    return 200, {
        "unlocked": True,
        "token": tok,
        "merged_cookie": merged_cookie,
        "heart": unlocked_heart,
        "status": status,
    }


PUZZLE_COOKIE_NAME = "spotfree_puzzle_token"


def sign_puzzle_token(db: Session) -> str:
    secret = _get_hmac_secret(db)
    sig = hmac.new(secret, b"heart_puzzle_complete", hashlib.sha256).hexdigest()
    return f"hp.{sig}"


def verify_puzzle_token(
    db: Session,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
    raw_query: Optional[str] = None,
) -> bool:
    secret = _get_hmac_secret(db)
    expected = hmac.new(secret, b"heart_puzzle_complete", hashlib.sha256).hexdigest()
    for tok in parse_token_list(raw_header, raw_cookie, raw_query):
        if not tok.startswith("hp."):
            continue
        _, sig = tok.split(".", 1)
        if hmac.compare_digest(sig, expected):
            return True
    return False


def resolve_special_video_file():
    import config

    target = config.SPECIAL_VIDEO_DIR / config.SPECIAL_VIDEO_FILENAME
    if target.is_file():
        return target
    if config.SPECIAL_VIDEO_DIR.is_dir():
        mp4s = sorted(config.SPECIAL_VIDEO_DIR.glob("*.mp4"))
        if mp4s:
            return mp4s[0]
    return None


ALLOWED_FINALE_SCENES = {
    "scene1_walk.png",
    "scene2_heart.png",
    "scene3_hug.png",
    "scene3_heart.png",
    "scene4_wide.png",
}


def resolve_finale_image_file(filename: str):
    import config

    clean = os.path.basename(filename or "")
    if clean not in ALLOWED_FINALE_SCENES:
        return None
    target = config.SPECIAL_VIDEO_DIR / "finale" / clean
    return target if target.is_file() else None


FINAL_PERMISSION_KEY = "final_heart_permission"
FINAL_MESSAGES_KEY = "final_heart_messages"
FINAL_DRAFT_KEY = "final_heart_draft"


def get_final_hearts_data(db: Session) -> dict:
    import json

    perm_row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_PERMISSION_KEY).first()
    msgs_row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_MESSAGES_KEY).first()
    draft_row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_DRAFT_KEY).first()

    permission = None
    if perm_row and perm_row.value:
        try:
            permission = json.loads(perm_row.value)
        except Exception:
            permission = None

    messages: List[dict] = []
    if msgs_row and msgs_row.value:
        try:
            parsed = json.loads(msgs_row.value)
            if isinstance(parsed, list):
                messages = parsed
        except Exception:
            messages = []

    draft = None
    if draft_row and draft_row.value:
        try:
            draft = json.loads(draft_row.value)
        except Exception:
            draft = None

    return {"permission": permission, "messages": messages, "draft": draft}


def save_final_heart_draft(db: Session, text: str) -> dict:
    import json

    clean_text = (text or "").strip()[:500]
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_DRAFT_KEY).first()
    if not clean_text:
        if row:
            db.delete(row)
            db.commit()
        return get_final_hearts_data(db)

    payload = {
        "text": clean_text,
        "saved_at": get_ist_now().isoformat(),
    }
    if not row:
        row = models.SpecialMeta(key=FINAL_DRAFT_KEY, value=json.dumps(payload, ensure_ascii=False))
        db.add(row)
    else:
        row.value = json.dumps(payload, ensure_ascii=False)
    db.commit()
    return get_final_hearts_data(db)


def save_final_heart_permission(db: Session, choice: Optional[str], custom_answer: str) -> dict:
    import json

    clean_choice = (choice or "").strip().lower()
    if clean_choice not in ("yes", "no", ""):
        clean_choice = ""
    clean_custom = (custom_answer or "").strip()[:500]
    payload = {
        "choice": clean_choice or None,
        "custom_answer": clean_custom,
        "saved_at": get_ist_now().isoformat(),
    }
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_PERMISSION_KEY).first()
    if not row:
        row = models.SpecialMeta(key=FINAL_PERMISSION_KEY, value=json.dumps(payload, ensure_ascii=False))
        db.add(row)
    else:
        row.value = json.dumps(payload, ensure_ascii=False)
    db.commit()
    return get_final_hearts_data(db)


def add_final_heart_message(db: Session, text: str) -> Tuple[int, dict]:
    import json

    clean_text = (text or "").strip()[:500]
    if not clean_text:
        return 400, {"ok": False, "detail": "Please write a message first."}

    data = get_final_hearts_data(db)
    messages = list(data["messages"])
    entry = {
        "id": secrets.token_hex(6),
        "text": clean_text,
        "saved_at": get_ist_now().isoformat(),
    }
    messages.append(entry)
    messages = messages[-30:]

    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_MESSAGES_KEY).first()
    if not row:
        row = models.SpecialMeta(key=FINAL_MESSAGES_KEY, value=json.dumps(messages, ensure_ascii=False))
        db.add(row)
    else:
        row.value = json.dumps(messages, ensure_ascii=False)

    # Clear active draft once promoted to a floating heart
    draft_row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_DRAFT_KEY).first()
    if draft_row:
        db.delete(draft_row)

    db.commit()
    return 200, {"ok": True, "entry": entry, "data": {"permission": data["permission"], "messages": messages, "draft": None}}


def update_final_heart_message(db: Session, msg_id: str, new_text: str) -> Tuple[int, dict]:
    import json

    clean_text = (new_text or "").strip()[:500]
    if not clean_text:
        return 400, {"ok": False, "detail": "Message cannot be empty."}

    data = get_final_hearts_data(db)
    messages = list(data["messages"])
    updated_entry = None
    for idx, item in enumerate(messages):
        if str(item.get("id")) == str(msg_id):
            updated_entry = {
                **item,
                "text": clean_text,
                "edited_at": get_ist_now().isoformat(),
            }
            messages[idx] = updated_entry
            break

    if updated_entry is None:
        return 404, {"ok": False, "detail": "Message not found."}

    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_MESSAGES_KEY).first()
    if not row:
        row = models.SpecialMeta(key=FINAL_MESSAGES_KEY, value=json.dumps(messages, ensure_ascii=False))
        db.add(row)
    else:
        row.value = json.dumps(messages, ensure_ascii=False)
    db.commit()
    return 200, {"ok": True, "entry": updated_entry, "data": {"permission": data["permission"], "messages": messages, "draft": data["draft"]}}


def delete_final_heart_message(db: Session, msg_id: str) -> Tuple[int, dict]:
    import json

    data = get_final_hearts_data(db)
    messages = list(data["messages"])
    remaining = [item for item in messages if str(item.get("id")) != str(msg_id)]
    if len(remaining) == len(messages):
        return 404, {"ok": False, "detail": "Message not found."}

    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == FINAL_MESSAGES_KEY).first()
    if not row:
        row = models.SpecialMeta(key=FINAL_MESSAGES_KEY, value=json.dumps(remaining, ensure_ascii=False))
        db.add(row)
    else:
        row.value = json.dumps(remaining, ensure_ascii=False)
    db.commit()
    return 200, {"ok": True, "data": {"permission": data["permission"], "messages": remaining, "draft": data["draft"]}}

