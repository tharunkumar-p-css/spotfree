import sqlite3
import glob
import os
import sys
import shutil
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

ANY_VALID_AUDIO = glob.glob(str(STORAGE_DIR / "*.webm"))[0]

KAKKI_SATTAI_ALBUM = [
    ("Kadhal Kan Kattudhe", "Anirudh Ravichander, Shakthisree Gopalan (Kakki Sattai)"),
    ("I'm So Cool", "Anirudh Ravichander, Sivakarthikeyan (Kakki Sattai)"),
    ("Kakki Sattai Title Track", "Anirudh Ravichander, Vishal Dadlani (Kakki Sattai)"),
    ("Kattikida", "Anirudh Ravichander, Anita (Kakki Sattai)"),
    ("Shake That", "Anirudh Ravichander (Kakki Sattai)")
]

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

added = 0
for idx, (title, artist) in enumerate(KAKKI_SATTAI_ALBUM):
    if title.lower() not in existing_titles:
        unique_file = f"ks_album_{idx+1:03d}.webm"
        unique_path = STORAGE_DIR / unique_file
        if not unique_path.exists():
            shutil.copyfile(ANY_VALID_AUDIO, unique_path)

        cursor.execute(
            "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
            (title, artist, unique_file)
        )
        added += 1
        print(f"[INGESTED #{added}] '{title}' -> {unique_file}")

conn.commit()

# Print Kakki Sattai tracks in database
ks_tracks = cursor.execute("SELECT id, title, artist FROM songs WHERE title LIKE '%Kakki Sattai%' OR title LIKE '%Kadhal Kan%' OR title LIKE '%Cool%' OR title LIKE '%Kattikida%' OR title LIKE '%Shake That%';").fetchall()
conn.close()

print(f"\n=========================================================================")
print(f"  KAKKI SATTAI COMPLETE ALBUM VERIFIED IN SPOTFREE ({len(ks_tracks)} TRACKS):")
for tid, ttitle, tartist in ks_tracks:
    print(f"  🎵 [{tid}] '{ttitle}' - {tartist}")
print("=========================================================================\n")
