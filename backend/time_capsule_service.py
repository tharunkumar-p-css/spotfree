import hmac
import json
import os
import uuid
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

import config
import models
from special_service import get_ist_now

TIME_CAPSULE_META_KEY = "mysterious_time_capsule_v1"
TIME_CAPSULE_MEDIA_DIR: Path = config.SPECIAL_VIDEO_DIR / "time_capsule"
MAX_REPLY_LEN = 2000
DEFAULT_LOCKED = True


def is_locked() -> bool:
    env_flag = os.getenv("TIME_CAPSULE_LOCKED")
    if env_flag is not None and env_flag.strip() != "":
        return env_flag.strip().lower() not in ("0", "false", "no", "off")
    return DEFAULT_LOCKED

ALLOWED_MEDIA = (
    "tc_antique_room.jpg",
    "tc_capsule_box.jpg",
    "tc_helmet.jpg",
    "tc_coffee_choc.jpg",
)


def _default_state() -> dict:
    return {
        "capsule_opened": False,
        "capsule_opened_at": None,
        "memory1_opened": False,
        "memory1_opened_at": None,
        "memory2_opened": False,
        "memory2_opened_at": None,
        "final_animation_seen": False,
        "replies": [],
    }


def _load_state(db: Session) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == TIME_CAPSULE_META_KEY).first()
    state = _default_state()
    if row and row.value:
        try:
            saved = json.loads(row.value)
            if isinstance(saved, dict):
                state["capsule_opened"] = bool(saved.get("capsule_opened", False))
                state["capsule_opened_at"] = saved.get("capsule_opened_at")
                state["memory1_opened"] = bool(saved.get("memory1_opened", False))
                state["memory1_opened_at"] = saved.get("memory1_opened_at")
                state["memory2_opened"] = bool(saved.get("memory2_opened", False))
                state["memory2_opened_at"] = saved.get("memory2_opened_at")
                state["final_animation_seen"] = bool(saved.get("final_animation_seen", False))
                raw_replies = saved.get("replies")
                if isinstance(raw_replies, list):
                    cleaned: List[dict] = []
                    for item in raw_replies:
                        if isinstance(item, dict) and isinstance(item.get("text"), str) and item["text"].strip():
                            cleaned.append({
                                "id": str(item.get("id") or uuid.uuid4().hex[:12]),
                                "text": item["text"],
                                "submitted_at": item.get("submitted_at"),
                            })
                    state["replies"] = cleaned
        except Exception:
            pass
    return state


def _save_state(db: Session, state: dict) -> dict:
    row = db.query(models.SpecialMeta).filter(models.SpecialMeta.key == TIME_CAPSULE_META_KEY).first()
    raw = json.dumps(state, ensure_ascii=False)
    if not row:
        row = models.SpecialMeta(key=TIME_CAPSULE_META_KEY, value=raw)
        db.add(row)
    else:
        row.value = raw
    db.commit()
    return state


def available_media_map() -> Dict[str, bool]:
    return {
        name: (TIME_CAPSULE_MEDIA_DIR / name).is_file()
        for name in ALLOWED_MEDIA
    }


def resolve_media_file(filename: str) -> Optional[Path]:
    safe = (filename or "").strip()
    if safe not in ALLOWED_MEDIA:
        return None
    p = TIME_CAPSULE_MEDIA_DIR / safe
    return p if p.is_file() else None


def build_public_state(db: Session) -> dict:
    """Public state intentionally never exposes saved reply text."""
    if is_locked():
        return {
            "locked": True,
            "capsule_opened": False,
            "memory1_opened": False,
            "memory2_opened": False,
            "both_memories_opened": False,
            "final_animation_seen": False,
            "has_replies": False,
            "reply_count": 0,
            "max_reply_len": MAX_REPLY_LEN,
            "available_media": {"tc_antique_room.jpg": (TIME_CAPSULE_MEDIA_DIR / "tc_antique_room.jpg").is_file()},
        }
    st = _load_state(db)
    return {
        "locked": False,
        "capsule_opened": st["capsule_opened"],
        "memory1_opened": st["memory1_opened"],
        "memory2_opened": st["memory2_opened"],
        "both_memories_opened": bool(st["memory1_opened"] and st["memory2_opened"]),
        "final_animation_seen": st["final_animation_seen"],
        "has_replies": len(st["replies"]) > 0,
        "reply_count": len(st["replies"]),
        "max_reply_len": MAX_REPLY_LEN,
        "available_media": available_media_map(),
    }


def record_discovery(db: Session, target: str) -> Tuple[int, dict]:
    if is_locked():
        return 403, {"ok": False, "detail": "Time Capsule is coming soon."}
    key = (target or "").strip().lower()
    if key not in ("capsule", "memory1", "memory2", "final"):
        return 400, {"ok": False, "detail": "Invalid discovery target."}
    state = _load_state(db)
    now_iso = get_ist_now().isoformat()

    if key == "capsule":
        if not state["capsule_opened"]:
            state["capsule_opened"] = True
            state["capsule_opened_at"] = now_iso
    elif key == "memory1":
        if not state["capsule_opened"]:
            state["capsule_opened"] = True
            state["capsule_opened_at"] = now_iso
        if not state["memory1_opened"]:
            state["memory1_opened"] = True
            state["memory1_opened_at"] = now_iso
    elif key == "memory2":
        if not state["capsule_opened"]:
            state["capsule_opened"] = True
            state["capsule_opened_at"] = now_iso
        if not state["memory2_opened"]:
            state["memory2_opened"] = True
            state["memory2_opened_at"] = now_iso
    elif key == "final":
        state["final_animation_seen"] = True

    _save_state(db, state)
    return 200, {"ok": True, "state": build_public_state(db)}


def save_reply(db: Session, text: str) -> Tuple[int, dict]:
    """Append a new reply preserving exact multiline text and spacing."""
    if is_locked():
        return 403, {"ok": False, "detail": "Time Capsule is coming soon."}
    raw = text if isinstance(text, str) else ""
    if not raw.strip():
        return 400, {"ok": False, "detail": "Please write your reply before sending."}
    if len(raw) > MAX_REPLY_LEN:
        return 400, {"ok": False, "detail": f"Reply is too long (maximum {MAX_REPLY_LEN} characters)."}

    state = _load_state(db)
    now_iso = get_ist_now().isoformat()
    entry = {
        "id": uuid.uuid4().hex[:12],
        "text": raw.strip("\r\n"),
        "submitted_at": now_iso,
    }
    state["replies"].append(entry)
    _save_state(db, state)
    return 200, {
        "ok": True,
        "reply_id": entry["id"],
        "submitted_at": entry["submitted_at"],
        "state": build_public_state(db),
    }


def _configured_admin_token() -> str:
    return (os.getenv("TIME_CAPSULE_ADMIN_TOKEN") or config.ADMIN_TOKEN or "").strip()


def _normalize_bearer(raw_token: str) -> str:
    t = (raw_token or "").strip()
    if t.lower().startswith("bearer "):
        return t[7:].strip()
    return t


def check_admin_access(raw_token: str) -> Tuple[int, Optional[str]]:
    """Fail closed: never expose replies unless a server admin token is configured and matched."""
    expected = _configured_admin_token()
    if not expected:
        return 403, "Admin dashboard is locked: set TIME_CAPSULE_ADMIN_TOKEN or ADMIN_TOKEN on the server."
    supplied = _normalize_bearer(raw_token)
    if not supplied or not hmac.compare_digest(supplied, expected):
        return 401, "Unauthorized: invalid or missing admin token."
    return 200, None


def get_admin_payload(db: Session, raw_token: str) -> Tuple[int, dict]:
    code, err = check_admin_access(raw_token)
    if code != 200:
        return code, {"ok": False, "detail": err}
    st = _load_state(db)
    replies_newest_first = list(reversed(st["replies"]))
    return 200, {
        "ok": True,
        "discovery": {
            "capsule_opened": st["capsule_opened"],
            "capsule_opened_at": st["capsule_opened_at"],
            "memory1_opened": st["memory1_opened"],
            "memory1_opened_at": st["memory1_opened_at"],
            "memory2_opened": st["memory2_opened"],
            "memory2_opened_at": st["memory2_opened_at"],
            "final_animation_seen": st["final_animation_seen"],
        },
        "total_replies": len(replies_newest_first),
        "replies": replies_newest_first,
    }


ADMIN_DASHBOARD_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Time Capsule — Private Admin</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; font-family: system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at top, #2c1810 0%, #110907 62%, #090504 100%);
      color: #fdf2e3; padding: 24px 16px;
    }
    .wrap { max-width: 780px; margin: 0 auto; }
    .card {
      background: rgba(29, 17, 13, 0.86); border: 1px solid rgba(217, 173, 102, 0.35);
      border-radius: 20px; padding: 24px; box-shadow: 0 24px 60px rgba(0,0,0,0.65);
    }
    h1 { margin: 0 0 6px; font-size: 1.5rem; color: #f6d59c; }
    p.sub { margin: 0 0 18px; color: #c7a98c; font-size: 0.92rem; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    input[type=password] {
      flex: 1; min-width: 220px; padding: 12px 14px; border-radius: 12px;
      border: 1px solid rgba(217, 173, 102, 0.45); background: #140b08; color: #fdf2e3;
      font-size: 0.95rem;
    }
    button {
      padding: 12px 20px; border-radius: 999px; border: 0; cursor: pointer;
      background: linear-gradient(135deg, #c98e3a, #f1c77d); color: #1b0f0a;
      font-weight: 700; font-size: 0.92rem;
    }
    .err { color: #fca5a5; margin-top: 12px; font-size: 0.9rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin: 18px 0; }
    .stat { background: rgba(255,255,255,0.04); border: 1px solid rgba(217,173,102,0.22); border-radius: 14px; padding: 12px; }
    .stat .k { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.12em; color: #c7a98c; }
    .stat .v { margin-top: 4px; font-size: 0.95rem; font-weight: 700; color: #fce7bd; }
    .reply {
      background: rgba(255,244,225,0.05); border: 1px solid rgba(217,173,102,0.28);
      border-radius: 16px; padding: 16px; margin-top: 12px;
    }
    .meta { font-size: 0.78rem; color: #d8b584; margin-bottom: 8px; }
    .text { white-space: pre-wrap; word-break: break-word; line-height: 1.6; font-size: 0.98rem; color: #fff7eb; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Time Capsule — Private Replies</h1>
      <p class="sub">Enter your private admin token to read her saved replies and discovery timestamps.</p>
      <form id="authForm" class="row">
        <input id="tok" type="password" placeholder="Admin token" autocomplete="off" required />
        <button type="submit">Unlock</button>
      </form>
      <div id="err" class="err"></div>
      <div id="out" style="display:none; margin-top:18px;"></div>
    </div>
  </div>
  <script>
    const fmt = (iso) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST' : 'Not yet';
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('err');
      const out = document.getElementById('out');
      err.textContent = '';
      out.style.display = 'none';
      const token = document.getElementById('tok').value.trim();
      try {
        const res = await fetch('/api/special/time-capsule/admin/replies', {
          headers: { 'X-Admin-Token': token }
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          err.textContent = data.detail || 'Access denied.';
          return;
        }
        const d = data.discovery || {};
        const items = (data.replies || []).map((r) => `
          <div class="reply">
            <div class="meta">Submitted: ${esc(fmt(r.submitted_at))} • ID: ${esc(r.id)}</div>
            <div class="text">${esc(r.text)}</div>
          </div>`).join('') || '<p class="sub" style="margin-top:12px;">No replies saved yet.</p>';
        out.innerHTML = `
          <div class="grid">
            <div class="stat"><div class="k">Capsule Opened</div><div class="v">${d.capsule_opened ? fmt(d.capsule_opened_at) : 'No'}</div></div>
            <div class="stat"><div class="k">Memory 01</div><div class="v">${d.memory1_opened ? fmt(d.memory1_opened_at) : 'No'}</div></div>
            <div class="stat"><div class="k">Memory 02</div><div class="v">${d.memory2_opened ? fmt(d.memory2_opened_at) : 'No'}</div></div>
            <div class="stat"><div class="k">Total Replies</div><div class="v">${data.total_replies}</div></div>
          </div>
          ${items}`;
        out.style.display = 'block';
      } catch {
        err.textContent = 'Network error. Please try again.';
      }
    });
  </script>
</body>
</html>
"""
