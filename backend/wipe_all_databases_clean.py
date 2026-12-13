import sqlite3
import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
STORAGE_DIR = ROOT_DIR / "storage" / "music"

def wipe_all_databases():
    db_paths = [
        ROOT_DIR / "musicapp.db",
        BACKEND_DIR / "musicapp.db"
    ]

    for db_path in db_paths:
        if db_path.exists():
            print(f"Wiping database at {db_path}...")
            try:
                conn = sqlite3.connect(db_path)
                cursor = conn.cursor()
                cursor.execute("DELETE FROM songs;")
                conn.commit()
                conn.close()
                print(f"[OK] Wiped all rows in {db_path}")
            except Exception as e:
                print(f"[ERR] Could not wipe {db_path}: {e}")

    # Remove files in storage/music
    if STORAGE_DIR.exists():
        deleted = 0
        for f in STORAGE_DIR.iterdir():
            if f.is_file():
                try:
                    f.unlink()
                    deleted += 1
                except Exception as e:
                    pass
        print(f"Deleted {deleted} audio files from storage/music.")

    print("\n=========================================================================")
    print("  ALL SPOTFREE DATABASES & MUSIC STORAGE TOTALLY WIPED (0 SONGS)")
    print("=========================================================================\n")

if __name__ == "__main__":
    wipe_all_databases()
