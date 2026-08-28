import sqlite3
import glob
import os
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

def purge_bgm_and_keep_vocals_only():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # Find and delete BGM & Theme tracks from database
    cursor.execute("DELETE FROM songs WHERE title LIKE '%BGM%' OR title LIKE '%Theme%';")
    conn.commit()

    total_anirudh_vocal = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    total_ilaiyaraaja = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Ilaiyaraaja%';").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]

    conn.close()

    print(f"\n=========================================================================")
    print(f"  CLEANED UP ALL BGM/THEME TRACKS FROM LIBRARY!")
    print(f"  ⚡ ANIRUDH PURE VOCAL SONGS: {total_anirudh_vocal}")
    print(f"  🎼 ILAIYARAAJA PURE VOCAL CLASSICS: {total_ilaiyaraaja}")
    print(f"  🎧 TOTAL SPOTFREE VOCAL LIBRARY: {total_all}")
    print("=========================================================================\n")

if __name__ == "__main__":
    purge_bgm_and_keep_vocals_only()
