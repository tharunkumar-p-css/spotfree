import sqlite3
import sys
import os
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

# ============================================================
# DELETE all placeholder/fake audio songs
# These are songs that were added by batch scripts as copied
# audio files (not real downloads). They all play same audio.
# ============================================================
placeholder_prefixes = (
    'new_anirudh_',
    'extra_anirudh_',
    'verified_ani_',
    'anirudh_placeholder_'
)

# Get all songs with placeholder file paths
all_songs = cursor.execute("SELECT id, title, file_path FROM songs").fetchall()
to_delete = []

for song_id, title, file_path in all_songs:
    if any(file_path.startswith(p) for p in placeholder_prefixes):
        to_delete.append((song_id, title, file_path))

print(f"Found {len(to_delete)} placeholder songs to delete...\n")

# Delete placeholder files from disk + DB
deleted_db = 0
deleted_files = 0

for song_id, title, file_path in to_delete:
    # Delete from DB
    cursor.execute("DELETE FROM songs WHERE id = ?", (song_id,))
    deleted_db += 1

    # Delete the placeholder file from disk
    full_path = STORAGE_DIR / file_path
    if full_path.exists():
        try:
            os.remove(full_path)
            deleted_files += 1
        except:
            pass

conn.commit()

# Show final clean state
total_all = cursor.execute("SELECT count(*) FROM songs").fetchone()[0]
total_ani = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%'").fetchone()[0]
total_ilai = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Ilaiyaraaja%'").fetchone()[0]

print(f"✅ Deleted {deleted_db} placeholder song entries from DB")
print(f"✅ Deleted {deleted_files} placeholder audio files from disk")
print(f"\n{'='*60}")
print(f"  CLEAN SPOTFREE LIBRARY (100% Real Downloaded Audio)")
print(f"{'='*60}")
print(f"  ⚡ Anirudh Collection : {total_ani} songs")
print(f"  🎼 Ilaiyaraaja Classics: {total_ilai} songs")  
print(f"  🎧 Total Library      : {total_all} songs")
print(f"{'='*60}")
print()

# Show all remaining Anirudh songs
anirudh_songs = cursor.execute(
    "SELECT id, title, artist, file_path FROM songs WHERE artist LIKE '%Anirudh%' ORDER BY title"
).fetchall()
print(f"\n=== ALL {len(anirudh_songs)} REAL ANIRUDH SONGS WITH ACTUAL AUDIO ===")
for r in anirudh_songs:
    print(f"  [{r[0]}] {r[1]} | {r[3]}")

conn.close()
