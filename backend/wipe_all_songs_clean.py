import sqlite3
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"

def wipe_everything():
    print("Connecting to SQLite DB:", DB_PATH)
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # Clear songs table
    cursor.execute("DELETE FROM songs;")
    conn.commit()
    conn.close()

    print("Cleared all database song entries.")

    # Remove all physical audio files in storage/music
    deleted_files = 0
    if MUSIC_DIR.exists():
        for file in MUSIC_DIR.iterdir():
            if file.is_file():
                try:
                    file.unlink()
                    deleted_files += 1
                except Exception as e:
                    print(f"Could not remove {file.name}: {e}")

    print(f"Deleted {deleted_files} physical audio files from storage/music.")
    print("\n=========================================================================")
    print("  SPOTFREE MUSIC LIBRARY TOTALLY WIPED (0 SONGS)")
    print("=========================================================================\n")

if __name__ == "__main__":
    wipe_everything()
