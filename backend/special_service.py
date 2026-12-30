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
