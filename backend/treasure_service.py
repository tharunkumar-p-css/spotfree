import hashlib
import hmac
import json
import os
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

import models
from special_service import _get_hmac_secret, get_ist_now

TREASURE_META_KEY = "angry_bird_treasure_hunt_v1"
GATE_COOKIE_NAME = "spotfree_lnw_token"
GATE_PAYLOAD = b"little-new-world-gate:v1"


def _expected_short_name() -> str:
    return (os.getenv("LITTLE_NEW_WORLD_NAME") or "ashu").strip().lower()


def sign_gate_token(db: Session) -> str:
    secret = _get_hmac_secret(db)
    sig = hmac.new(secret, GATE_PAYLOAD, hashlib.sha256).hexdigest()
    return f"lnw.{sig}"


def verify_gate_token(
    db: Session,
    raw_header: Optional[str] = None,
    raw_cookie: Optional[str] = None,
) -> bool:
    expected = sign_gate_token(db)
    for raw in (raw_header, raw_cookie):
        tok = (raw or "").strip()
        if tok and hmac.compare_digest(tok, expected):
            return True
    return False


def unlock_gate(db: Session, raw_name: str) -> Tuple[int, dict]:
    cleaned = (raw_name or "").strip().lower()
    if not cleaned:
        return 400, {"unlocked": False, "message": "Please enter your short name first! 💭"}
    if hmac.compare_digest(cleaned, _expected_short_name()):
        return 200, {
            "unlocked": True,
            "token": sign_gate_token(db),
            "message": "Welcome to your Little New World ❤️",
        }
    return 401, {
        "unlocked": False,
        "message": "Hmm, that's not it... try your short name! 💭",
    }

TREASURE_MEDIA_DIR = Path(__file__).resolve().parent.parent / "storage" / "special" / "treasure"
TREASURE_MEDIA_ALLOWLIST = {
    "intro_book.jpg",
    "map_parchment.jpg",
    "loc1_first_sip.jpg",
    "loc2_cafe_carnival.jpg",
    "loc3_endless_pathways.jpg",
    "loc4_cloud_world.jpg",
    "loc5_sunset_boulevard.jpg",
    "bubu_dudu_heart.jpg",
}


def resolve_treasure_media_file(filename: str) -> Optional[Path]:
    safe_name = (filename or "").strip()
    if safe_name not in TREASURE_MEDIA_ALLOWLIST:
        return None
    target = (TREASURE_MEDIA_DIR / safe_name).resolve()
    try:
        target.relative_to(TREASURE_MEDIA_DIR.resolve())
    except ValueError:
        return None
    if not target.is_file():
        return None
    return target

LOCATIONS: Dict[int, dict] = {
    1: {
        "id": 1,
        "slug": "first-sip",
        "title": "The First Sip Village",
        "souvenir": "Jigarthanda Glasses",
        "souvenir_emoji": "🥤",
        "type": "mcq",
        "clue": "Oru naal namma rendu perum first time onna pona idam... anga enna drink pannom?",
        "options": ["Filter Coffee", "Jigarthanda", "Rose Milk", "Badam Milk"],
        "correct": "Jigarthanda",
        "memory": (
            "First time Hive polam nu plan pannum, Thursday long gap-la ponum nu sonna. "
            "But naanu marathuten. Apram nyabagam vandhuchu, but appo time illa poga. "
            "Apram one day ponum, Jigarthanda drink panna. Anga naanu fast-ah drink panniten, "
            "but nee slow-ah drink panna. Apram half drink pannitu podhum nu vandhutha. "
            "Apram na slow-ah dhaan enakku pirichichu, na fast-ah drink panniten nu adha un kitta ketten. "
            "Neenu aama nu angry-ah sonna. Apram naanu crt-ah irukuren. "
            "Idhu namma first first-ah onna pona payanam ❤️"
        ),
    },
    2: {
        "id": 2,
        "slug": "cafe-carnival",
        "title": "The Café Carnival Street",
        "souvenir": "Café Cup",
        "souvenir_emoji": "☕",
        "type": "mcq",
        "clue": "Namma rendu perum try pannina oru combination... adha nenachaale irritate aagum! 😂 Enna adhu?",
        "options": ["Samosa & Tea", "Paneer & Juice", "Pizza & Lassi", "Cake & Coffee"],
        "correct": "Paneer & Juice",
        "memory": (
            "Namma life-la oru worst part irukku 😂 Arasan-la paneer and juice try pannathu. "
            "Adha nenachaale namakku irritate aagum. Apram oru dabakur master coffee pottu kuduthuttu... 😅\n\n"
            "Aana namma life-la neriya good parts-um irukku. ❤️ Arasan, Namma Chai, Darling Bakery, "
            "Tea, Coffee, Lassi House-la juice, milkshake nu evlo drinks try pannirukkom. "
            "Ovvoru edathulayum ovvoru memories create pannirukkom. 🥹❤️"
        ),
    },
    3: {
        "id": 3,
        "slug": "endless-pathways",
        "title": "The Endless Pathways",
        "souvenir": "Campus Train",
        "souvenir_emoji": "🚂",
        "type": "mcq",
        "clue": "Starting-la enakku  pudikkaadha oru activity, ippo romba pudichirukku. Adhu enna?",
        "options": ["Cycling", "Walking", "Running", "Studying"],
        "correct": "Walking",
        "memory": (
            "Namma nariya college-ah walking panni irupom. Enakku starting-la walking panna pudikathu. "
            "Aana neenu walking pannanum nu solluva. Summa summa free time kedaikkumbodhellam Main Gate varaikkum "
            "walking pannitu varuvom. Apram apdiyeee panni panni, ippo un kooda walking pannaradhu enakku romba pudichu pochu. ❤️🥹\n\n"
            "Train-ah paatha child maari pannuvom 😂 Enga poguthu, enga poguthu nu ketutu, maatti maatti answer solluvom. ❤️"
        ),
    },
    4: {
        "id": 4,
        "slug": "cloud-of-little-things",
        "title": "The Cloud of Little Things",
        "souvenir": "Pastel Cloud",
        "souvenir_emoji": "☁️",
        "type": "discover",
        "clue": "Discover the floating memories in the sky...",
        "options": [],
        "correct": "",
        "memory": (
            "Namma WhatsApp-la Bubu Dudu stickers send pannurathu, adhula maatti maatti different scenarios send pannurathu, "
            "little little-ah roast pannurathu nu jolly-ah irukkum. 😂❤️ WhatsApp mattum illa, Instagram-la reels share pannurathu, "
            "adhula chat pannurathu, apram Snapchat-la chatting pannurathu nu evlo memories irukku.\n\n"
            "Naan unakaga drawing pannurathu, neenu enakaga songs sing pannurathu... adhellam enakku rombaaaa good feeling-ah irukkum. 🥹❤️\n\n"
            "Unakaga bus stand-la bus-kaaga wait pannurathu, andha time-la bus prediction pannurathu, andha time-la pesurathu, "
            "jolly-ah irukkurathu nu ellame oru thani happiness.\n\n"
            "Neeyum naanum koopida names vachirukkom la... Angry Bird, Spotify Premium nu. 😂❤️ Adhellam simple-ah solla mudiyadha "
            "alavukku special-ah irukku. Indha chinna chinna moments ellame enakku romba precious. "
            "Unkitta express panna mudiyadha alavukku neraya feelings irukku. ❤️🥹"
        ),
    },
    5: {
        "id": 5,
        "slug": "one-day-boulevard",
        "title": "The One Day Boulevard",
        "souvenir": "Sunset Ride",
        "souvenir_emoji": "🏍️",
        "type": "mcq",
        "clue": "first time naanu unna pickup panna place edhu?",
        "options": ["Main Gate", "Bus Stand", "Darling Bakery opposite", "Tea Shop"],
        "correct": "Darling Bakery opposite",
        "memory": (
            "1st sem-la bike-la ponalum unna kitta nariya time ketten. Indirect-ah force-um panni iruken. "
            "Appolaam neenu oru dialogue solluva, \"Illa illa, irukkadhum paravala\" nu. Apdiyeee andha sem poiduchu.\n\n"
            "Apram 2nd sem start-la again ketten. Appo neenu sonna, \"Sure, one day\" nu. "
            "Konjam time la andha one day-um vandhuchu. Naanum vandhu Darling Bakery opposite-la waiting. Neeyum walking panni vandha.\n\n"
            "Apram oru little confusing. Bike-la double side sit panna mudiyadhu nu sonna. Seri, neenu single side sit panna. "
            "Apdiyeee, naana guide pannitu irundha. College poga fast-ah reach aayittum, apdiye slow-ah oru drive pannitu vandhom.\n\n"
            "Andha time-la neenu en shoulder-ah hold pannathu, apram namma hand-ah hold pannitu, apram apdiye play pannitu vandhathu... "
            "Adhula express panna mudiyadha feeling en life-laaa. ❤️🥹"
        ),
    },
}


def _default_state() -> dict:
    return {
        "started": False,
        "completed": [],
        "discovered_cloud_items": [],
        "chest_opened": False,
        "hearts": {
            "h1": {"reply": "", "confirmed_positive": False, "saved_at": None},
            "h2": {"reply": "", "saved_at": None},
            "h3": {"words": "", "saved_at": None},
        },
        "drafts": {"h1": "", "h2": "", "h3": ""},
    }


def _load_state(db: Session) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == TREASURE_META_KEY).first()
    state = _default_state()
    if row and row.value:
        try:
            saved = json.loads(row.value)
            if isinstance(saved, dict):
                state["started"] = bool(saved.get("started", False))
                state["completed"] = sorted({int(x) for x in saved.get("completed", []) if int(x) in LOCATIONS})
                state["discovered_cloud_items"] = [str(x) for x in saved.get("discovered_cloud_items", [])][:12]
                state["chest_opened"] = bool(saved.get("chest_opened", False))
                if isinstance(saved.get("hearts"), dict):
                    for hk in ("h1", "h2", "h3"):
                        if isinstance(saved["hearts"].get(hk), dict):
                            state["hearts"][hk].update(saved["hearts"][hk])
                if isinstance(saved.get("drafts"), dict):
                    for hk in ("h1", "h2", "h3"):
                        if hk in saved["drafts"]:
                            state["drafts"][hk] = str(saved["drafts"][hk] or "")[:1500]
        except Exception:
            pass
    return state


def _save_state(db: Session, state: dict) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == TREASURE_META_KEY).first()
    raw = json.dumps(state, ensure_ascii=False)
    if not row:
        row = models.SpecialMeta(key=TREASURE_META_KEY, value=raw)
        db.add(row)
    else:
        row.value = raw
    db.commit()
    return state


def build_public_state(db: Session) -> dict:
    state = _load_state(db)
    completed_set = set(state["completed"])
    locations_payload: List[dict] = []
    for loc_id in sorted(LOCATIONS.keys()):
        cfg = LOCATIONS[loc_id]
        is_done = loc_id in completed_set
        is_unlocked = loc_id == 1 or (loc_id - 1) in completed_set
        locations_payload.append({
            "id": cfg["id"],
            "slug": cfg["slug"],
            "title": cfg["title"],
            "souvenir": cfg["souvenir"],
            "souvenir_emoji": cfg["souvenir_emoji"],
            "type": cfg["type"],
            "clue": cfg["clue"],
            "options": cfg["options"],
            "unlocked": is_unlocked,
            "completed": is_done,
            "memory": cfg["memory"] if is_done else None,
        })

    all_done = len(completed_set) == len(LOCATIONS)
    return {
        "started": state["started"],
        "completed": state["completed"],
        "completed_count": len(completed_set),
        "total_locations": len(LOCATIONS),
        "all_locations_completed": all_done,
        "discovered_cloud_items": state["discovered_cloud_items"],
        "chest_unlocked": all_done,
        "chest_opened": state["chest_opened"] and all_done,
        "locations": locations_payload,
        "hearts": state["hearts"],
        "drafts": state["drafts"],
    }


def start_adventure(db: Session) -> dict:
    state = _load_state(db)
    state["started"] = True
    _save_state(db, state)
    return build_public_state(db)


def submit_answer(db: Session, location_id: int, answer: str) -> Tuple[int, dict]:
    if location_id not in LOCATIONS:
        return 400, {"ok": False, "detail": "Invalid location."}
    state = _load_state(db)
    if location_id > 1 and (location_id - 1) not in state["completed"]:
        return 403, {"ok": False, "detail": "Unlock the previous destination first."}

    cfg = LOCATIONS[location_id]
    if cfg["type"] != "mcq":
        return 400, {"ok": False, "detail": "This destination uses interactive discovery."}

    provided = (answer or "").strip().lower()
    expected = cfg["correct"].strip().lower()
    if provided == expected:
        if location_id not in state["completed"]:
            state["completed"].append(location_id)
            state["completed"] = sorted(set(state["completed"]))
            _save_state(db, state)
        return 200, {
            "ok": True,
            "correct": True,
            "message": "Correct! Memory unlocked ❤️",
            "memory": cfg["memory"],
            "state": build_public_state(db),
        }

    return 200, {
        "ok": True,
        "correct": False,
        "message": "Almost! Think back to that sweet moment and try again 💭",
        "state": build_public_state(db),
    }


def record_cloud_discovery(db: Session, item_key: Optional[str], unlock: bool = False) -> Tuple[int, dict]:
    state = _load_state(db)
    if 3 not in state["completed"]:
        return 403, {"ok": False, "detail": "Complete The Endless Pathways first."}

    if item_key:
        clean = str(item_key).strip()[:40]
        if clean and clean not in state["discovered_cloud_items"]:
            state["discovered_cloud_items"].append(clean)

    if unlock or len(state["discovered_cloud_items"]) >= 8:
        if 4 not in state["completed"]:
            state["completed"].append(4)
            state["completed"] = sorted(set(state["completed"]))

    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def open_final_chest(db: Session) -> Tuple[int, dict]:
    state = _load_state(db)
    if len(state["completed"]) < len(LOCATIONS):
        return 403, {"ok": False, "detail": "Complete all 5 destinations first."}
    state["chest_opened"] = True
    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def save_special_heart(
    db: Session,
    heart: str,
    reply: Optional[str] = None,
    words: Optional[str] = None,
    confirmed_positive: Optional[bool] = None,
    is_draft: bool = False,
) -> Tuple[int, dict]:
    if heart not in ("h1", "h2", "h3"):
        return 400, {"ok": False, "detail": "Invalid heart id."}
    state = _load_state(db)
    if len(state["completed"]) < len(LOCATIONS):
        return 403, {"ok": False, "detail": "Unlock the final treasure chest first."}

    now_iso = get_ist_now().isoformat()
    if heart == "h1":
        clean_reply = (reply or "")[:1000]
        if is_draft:
            state["drafts"]["h1"] = clean_reply
        else:
            if clean_reply.strip():
                state["hearts"]["h1"]["reply"] = clean_reply.strip()
                state["hearts"]["h1"]["saved_at"] = now_iso
                state["drafts"]["h1"] = ""
            if confirmed_positive is not None:
                state["hearts"]["h1"]["confirmed_positive"] = bool(confirmed_positive)
                state["hearts"]["h1"]["saved_at"] = now_iso
    elif heart == "h2":
        clean_reply = (reply or "")[:1000]
        if is_draft:
            state["drafts"]["h2"] = clean_reply
        else:
            if not clean_reply.strip():
                return 400, {"ok": False, "detail": "Please type your answer first."}
            state["hearts"]["h2"]["reply"] = clean_reply.strip()
            state["hearts"]["h2"]["saved_at"] = now_iso
            state["drafts"]["h2"] = ""
    elif heart == "h3":
        clean_words = (words or "")[:1500]
        if is_draft:
            state["drafts"]["h3"] = clean_words
        else:
            if not clean_words.strip():
                return 400, {"ok": False, "detail": "Please write your words first."}
            state["hearts"]["h3"]["words"] = clean_words.strip()
            state["hearts"]["h3"]["saved_at"] = now_iso
            state["drafts"]["h3"] = ""

    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}
